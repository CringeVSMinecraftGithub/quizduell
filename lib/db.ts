import {
  type AuditAction,
  type AuditLogEntry,
  type CategoryRecord,
  type LeaderboardEntry,
  type MatchHistoryRecord,
  type PointValue,
  type PublicUser,
  type QuestionRecord,
  type ReportDecision,
  type ReportReason,
  type ReportRecord,
  type ReportStatus,
  type UserRole,
  type UserStats,
  type UserWarning,
} from '../src/types';
import { FOUNDER_USERNAME_LOWER, isStaffRole, resolveEffectiveRole } from '../src/lib/roles';
import { getStore } from './redis';
import { buildSeedRecords, SEED_VERSION } from './seed';
import { generateId, hashPassword, hashSessionToken, normalizeAnswer } from './utils';

export interface StoredUser {
  id: string;
  name: string;
  username: string;
  usernameLower: string;
  passwordHash: string;
  role?: UserRole;
  isAdmin?: boolean; // legacy compatibility
  avatarVersion?: number;
  hasAvatar?: boolean;
  warnings?: UserWarning[];
  bannedUntil?: string | null;
  permanentlyBanned?: boolean;
  banReason?: string | null;
  sessionEpoch?: number;
  createdAt: string;
}

export interface StoredAvatar {
  mime: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
  base64: string;
}

interface StoredSession {
  userId: string;
  sessionEpoch: number;
  createdAt: string;
}

const KEY_USERS = 'qd:users';
const KEY_USERNAMES = 'qd:usernames';
const KEY_AVATARS = 'qd:avatars';
const KEY_REPORTS = 'qd:reports';
const KEY_CATEGORIES = 'qd:categories';
const KEY_QUESTIONS = 'qd:questions';
const KEY_QUESTION_USAGE = 'qd:question_usage';
const KEY_QUESTION_USAGE_SEQ = 'qd:question_usage_seq';
const KEY_STATS = 'qd:stats';
const KEY_MATCHES = 'qd:matches';
const KEY_AUDIT = 'qd:audit_log';
const KEY_SEEDED = 'qd:seeded';
const KEY_SEED_VERSION = 'qd:seed_version';
const KEY_MANAGER_CLAIMED = 'qd:admin_claimed';
const sessionKey = (tokenHash: string) => `qd:session:${tokenHash}`;

export function emptyUserStats(): UserStats {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    totalPoints: 0,
    highScore: 0,
    questionsCorrect: 0,
    questionsWrong: 0,
    stealsWon: 0,
    challengesWon: 0,
    challengesLost: 0,
    updatedAt: null,
  };
}

export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function parseRecord<T>(raw: unknown): T | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  return raw as T;
}

export function getActiveBanInfo(u: StoredUser): {
  banned: boolean;
  permanent: boolean;
  until: string | null;
  reason: string | null;
} {
  if (u.usernameLower === FOUNDER_USERNAME_LOWER) {
    return { banned: false, permanent: false, until: null, reason: null };
  }
  if (u.permanentlyBanned) {
    return {
      banned: true,
      permanent: true,
      until: null,
      reason: u.banReason ?? 'Permanente Sperre durch das Moderationsteam.',
    };
  }
  if (u.bannedUntil) {
    const untilMs = Date.parse(u.bannedUntil);
    if (Number.isFinite(untilMs) && untilMs > Date.now()) {
      return {
        banned: true,
        permanent: false,
        until: u.bannedUntil,
        reason: u.banReason ?? 'Temporäre Sperre durch das Moderationsteam.',
      };
    }
  }
  return { banned: false, permanent: false, until: null, reason: null };
}

function toPublicUser(u: StoredUser): PublicUser {
  const role = resolveEffectiveRole(u.username, u.role, u.isAdmin);
  const ban = getActiveBanInfo(u);
  const avatarVersion = u.avatarVersion ?? 0;
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    role,
    isAdmin: isStaffRole(role),
    avatarUrl: u.hasAvatar && avatarVersion > 0 ? `/api/avatars/${encodeURIComponent(u.id)}?v=${avatarVersion}` : null,
    warnings: Array.isArray(u.warnings) ? u.warnings : [],
    bannedUntil: ban.until,
    permanentlyBanned: ban.permanent,
    banReason: ban.banned ? ban.reason : null,
    createdAt: u.createdAt,
  };
}

class RedisDatabase {
  public async ensureSeeded(): Promise<void> {
    const store = getStore();
    const currentVersion = await store.get<string>(KEY_SEED_VERSION);
    if (String(currentVersion ?? '') === SEED_VERSION) return;

    // Sync built-in seed categories & questions on version bump while preserving custom admin items
    const [existingCatsRaw, existingQsRaw] = await Promise.all([
      store.hgetall<Record<string, CategoryRecord>>(KEY_CATEGORIES),
      store.hgetall<Record<string, QuestionRecord>>(KEY_QUESTIONS),
    ]);
    const existingCats = existingCatsRaw ?? {};
    const existingQs = existingQsRaw ?? {};

    const seeded = buildSeedRecords();
    const catMap: Record<string, CategoryRecord> = {};
    for (const c of seeded.categories) {
      const existing = existingCats[c.id];
      catMap[c.id] = existing ? { ...c, order: existing.order, createdAt: existing.createdAt } : c;
    }

    const seededQIds = new Set(seeded.questions.map((q) => q.id));
    const qMap: Record<string, QuestionRecord> = {};
    for (const q of seeded.questions) {
      const existing = existingQs[q.id];
      qMap[q.id] = existing ? { ...q, createdAt: existing.createdAt } : q;
    }

    // Remove orphaned built-in seed IDs (q_cat_...) that no longer exist in current SEED_DATA
    // Custom admin-created questions use generated hex IDs (q_<12 hex>) and are never touched.
    const staleSeedQIds = Object.keys(existingQs).filter(
      (id) => id.startsWith('q_cat_') && !seededQIds.has(id)
    );

    const tasks: Promise<unknown>[] = [];
    if (Object.keys(catMap).length > 0) {
      tasks.push(store.hset(KEY_CATEGORIES, catMap));
    }
    if (Object.keys(qMap).length > 0) {
      tasks.push(store.hset(KEY_QUESTIONS, qMap));
    }
    if (staleSeedQIds.length > 0) {
      tasks.push(store.hdel(KEY_QUESTIONS, ...staleSeedQIds));
      tasks.push(store.hdel(KEY_QUESTION_USAGE, ...staleSeedQIds));
    }
    tasks.push(store.set(KEY_SEEDED, '1'));
    tasks.push(store.set(KEY_SEED_VERSION, SEED_VERSION));
    await Promise.all(tasks);
  }

  // --- Users ---
  public async createUser(name: string, username: string, password: string): Promise<PublicUser> {
    await this.ensureSeeded();
    const store = getStore();
    const usernameLower = username.toLowerCase();

    const existingId = await store.hget<string>(KEY_USERNAMES, usernameLower);
    if (existingId) {
      throw new Error('USERNAME_EXISTS');
    }

    const passwordHash = await hashPassword(password);

    // Strictly ONLY "Beolerger" ever receives founder role.
    // The first non-Beolerger account on a fresh DB claims manager so the app always stays manageable.
    let role: UserRole = 'user';
    if (usernameLower === FOUNDER_USERNAME_LOWER) {
      role = 'founder';
    } else {
      const claimedFirst = await store.set(KEY_MANAGER_CLAIMED, '1', { nx: true });
      if (claimedFirst === 'OK') {
        role = 'manager';
      }
    }

    const user: StoredUser = {
      id: generateId('usr'),
      name,
      username,
      usernameLower,
      passwordHash,
      role,
      isAdmin: isStaffRole(role),
      avatarVersion: 0,
      hasAvatar: false,
      warnings: [],
      bannedUntil: null,
      permanentlyBanned: false,
      banReason: null,
      sessionEpoch: 1,
      createdAt: new Date().toISOString(),
    };

    await store.hset(KEY_USERS, { [user.id]: user });
    await store.hset(KEY_USERNAMES, { [usernameLower]: user.id });
    return toPublicUser(user);
  }

  public async getUserByUsername(username: string): Promise<StoredUser | null> {
    const store = getStore();
    const userId = await store.hget<string>(KEY_USERNAMES, username.toLowerCase());
    if (!userId) return null;
    return this.getUserById(userId);
  }

  public async getUserById(id: string): Promise<StoredUser | null> {
    const store = getStore();
    const raw = await store.hget<StoredUser>(KEY_USERS, id);
    return parseRecord<StoredUser>(raw);
  }

  public async listStoredUsers(): Promise<StoredUser[]> {
    const store = getStore();
    const all = await store.hgetall<Record<string, StoredUser>>(KEY_USERS);
    if (!all) return [];
    const list: StoredUser[] = [];
    for (const v of Object.values(all)) {
      const parsed = parseRecord<StoredUser>(v);
      if (parsed) list.push(parsed);
    }
    return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  public async listPublicUsers(): Promise<PublicUser[]> {
    const users = await this.listStoredUsers();
    return users.map(toPublicUser);
  }

  public async hasAdminUser(): Promise<boolean> {
    const users = await this.listStoredUsers();
    return users.some((u) => isStaffRole(resolveEffectiveRole(u.username, u.role, u.isAdmin)));
  }

  public toPublic(u: StoredUser): PublicUser {
    return toPublicUser(u);
  }

  public async updateUserProfile(
    userId: string,
    updates: { name?: string; newPassword?: string }
  ): Promise<PublicUser | null> {
    const store = getStore();
    const user = await this.getUserById(userId);
    if (!user) return null;
    if (updates.name !== undefined) user.name = updates.name;
    if (updates.newPassword) {
      user.passwordHash = await hashPassword(updates.newPassword);
      // Keep current caller signed in after password change by not bumping epoch here
    }
    user.role = resolveEffectiveRole(user.username, user.role, user.isAdmin);
    user.isAdmin = isStaffRole(user.role);
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }

  public async setUserAvatar(
    userId: string,
    mime: StoredAvatar['mime'],
    base64: string
  ): Promise<PublicUser | null> {
    const store = getStore();
    const user = await this.getUserById(userId);
    if (!user) return null;
    await store.hset(KEY_AVATARS, { [userId]: { mime, base64 } });
    user.hasAvatar = true;
    user.avatarVersion = (user.avatarVersion ?? 0) + 1;
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }

  public async removeUserAvatar(userId: string): Promise<PublicUser | null> {
    const store = getStore();
    const user = await this.getUserById(userId);
    if (!user) return null;
    await store.hdel(KEY_AVATARS, userId);
    user.hasAvatar = false;
    user.avatarVersion = (user.avatarVersion ?? 0) + 1;
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }

  public async getUserAvatar(userId: string): Promise<StoredAvatar | null> {
    const store = getStore();
    const raw = await store.hget<StoredAvatar>(KEY_AVATARS, userId);
    return parseRecord<StoredAvatar>(raw);
  }

  public async acknowledgeWarnings(userId: string): Promise<PublicUser | null> {
    const store = getStore();
    const user = await this.getUserById(userId);
    if (!user) return null;
    user.warnings = (user.warnings ?? []).map((w) => ({ ...w, acknowledged: true }));
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }

  public async issueWarning(
    targetUserId: string,
    reason: string,
    issuedBy: string
  ): Promise<PublicUser | null> {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return null;
    const warning: UserWarning = {
      id: generateId('warn'),
      reason,
      issuedBy,
      issuedAt: new Date().toISOString(),
      acknowledged: false,
    };
    user.warnings = [warning, ...(user.warnings ?? [])].slice(0, 20);
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }

  public async deleteWarning(
    targetUserId: string,
    warningId: string
  ): Promise<{ user?: PublicUser; removed?: UserWarning }> {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return {};
    const existing = Array.isArray(user.warnings) ? user.warnings : [];
    const removed = existing.find((w) => w.id === warningId);
    if (!removed) return {};
    user.warnings = existing.filter((w) => w.id !== warningId);
    await store.hset(KEY_USERS, { [user.id]: user });
    return { user: toPublicUser(user), removed };
  }

  public async applyBan(
    targetUserId: string,
    opts: { permanent: boolean; durationHours?: number; reason: string }
  ): Promise<PublicUser | null> {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user || user.usernameLower === FOUNDER_USERNAME_LOWER) return null;

    if (opts.permanent) {
      user.permanentlyBanned = true;
      user.bannedUntil = null;
    } else {
      const hours = Math.max(1, Math.min(24 * 365, opts.durationHours ?? 24));
      user.permanentlyBanned = false;
      user.bannedUntil = new Date(Date.now() + hours * 3600 * 1000).toISOString();
    }
    user.banReason = opts.reason;
    // Increment sessionEpoch so every existing cookie/session becomes invalid immediately
    user.sessionEpoch = (user.sessionEpoch ?? 1) + 1;
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }

  public async unbanUser(targetUserId: string): Promise<PublicUser | null> {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return null;
    user.permanentlyBanned = false;
    user.bannedUntil = null;
    user.banReason = null;
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }

  public async adminUpdateUser(
    targetUserId: string,
    updates: {
      name?: string;
      role?: UserRole;
      newPassword?: string;
      unban?: boolean;
    }
  ): Promise<{ user?: PublicUser; error?: string }> {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return { error: 'NOT_FOUND' };

    if (updates.name !== undefined) user.name = updates.name;
    if (updates.role !== undefined) {
      if (user.usernameLower === FOUNDER_USERNAME_LOWER) {
        user.role = 'founder';
      } else if (updates.role !== 'founder') {
        user.role = updates.role;
      }
      user.role = resolveEffectiveRole(user.username, user.role, user.isAdmin);
      user.isAdmin = isStaffRole(user.role);
    }
    if (updates.newPassword) {
      user.passwordHash = await hashPassword(updates.newPassword);
      user.sessionEpoch = (user.sessionEpoch ?? 1) + 1;
    }
    if (updates.unban) {
      user.permanentlyBanned = false;
      user.bannedUntil = null;
      user.banReason = null;
    }
    await store.hset(KEY_USERS, { [user.id]: user });
    return { user: toPublicUser(user) };
  }

  public async deleteUser(targetUserId: string): Promise<{ ok: boolean; error?: string }> {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return { ok: false, error: 'NOT_FOUND' };
    if (user.usernameLower === FOUNDER_USERNAME_LOWER) {
      return { ok: false, error: 'PROTECTED_FOUNDER' };
    }

    await Promise.all([
      store.hdel(KEY_USERS, user.id),
      store.hdel(KEY_USERNAMES, user.usernameLower),
      store.hdel(KEY_AVATARS, user.id),
      store.hdel(KEY_STATS, user.id),
    ]);
    return { ok: true };
  }

  // --- Sessions ---
  public async createSession(rawToken: string, userId: string): Promise<void> {
    const store = getStore();
    const user = await this.getUserById(userId);
    const tokenHash = hashSessionToken(rawToken);
    const session: StoredSession = {
      userId,
      sessionEpoch: user?.sessionEpoch ?? 1,
      createdAt: new Date().toISOString(),
    };
    await store.set(sessionKey(tokenHash), session, { ex: SESSION_TTL_SECONDS });
  }

  public async getSessionState(rawToken: string | undefined): Promise<{
    user: PublicUser | null;
    bannedInfo?: { permanent: boolean; until: string | null; reason: string | null };
  }> {
    if (!rawToken) return { user: null };
    const store = getStore();
    const tokenHash = hashSessionToken(rawToken);
    const raw = await store.get<StoredSession>(sessionKey(tokenHash));
    const session = parseRecord<StoredSession>(raw);
    if (!session?.userId) return { user: null };
    const user = await this.getUserById(session.userId);
    if (!user) return { user: null };

    const ban = getActiveBanInfo(user);
    if (ban.banned) {
      await store.del(sessionKey(tokenHash));
      return { user: null, bannedInfo: { permanent: ban.permanent, until: ban.until, reason: ban.reason } };
    }

    const currentEpoch = user.sessionEpoch ?? 1;
    if ((session.sessionEpoch ?? 1) !== currentEpoch) {
      await store.del(sessionKey(tokenHash));
      return { user: null };
    }

    return { user: toPublicUser(user) };
  }

  public async getUserBySessionToken(rawToken: string | undefined): Promise<PublicUser | null> {
    const state = await this.getSessionState(rawToken);
    return state.user;
  }

  public async deleteSession(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const store = getStore();
    await store.del(sessionKey(hashSessionToken(rawToken)));
  }

  // --- Reports ---
  public async createReport(input: {
    reporter: PublicUser;
    reported: PublicUser;
    roomCode: string | null;
    reason: ReportReason;
    details: string;
  }): Promise<ReportRecord> {
    const store = getStore();
    const report: ReportRecord = {
      id: generateId('rpt'),
      reporterUserId: input.reporter.id,
      reporterName: input.reporter.name,
      reporterUsername: input.reporter.username,
      reportedUserId: input.reported.id,
      reportedName: input.reported.name,
      reportedUsername: input.reported.username,
      reportedRole: input.reported.role,
      roomCode: input.roomCode,
      reason: input.reason,
      details: input.details,
      status: 'open',
      resolutionNote: null,
      resolvedByName: null,
      resolvedByRole: null,
      resolvedAt: null,
      createdAt: new Date().toISOString(),
    };
    await store.hset(KEY_REPORTS, { [report.id]: report });
    return report;
  }

  public async getReportById(id: string): Promise<ReportRecord | null> {
    const store = getStore();
    const raw = await store.hget<ReportRecord>(KEY_REPORTS, id);
    return parseRecord<ReportRecord>(raw);
  }

  public async listReports(): Promise<ReportRecord[]> {
    const store = getStore();
    const all = await store.hgetall<Record<string, ReportRecord>>(KEY_REPORTS);
    if (!all) return [];
    const list: ReportRecord[] = [];
    for (const v of Object.values(all)) {
      const parsed = parseRecord<ReportRecord>(v);
      if (parsed) list.push(parsed);
    }
    return list.sort((a, b) => {
      if (a.status === 'open' && b.status !== 'open') return -1;
      if (a.status !== 'open' && b.status === 'open') return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }

  public async countOpenReports(): Promise<number> {
    const all = await this.listReports();
    return all.filter((r) => r.status === 'open').length;
  }

  public async markReportResolved(
    reportId: string,
    decision: ReportDecision,
    resolver: PublicUser,
    note: string
  ): Promise<ReportRecord | null> {
    const store = getStore();
    const report = await this.getReportById(reportId);
    if (!report) return null;
    const statusMap: Record<ReportDecision, ReportStatus> = {
      dismiss: 'dismissed',
      warn: 'warned',
      temp_ban: 'temp_ban',
      perm_ban: 'perm_ban',
    };
    report.status = statusMap[decision];
    report.resolutionNote = note || null;
    report.resolvedByName = resolver.name;
    report.resolvedByRole = resolver.role;
    report.resolvedAt = new Date().toISOString();
    await store.hset(KEY_REPORTS, { [report.id]: report });
    return report;
  }

  public async deleteReport(reportId: string): Promise<ReportRecord | null> {
    const store = getStore();
    const report = await this.getReportById(reportId);
    if (!report) return null;
    await store.hdel(KEY_REPORTS, reportId);
    return report;
  }

  // --- Categories ---
  public async listCategories(): Promise<CategoryRecord[]> {
    await this.ensureSeeded();
    const store = getStore();
    const all = await store.hgetall<Record<string, CategoryRecord>>(KEY_CATEGORIES);
    if (!all) return [];
    const list: CategoryRecord[] = [];
    for (const v of Object.values(all)) {
      const parsed = parseRecord<CategoryRecord>(v);
      if (parsed) list.push(parsed);
    }
    return list.sort((a, b) => a.order - b.order);
  }

  public async createCategory(name: string): Promise<CategoryRecord> {
    const store = getStore();
    const existing = await this.listCategories();
    const maxOrder = existing.reduce((m, c) => Math.max(m, c.order), -1);
    const cat: CategoryRecord = {
      id: generateId('cat'),
      name,
      order: maxOrder + 1,
      createdAt: new Date().toISOString(),
    };
    await store.hset(KEY_CATEGORIES, { [cat.id]: cat });
    return cat;
  }

  public async updateCategory(id: string, name: string): Promise<CategoryRecord | null> {
    const store = getStore();
    const raw = await store.hget<CategoryRecord>(KEY_CATEGORIES, id);
    const cat = parseRecord<CategoryRecord>(raw);
    if (!cat) return null;
    cat.name = name;
    await store.hset(KEY_CATEGORIES, { [cat.id]: cat });
    return cat;
  }

  public async deleteCategory(id: string): Promise<boolean> {
    const store = getStore();
    const existing = await store.hget<CategoryRecord>(KEY_CATEGORIES, id);
    if (!existing) return false;
    await store.hdel(KEY_CATEGORIES, id);
    const questions = await this.listQuestions();
    const toDelete = questions.filter((q) => q.categoryId === id).map((q) => q.id);
    if (toDelete.length > 0) {
      await store.hdel(KEY_QUESTIONS, ...toDelete);
    }
    return true;
  }

  // --- Questions ---
  public async listQuestions(): Promise<QuestionRecord[]> {
    await this.ensureSeeded();
    const store = getStore();
    const all = await store.hgetall<Record<string, QuestionRecord>>(KEY_QUESTIONS);
    if (!all) return [];
    const list: QuestionRecord[] = [];
    for (const v of Object.values(all)) {
      const parsed = parseRecord<QuestionRecord>(v);
      if (parsed) list.push(parsed);
    }
    return list;
  }

  public async getQuestionsByCategory(categoryId: string): Promise<QuestionRecord[]> {
    const all = await this.listQuestions();
    return all.filter((q) => q.categoryId === categoryId);
  }

  public async createQuestion(input: {
    categoryId: string;
    points: PointValue;
    prompt: string;
    answer: string;
    acceptedAnswers: string[];
    options?: string[];
    flagCode?: string;
    imageUrl?: string;
  }): Promise<QuestionRecord | null> {
    const store = getStore();
    const cat = await store.hget<CategoryRecord>(KEY_CATEGORIES, input.categoryId);
    if (!cat) return null;
    const deduped = Array.from(
      new Set([input.answer, ...input.acceptedAnswers].map((s) => s.trim()).filter(Boolean))
    );
    const cleanOptions = Array.isArray(input.options)
      ? Array.from(new Set(input.options.map((s) => s.trim()).filter(Boolean))).slice(0, 4)
      : [];
    const q: QuestionRecord = {
      id: generateId('q'),
      categoryId: input.categoryId,
      points: input.points,
      prompt: input.prompt,
      answer: input.answer,
      acceptedAnswers: deduped,
      ...(cleanOptions.length >= 2 ? { options: cleanOptions } : {}),
      ...(input.flagCode ? { flagCode: input.flagCode } : {}),
      ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
      createdAt: new Date().toISOString(),
    };
    await store.hset(KEY_QUESTIONS, { [q.id]: q });
    return q;
  }

  public async updateQuestion(
    id: string,
    input: {
      categoryId?: string;
      points?: PointValue;
      prompt?: string;
      answer?: string;
      acceptedAnswers?: string[];
      options?: string[] | null;
      flagCode?: string | null;
      imageUrl?: string | null;
    }
  ): Promise<QuestionRecord | null> {
    const store = getStore();
    const raw = await store.hget<QuestionRecord>(KEY_QUESTIONS, id);
    const q = parseRecord<QuestionRecord>(raw);
    if (!q) return null;
    if (input.categoryId !== undefined) {
      const cat = await store.hget<CategoryRecord>(KEY_CATEGORIES, input.categoryId);
      if (!cat) return null;
      q.categoryId = input.categoryId;
    }
    if (input.points !== undefined) q.points = input.points;
    if (input.prompt !== undefined) q.prompt = input.prompt;
    if (input.answer !== undefined) q.answer = input.answer;
    if (input.acceptedAnswers !== undefined) {
      q.acceptedAnswers = Array.from(
        new Set([q.answer, ...input.acceptedAnswers].map((s) => s.trim()).filter(Boolean))
      );
    }
    if (input.options !== undefined) {
      const cleanOptions = Array.isArray(input.options)
        ? Array.from(new Set(input.options.map((s) => s.trim()).filter(Boolean))).slice(0, 4)
        : [];
      if (cleanOptions.length >= 2) q.options = cleanOptions;
      else delete q.options;
    }
    if (input.flagCode !== undefined) {
      if (input.flagCode) q.flagCode = input.flagCode;
      else delete q.flagCode;
    }
    if (input.imageUrl !== undefined) {
      if (input.imageUrl) q.imageUrl = input.imageUrl;
      else delete q.imageUrl;
    }
    await store.hset(KEY_QUESTIONS, { [q.id]: q });
    return q;
  }

  public async deleteQuestion(id: string): Promise<boolean> {
    const store = getStore();
    const existing = await store.hget<QuestionRecord>(KEY_QUESTIONS, id);
    if (!existing) return false;
    await Promise.all([
      store.hdel(KEY_QUESTIONS, id),
      store.hdel(KEY_QUESTION_USAGE, id),
    ]);
    return true;
  }

  public async getQuestionUsageMap(): Promise<Record<string, number>> {
    const store = getStore();
    const raw = await store.hgetall<Record<string, number | string>>(KEY_QUESTION_USAGE);
    if (!raw) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) out[k] = n;
    }
    return out;
  }

  public async markQuestionsUsed(ids: string[], nowMs = Date.now()): Promise<void> {
    if (ids.length === 0) return;
    const store = getStore();
    // Monotonic composite score (ms * 1000 + seq%1000) stays strictly below Number.MAX_SAFE_INTEGER
    // and guarantees consecutive rounds never collide even inside the same millisecond.
    const seq = await store.incr(KEY_QUESTION_USAGE_SEQ);
    const stamp = Math.max(nowMs, 1) * 1000 + (seq % 1000);
    const map: Record<string, number> = {};
    for (const id of ids) {
      map[id] = stamp;
    }
    await store.hset(KEY_QUESTION_USAGE, map);
  }

  // --- Stats & Leaderboard ---
  public async getUserStats(userId: string): Promise<UserStats> {
    const store = getStore();
    const raw = await store.hget<UserStats>(KEY_STATS, userId);
    const parsed = parseRecord<UserStats>(raw);
    return parsed ? { ...emptyUserStats(), ...parsed } : emptyUserStats();
  }

  public async incrementUserStats(
    userId: string,
    delta: Partial<{
      gamesPlayed: number;
      gamesWon: number;
      totalPoints: number;
      highScoreCandidate: number;
      questionsCorrect: number;
      questionsWrong: number;
      stealsWon: number;
      challengesWon: number;
      challengesLost: number;
    }>
  ): Promise<void> {
    const store = getStore();
    const current = await this.getUserStats(userId);
    current.gamesPlayed += delta.gamesPlayed ?? 0;
    current.gamesWon += delta.gamesWon ?? 0;
    current.totalPoints += delta.totalPoints ?? 0;
    if (
      typeof delta.highScoreCandidate === 'number' &&
      delta.highScoreCandidate > current.highScore
    ) {
      current.highScore = delta.highScoreCandidate;
    }
    current.questionsCorrect = Math.max(0, current.questionsCorrect + (delta.questionsCorrect ?? 0));
    current.questionsWrong = Math.max(0, current.questionsWrong + (delta.questionsWrong ?? 0));
    current.stealsWon += delta.stealsWon ?? 0;
    current.challengesWon += delta.challengesWon ?? 0;
    current.challengesLost += delta.challengesLost ?? 0;
    current.updatedAt = new Date().toISOString();
    await store.hset(KEY_STATS, { [userId]: current });
  }

  public async getLeaderboard(limit = 25): Promise<LeaderboardEntry[]> {
    const store = getStore();
    const [users, statsRaw] = await Promise.all([
      this.listStoredUsers(),
      store.hgetall<Record<string, UserStats>>(KEY_STATS),
    ]);
    const statsMap = statsRaw ?? {};
    const entries: LeaderboardEntry[] = [];

    for (const u of users) {
      const ban = getActiveBanInfo(u);
      if (ban.banned) continue;
      const rawStats = parseRecord<UserStats>(statsMap[u.id]);
      if (!rawStats) continue;
      const stats = { ...emptyUserStats(), ...rawStats };
      const totalAnswers = stats.questionsCorrect + stats.questionsWrong;
      if (stats.gamesPlayed === 0 && totalAnswers === 0) continue;
      const pub = toPublicUser(u);
      entries.push({
        userId: pub.id,
        name: pub.name,
        username: pub.username,
        role: pub.role,
        avatarUrl: pub.avatarUrl,
        gamesPlayed: stats.gamesPlayed,
        gamesWon: stats.gamesWon,
        winRate: stats.gamesPlayed > 0 ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100) : 0,
        totalPoints: stats.totalPoints,
        highScore: stats.highScore,
        questionsCorrect: stats.questionsCorrect,
        questionsWrong: stats.questionsWrong,
        accuracy: totalAnswers > 0 ? Math.round((stats.questionsCorrect / totalAnswers) * 100) : 0,
        stealsWon: stats.stealsWon,
      });
    }

    entries.sort((a, b) => {
      if (b.gamesWon !== a.gamesWon) return b.gamesWon - a.gamesWon;
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      return b.accuracy - a.accuracy;
    });

    return entries.slice(0, limit);
  }

  // --- Match History ---
  public async recordMatch(match: MatchHistoryRecord): Promise<void> {
    const store = getStore();
    const existing = await this.listRecentMatches(40);
    const updated = [match, ...existing].slice(0, 40);
    await store.set(KEY_MATCHES, updated);
  }

  public async listRecentMatches(limit = 20): Promise<MatchHistoryRecord[]> {
    const store = getStore();
    const raw = await store.get<MatchHistoryRecord[]>(KEY_MATCHES);
    const parsed = parseRecord<MatchHistoryRecord[]>(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, limit);
  }

  // --- Moderation Audit Log ---
  public async addAuditLog(input: {
    action: AuditAction;
    actor: PublicUser;
    targetLabel: string;
    details: string;
  }): Promise<void> {
    const store = getStore();
    const existing = await this.listAuditLogs(80);
    const entry: AuditLogEntry = {
      id: generateId('aud'),
      action: input.action,
      actorUserId: input.actor.id,
      actorName: input.actor.name,
      actorRole: input.actor.role,
      targetLabel: input.targetLabel.slice(0, 100),
      details: input.details.slice(0, 300),
      createdAt: new Date().toISOString(),
    };
    await store.set(KEY_AUDIT, [entry, ...existing].slice(0, 80));
  }

  public async listAuditLogs(limit = 50): Promise<AuditLogEntry[]> {
    const store = getStore();
    const raw = await store.get<AuditLogEntry[]>(KEY_AUDIT);
    const parsed = parseRecord<AuditLogEntry[]>(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, limit);
  }

  // --- Question Bank Import / Export ---
  public async exportQuestionBank(): Promise<{
    categories: { name: string }[];
    questions: {
      category: string;
      points: PointValue;
      prompt: string;
      answer: string;
      acceptedAnswers: string[];
      options?: string[];
      flagCode?: string;
      imageUrl?: string;
    }[];
  }> {
    const [categories, questions] = await Promise.all([
      this.listCategories(),
      this.listQuestions(),
    ]);
    const catNameById = new Map(categories.map((c) => [c.id, c.name]));
    return {
      categories: categories.map((c) => ({ name: c.name })),
      questions: questions
        .map((q) => {
          const category = catNameById.get(q.categoryId);
          if (!category) return null;
          return {
            category,
            points: q.points,
            prompt: q.prompt,
            answer: q.answer,
            acceptedAnswers: q.acceptedAnswers,
            ...(q.options && q.options.length >= 2 ? { options: q.options } : {}),
            ...(q.flagCode ? { flagCode: q.flagCode } : {}),
            ...(q.imageUrl ? { imageUrl: q.imageUrl } : {}),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null),
    };
  }

  public async importQuestionBank(payload: {
    categories?: { name?: unknown }[];
    questions?: {
      category?: unknown;
      points?: unknown;
      prompt?: unknown;
      answer?: unknown;
      acceptedAnswers?: unknown;
      options?: unknown;
      flagCode?: unknown;
      imageUrl?: unknown;
    }[];
  }): Promise<{ importedCategories: number; importedQuestions: number; skipped: number }> {
    const existingCats = await this.listCategories();
    const existingQs = await this.listQuestions();

    const catByLower = new Map<string, CategoryRecord>();
    for (const c of existingCats) catByLower.set(c.name.trim().toLowerCase(), c);

    const existingSignatures = new Set<string>();
    for (const q of existingQs) {
      existingSignatures.add(`${q.categoryId}|${q.points}|${normalizeAnswer(q.prompt)}|${q.flagCode ?? ''}`);
    }

    let importedCategories = 0;
    let importedQuestions = 0;
    let skipped = 0;

    const rawCats = Array.isArray(payload.categories) ? payload.categories.slice(0, 60) : [];
    for (const rc of rawCats) {
      const name = typeof rc?.name === 'string' ? rc.name.trim().slice(0, 40) : '';
      if (name.length < 2) continue;
      const lower = name.toLowerCase();
      if (!catByLower.has(lower)) {
        const created = await this.createCategory(name);
        catByLower.set(lower, created);
        importedCategories++;
      }
    }

    const validPoints = new Set<number>([100, 200, 300, 500]);
    const rawQs = Array.isArray(payload.questions) ? payload.questions.slice(0, 800) : [];
    for (const rq of rawQs) {
      const catName = typeof rq?.category === 'string' ? rq.category.trim().slice(0, 40) : '';
      const points = Number(rq?.points);
      const prompt = typeof rq?.prompt === 'string' ? rq.prompt.trim().slice(0, 300) : '';
      const answer = typeof rq?.answer === 'string' ? rq.answer.trim().slice(0, 120) : '';
      if (catName.length < 2 || !validPoints.has(points) || prompt.length < 3 || answer.length < 1) {
        skipped++;
        continue;
      }

      const lower = catName.toLowerCase();
      let cat = catByLower.get(lower);
      if (!cat) {
        cat = await this.createCategory(catName);
        catByLower.set(lower, cat);
        importedCategories++;
      }

      const flagCode =
        typeof rq.flagCode === 'string' && /^[a-z]{2}(-[a-z]{2,3})?$/i.test(rq.flagCode.trim())
          ? rq.flagCode.trim().toLowerCase()
          : undefined;

      let imageUrl: string | undefined;
      if (typeof rq.imageUrl === 'string' && rq.imageUrl.trim()) {
        const trimmedImg = rq.imageUrl.trim();
        if (trimmedImg.startsWith('/assets/')) {
          imageUrl = trimmedImg.slice(0, 400);
        } else {
          try {
            const parsed = new URL(trimmedImg);
            if (parsed.protocol === 'https:') imageUrl = parsed.toString().slice(0, 400);
          } catch {
            imageUrl = undefined;
          }
        }
      }

      const sig = `${cat.id}|${points}|${normalizeAnswer(prompt)}|${flagCode ?? ''}`;
      if (existingSignatures.has(sig)) {
        skipped++;
        continue;
      }

      const acceptedAnswers = Array.isArray(rq.acceptedAnswers)
        ? rq.acceptedAnswers
            .filter((s): s is string => typeof s === 'string')
            .map((s) => s.trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, 15)
        : [];

      const options = Array.isArray(rq.options)
        ? Array.from(
            new Set(
              rq.options
                .filter((s): s is string => typeof s === 'string')
                .map((s) => s.trim().slice(0, 100))
                .filter(Boolean)
            )
          ).slice(0, 4)
        : undefined;

      const created = await this.createQuestion({
        categoryId: cat.id,
        points: points as PointValue,
        prompt,
        answer,
        acceptedAnswers,
        options: options && options.length >= 2 ? options : undefined,
        flagCode,
        imageUrl,
      });
      if (created) {
        existingSignatures.add(sig);
        importedQuestions++;
      } else {
        skipped++;
      }
    }

    return { importedCategories, importedQuestions, skipped };
  }
}

export const db = new RedisDatabase();
