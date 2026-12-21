import {
  AVATAR_ICON_IDS,
  type AvatarIconId,
  type CategoryRecord,
  type PointValue,
  type PublicUser,
  type QuestionRecord,
} from '../src/types';
import { getStore } from './redis';
import { buildSeedRecords, SEED_VERSION } from './seed';
import { generateId, hashPassword, hashSessionToken } from './utils';

export interface StoredUser {
  id: string;
  name: string;
  username: string;
  usernameLower: string;
  passwordHash: string;
  isAdmin: boolean;
  avatarIcon?: AvatarIconId;
  createdAt: string;
}

interface StoredSession {
  userId: string;
  createdAt: string;
}

const KEY_USERS = 'qd:users';
const KEY_USERNAMES = 'qd:usernames';
const KEY_CATEGORIES = 'qd:categories';
const KEY_QUESTIONS = 'qd:questions';
const KEY_SEEDED = 'qd:seeded';
const KEY_SEED_VERSION = 'qd:seed_version';
const KEY_ADMIN_CLAIMED = 'qd:admin_claimed';
const sessionKey = (tokenHash: string) => `qd:session:${tokenHash}`;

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

function isValidAvatar(val: unknown): val is AvatarIconId {
  return typeof val === 'string' && AVATAR_ICON_IDS.includes(val as AvatarIconId);
}

function toPublicUser(u: StoredUser): PublicUser {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    isAdmin: u.isAdmin,
    avatarIcon: isValidAvatar(u.avatarIcon) ? u.avatarIcon : 'user',
    createdAt: u.createdAt,
  };
}

class RedisDatabase {
  public async ensureSeeded(): Promise<void> {
    const store = getStore();
    const currentVersion = await store.get<string>(KEY_SEED_VERSION);
    if (String(currentVersion ?? '') === SEED_VERSION) return;

    // Additive seeding: merge missing seed categories & questions without overwriting admin edits
    const [existingCatsRaw, existingQsRaw] = await Promise.all([
      store.hgetall<Record<string, CategoryRecord>>(KEY_CATEGORIES),
      store.hgetall<Record<string, QuestionRecord>>(KEY_QUESTIONS),
    ]);
    const existingCats = existingCatsRaw ?? {};
    const existingQs = existingQsRaw ?? {};

    const seeded = buildSeedRecords();
    const catMap: Record<string, CategoryRecord> = {};
    for (const c of seeded.categories) {
      if (!existingCats[c.id]) catMap[c.id] = c;
    }
    const qMap: Record<string, QuestionRecord> = {};
    for (const q of seeded.questions) {
      if (!existingQs[q.id]) qMap[q.id] = q;
    }

    const tasks: Promise<unknown>[] = [];
    if (Object.keys(catMap).length > 0) {
      tasks.push(store.hset(KEY_CATEGORIES, catMap));
    }
    if (Object.keys(qMap).length > 0) {
      tasks.push(store.hset(KEY_QUESTIONS, qMap));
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
    // Atomically claim the very first user as Admin
    const claimedAdmin = await store.set(KEY_ADMIN_CLAIMED, '1', { nx: true });
    const isAdmin = claimedAdmin === 'OK';

    const user: StoredUser = {
      id: generateId('usr'),
      name,
      username,
      usernameLower,
      passwordHash,
      isAdmin,
      avatarIcon: 'user',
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
    return users.some((u) => u.isAdmin);
  }

  public toPublic(u: StoredUser): PublicUser {
    return toPublicUser(u);
  }

  public async updateUserProfile(
    userId: string,
    updates: { name?: string; newPassword?: string; avatarIcon?: AvatarIconId }
  ): Promise<PublicUser | null> {
    const store = getStore();
    const user = await this.getUserById(userId);
    if (!user) return null;
    if (updates.name !== undefined) user.name = updates.name;
    if (updates.avatarIcon !== undefined && isValidAvatar(updates.avatarIcon)) {
      user.avatarIcon = updates.avatarIcon;
    }
    if (updates.newPassword) {
      user.passwordHash = await hashPassword(updates.newPassword);
    }
    await store.hset(KEY_USERS, { [user.id]: user });
    return toPublicUser(user);
  }

  public async adminUpdateUser(
    targetUserId: string,
    updates: { name?: string; isAdmin?: boolean; newPassword?: string }
  ): Promise<{ user?: PublicUser; error?: string }> {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return { error: 'NOT_FOUND' };

    if (updates.isAdmin === false && user.isAdmin) {
      const all = await this.listStoredUsers();
      const adminCount = all.filter((u) => u.isAdmin).length;
      if (adminCount <= 1) return { error: 'LAST_ADMIN' };
    }

    if (updates.name !== undefined) user.name = updates.name;
    if (typeof updates.isAdmin === 'boolean') user.isAdmin = updates.isAdmin;
    if (updates.newPassword) {
      user.passwordHash = await hashPassword(updates.newPassword);
    }
    await store.hset(KEY_USERS, { [user.id]: user });
    return { user: toPublicUser(user) };
  }

  public async deleteUser(targetUserId: string): Promise<{ ok: boolean; error?: string }> {
    const store = getStore();
    const user = await this.getUserById(targetUserId);
    if (!user) return { ok: false, error: 'NOT_FOUND' };

    if (user.isAdmin) {
      const all = await this.listStoredUsers();
      const adminCount = all.filter((u) => u.isAdmin).length;
      if (adminCount <= 1) return { ok: false, error: 'LAST_ADMIN' };
    }

    await Promise.all([
      store.hdel(KEY_USERS, user.id),
      store.hdel(KEY_USERNAMES, user.usernameLower),
    ]);
    return { ok: true };
  }

  // --- Sessions ---
  public async createSession(rawToken: string, userId: string): Promise<void> {
    const store = getStore();
    const tokenHash = hashSessionToken(rawToken);
    const session: StoredSession = {
      userId,
      createdAt: new Date().toISOString(),
    };
    await store.set(sessionKey(tokenHash), session, { ex: SESSION_TTL_SECONDS });
  }

  public async getUserBySessionToken(rawToken: string | undefined): Promise<PublicUser | null> {
    if (!rawToken) return null;
    const store = getStore();
    const tokenHash = hashSessionToken(rawToken);
    const raw = await store.get<StoredSession>(sessionKey(tokenHash));
    const session = parseRecord<StoredSession>(raw);
    if (!session?.userId) return null;
    const user = await this.getUserById(session.userId);
    return user ? toPublicUser(user) : null;
  }

  public async deleteSession(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const store = getStore();
    await store.del(sessionKey(hashSessionToken(rawToken)));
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
  }): Promise<QuestionRecord | null> {
    const store = getStore();
    const cat = await store.hget<CategoryRecord>(KEY_CATEGORIES, input.categoryId);
    if (!cat) return null;
    const deduped = Array.from(
      new Set([input.answer, ...input.acceptedAnswers].map((s) => s.trim()).filter(Boolean))
    );
    const q: QuestionRecord = {
      id: generateId('q'),
      categoryId: input.categoryId,
      points: input.points,
      prompt: input.prompt,
      answer: input.answer,
      acceptedAnswers: deduped,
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
    await store.hset(KEY_QUESTIONS, { [q.id]: q });
    return q;
  }

  public async deleteQuestion(id: string): Promise<boolean> {
    const store = getStore();
    const existing = await store.hget<QuestionRecord>(KEY_QUESTIONS, id);
    if (!existing) return false;
    await store.hdel(KEY_QUESTIONS, id);
    return true;
  }
}

export const db = new RedisDatabase();
