import fs from 'node:fs';
import path from 'node:path';
import type { CategoryRecord, PointValue, PublicUser, QuestionRecord } from '../src/types.ts';
import { buildSeedRecords } from './seed.ts';
import { generateId, hashPassword, hashSessionToken } from './utils.ts';

export interface StoredUser {
  id: string;
  name: string;
  username: string;
  usernameLower: string;
  passwordHash: string;
  isAdmin: boolean;
  createdAt: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAtMs: number;
}

interface DatabaseSchema {
  users: StoredUser[];
  sessions: StoredSession[];
  categories: CategoryRecord[];
  questions: QuestionRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'quizduell-db.json');
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

function toPublicUser(u: StoredUser): PublicUser {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    isAdmin: u.isAdmin,
    createdAt: u.createdAt,
  };
}

class JsonDatabase {
  private data: DatabaseSchema;

  constructor() {
    this.data = this.load();
  }

  private load(): DatabaseSchema {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
        if (
          Array.isArray(parsed.users) &&
          Array.isArray(parsed.sessions) &&
          Array.isArray(parsed.categories) &&
          Array.isArray(parsed.questions)
        ) {
          const now = Date.now();
          return {
            users: parsed.users,
            sessions: parsed.sessions.filter((s) => s.expiresAtMs > now),
            categories: parsed.categories,
            questions: parsed.questions,
          };
        }
      }
    } catch {
      // Fall through to seed fresh DB
    }
    const seeded = buildSeedRecords();
    const initial: DatabaseSchema = {
      users: [],
      sessions: [],
      categories: seeded.categories,
      questions: seeded.questions,
    };
    this.saveData(initial);
    return initial;
  }

  private saveData(data: DatabaseSchema): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, DB_FILE);
  }

  private persist(): void {
    this.saveData(this.data);
  }

  // --- Users ---
  public async createUser(name: string, username: string, password: string): Promise<PublicUser> {
    const usernameLower = username.toLowerCase();
    if (this.data.users.some((u) => u.usernameLower === usernameLower)) {
      throw new Error('USERNAME_EXISTS');
    }
    const passwordHash = await hashPassword(password);
    const isFirstUser = this.data.users.length === 0;
    const user: StoredUser = {
      id: generateId('usr'),
      name,
      username,
      usernameLower,
      passwordHash,
      isAdmin: isFirstUser,
      createdAt: new Date().toISOString(),
    };
    this.data.users.push(user);
    this.persist();
    return toPublicUser(user);
  }

  public getUserByUsername(username: string): StoredUser | undefined {
    const lower = username.toLowerCase();
    return this.data.users.find((u) => u.usernameLower === lower);
  }

  public getUserById(id: string): StoredUser | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  public listPublicUsers(): PublicUser[] {
    return this.data.users.map(toPublicUser);
  }

  public hasAdminUser(): boolean {
    return this.data.users.some((u) => u.isAdmin);
  }

  public toPublic(u: StoredUser): PublicUser {
    return toPublicUser(u);
  }

  public async updateUserProfile(
    userId: string,
    updates: { name?: string; newPassword?: string }
  ): Promise<PublicUser | null> {
    const user = this.data.users.find((u) => u.id === userId);
    if (!user) return null;
    if (updates.name !== undefined) {
      user.name = updates.name;
    }
    if (updates.newPassword) {
      user.passwordHash = await hashPassword(updates.newPassword);
    }
    this.persist();
    return toPublicUser(user);
  }

  public async adminUpdateUser(
    targetUserId: string,
    updates: { name?: string; isAdmin?: boolean; newPassword?: string }
  ): Promise<{ user?: PublicUser; error?: string }> {
    const user = this.data.users.find((u) => u.id === targetUserId);
    if (!user) return { error: 'NOT_FOUND' };
    if (updates.isAdmin === false && user.isAdmin) {
      const adminCount = this.data.users.filter((u) => u.isAdmin).length;
      if (adminCount <= 1) return { error: 'LAST_ADMIN' };
    }
    if (updates.name !== undefined) user.name = updates.name;
    if (typeof updates.isAdmin === 'boolean') user.isAdmin = updates.isAdmin;
    if (updates.newPassword) {
      user.passwordHash = await hashPassword(updates.newPassword);
    }
    this.persist();
    return { user: toPublicUser(user) };
  }

  public deleteUser(targetUserId: string): { ok: boolean; error?: string } {
    const idx = this.data.users.findIndex((u) => u.id === targetUserId);
    if (idx === -1) return { ok: false, error: 'NOT_FOUND' };
    const user = this.data.users[idx];
    if (user.isAdmin) {
      const adminCount = this.data.users.filter((u) => u.isAdmin).length;
      if (adminCount <= 1) return { ok: false, error: 'LAST_ADMIN' };
    }
    this.data.users.splice(idx, 1);
    this.data.sessions = this.data.sessions.filter((s) => s.userId !== targetUserId);
    this.persist();
    return { ok: true };
  }

  // --- Sessions ---
  public createSession(rawToken: string, userId: string): void {
    const now = Date.now();
    this.data.sessions = this.data.sessions.filter((s) => s.expiresAtMs > now);
    this.data.sessions.push({
      tokenHash: hashSessionToken(rawToken),
      userId,
      createdAt: new Date(now).toISOString(),
      expiresAtMs: now + SESSION_TTL_MS,
    });
    this.persist();
  }

  public getUserBySessionToken(rawToken: string | undefined): PublicUser | null {
    if (!rawToken) return null;
    const tokenHash = hashSessionToken(rawToken);
    const now = Date.now();
    const session = this.data.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAtMs > now);
    if (!session) return null;
    const user = this.data.users.find((u) => u.id === session.userId);
    if (!user) return null;
    return toPublicUser(user);
  }

  public deleteSession(rawToken: string | undefined): void {
    if (!rawToken) return;
    const tokenHash = hashSessionToken(rawToken);
    const before = this.data.sessions.length;
    this.data.sessions = this.data.sessions.filter((s) => s.tokenHash !== tokenHash);
    if (this.data.sessions.length !== before) {
      this.persist();
    }
  }

  // --- Categories ---
  public listCategories(): CategoryRecord[] {
    return [...this.data.categories].sort((a, b) => a.order - b.order);
  }

  public createCategory(name: string): CategoryRecord {
    const maxOrder = this.data.categories.reduce((m, c) => Math.max(m, c.order), -1);
    const cat: CategoryRecord = {
      id: generateId('cat'),
      name,
      order: maxOrder + 1,
      createdAt: new Date().toISOString(),
    };
    this.data.categories.push(cat);
    this.persist();
    return cat;
  }

  public updateCategory(id: string, name: string): CategoryRecord | null {
    const cat = this.data.categories.find((c) => c.id === id);
    if (!cat) return null;
    cat.name = name;
    this.persist();
    return cat;
  }

  public deleteCategory(id: string): boolean {
    const before = this.data.categories.length;
    this.data.categories = this.data.categories.filter((c) => c.id !== id);
    if (this.data.categories.length === before) return false;
    this.data.questions = this.data.questions.filter((q) => q.categoryId !== id);
    this.persist();
    return true;
  }

  // --- Questions ---
  public listQuestions(): QuestionRecord[] {
    return [...this.data.questions];
  }

  public getQuestionsByCategory(categoryId: string): QuestionRecord[] {
    return this.data.questions.filter((q) => q.categoryId === categoryId);
  }

  public createQuestion(input: {
    categoryId: string;
    points: PointValue;
    prompt: string;
    answer: string;
    acceptedAnswers: string[];
  }): QuestionRecord | null {
    if (!this.data.categories.some((c) => c.id === input.categoryId)) return null;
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
    this.data.questions.push(q);
    this.persist();
    return q;
  }

  public updateQuestion(
    id: string,
    input: {
      categoryId?: string;
      points?: PointValue;
      prompt?: string;
      answer?: string;
      acceptedAnswers?: string[];
    }
  ): QuestionRecord | null {
    const q = this.data.questions.find((item) => item.id === id);
    if (!q) return null;
    if (input.categoryId !== undefined) {
      if (!this.data.categories.some((c) => c.id === input.categoryId)) return null;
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
    this.persist();
    return q;
  }

  public deleteQuestion(id: string): boolean {
    const before = this.data.questions.length;
    this.data.questions = this.data.questions.filter((q) => q.id !== id);
    if (this.data.questions.length === before) return false;
    this.persist();
    return true;
  }
}

export const db = new JsonDatabase();
