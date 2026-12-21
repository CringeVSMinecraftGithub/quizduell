import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  AVATAR_ICON_IDS,
  POINT_VALUES,
  type AvatarIconId,
  type PointValue,
  type PublicUser,
} from '../src/types';
import { db, SESSION_TTL_SECONDS } from '../lib/db';
import { gameManager } from '../lib/gameManager';
import { RedisNotConfiguredError } from '../lib/redis';
import {
  generateSessionToken,
  parseCookieHeader,
  sanitizeString,
  verifyPassword,
} from '../lib/utils';

const SESSION_COOKIE = 'qd_session';

interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function setSessionCookie(req: IncomingMessage, res: ServerResponse, token: string): void {
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '');
  const proto = String(req.headers['x-forwarded-proto'] ?? '');
  const isHttps = proto === 'https' || Boolean(process.env.VERCEL);
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  if (isHttps || isLocal) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax`
    );
  }
}

function clearSessionCookie(res: ServerResponse): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

async function readJsonBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 512 * 1024) break;
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function checkCsrf(req: IncomingMessage): boolean {
  const method = (req.method ?? 'GET').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return true;
  if (req.headers['x-requested-with'] === 'QuizDuell') return true;
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '');
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

async function getSession(req: IncomingMessage): Promise<{ user: PublicUser | null; token?: string }> {
  const cookies = parseCookieHeader(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  const user = await db.getUserBySessionToken(token);
  return { user, token };
}

function parsePointValue(val: unknown): PointValue | null {
  const n = Number(val);
  if (POINT_VALUES.includes(n as PointValue)) return n as PointValue;
  return null;
}

function parseAcceptedAnswers(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((item): item is string => typeof item === 'string')
      .map((s) => sanitizeString(s, 120))
      .filter(Boolean)
      .slice(0, 20);
  }
  if (typeof raw === 'string') {
    return raw
      .split(/[,;\n]+/)
      .map((s) => sanitizeString(s, 120))
      .filter(Boolean)
      .slice(0, 20);
  }
  return [];
}

function normalizePathname(rawUrl: string | undefined): string {
  const parsed = new URL(rawUrl ?? '/', 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__path');
  let p = rewrittenPath !== null ? `/api/${rewrittenPath.replace(/^\/+/, '')}` : parsed.pathname;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
}

export default async function handler(req: ApiRequest, res: ServerResponse): Promise<void> {
  try {
    const method = (req.method ?? 'GET').toUpperCase();
    const pathname = normalizePathname(req.url);

    if (!checkCsrf(req)) {
      sendJson(res, 403, { error: 'Ungültige Anfragequelle.' });
      return;
    }

    // --- Auth ---
    if (pathname === '/api/auth/me' && method === 'GET') {
      const hasAdmin = await db.hasAdminUser();
      const { user } = await getSession(req);
      if (!user) {
        sendJson(res, 200, { user: null, activeRoomCode: null, hasAdmin });
        return;
      }
      const activeRoomCode = await gameManager.getUserActiveRoomCode(user.id);
      sendJson(res, 200, { user, activeRoomCode, hasAdmin });
      return;
    }

    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = await readJsonBody(req);
      const name = sanitizeString(body.name, 40);
      const username = sanitizeString(body.username, 28);
      const password = typeof body.password === 'string' ? body.password : '';

      if (name.length < 2) {
        sendJson(res, 400, { error: 'Bitte gib deinen Namen ein (mindestens 2 Zeichen).' });
        return;
      }
      if (!/^[a-zA-Z0-9._-]{3,28}$/.test(username)) {
        sendJson(res, 400, {
          error: 'Benutzername: 3–28 Zeichen (Buchstaben, Zahlen, Punkt, Unterstrich oder Bindestrich).',
        });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        sendJson(res, 400, { error: 'Passwort muss zwischen 6 und 128 Zeichen lang sein.' });
        return;
      }

      try {
        const user = await db.createUser(name, username, password);
        const token = generateSessionToken();
        await db.createSession(token, user.id);
        setSessionCookie(req, res, token);
        sendJson(res, 201, { user, activeRoomCode: null });
      } catch (err) {
        if (err instanceof Error && err.message === 'USERNAME_EXISTS') {
          sendJson(res, 409, { error: 'Dieser Benutzername ist bereits vergeben.' });
          return;
        }
        throw err;
      }
      return;
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readJsonBody(req);
      const username = sanitizeString(body.username, 28);
      const password = typeof body.password === 'string' ? body.password : '';

      if (!username || !password) {
        sendJson(res, 400, { error: 'Bitte Benutzername und Passwort eingeben.' });
        return;
      }

      const stored = await db.getUserByUsername(username);
      if (!stored || !(await verifyPassword(password, stored.passwordHash))) {
        sendJson(res, 401, { error: 'Benutzername oder Passwort falsch.' });
        return;
      }

      const token = generateSessionToken();
      await db.createSession(token, stored.id);
      setSessionCookie(req, res, token);
      const user = db.toPublic(stored);
      const activeRoomCode = await gameManager.getUserActiveRoomCode(user.id);
      sendJson(res, 200, { user, activeRoomCode });
      return;
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const { token } = await getSession(req);
      await db.deleteSession(token);
      clearSessionCookie(res);
      sendJson(res, 200, { ok: true });
      return;
    }

    // All routes below require authenticated user
    const { user } = await getSession(req);
    if (!user) {
      sendJson(res, 401, { error: 'Bitte melde dich zuerst an.' });
      return;
    }

    // --- Account Profile ---
    if (pathname === '/api/account/profile' && method === 'PATCH') {
      const body = await readJsonBody(req);
      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      const updates: { name?: string; newPassword?: string; avatarIcon?: AvatarIconId } = {};

      if (body.name !== undefined) {
        const cleanName = sanitizeString(body.name, 40);
        if (cleanName.length < 2) {
          sendJson(res, 400, { error: 'Name muss mindestens 2 Zeichen lang sein.' });
          return;
        }
        updates.name = cleanName;
      }
      if (body.avatarIcon !== undefined) {
        if (
          typeof body.avatarIcon !== 'string' ||
          !AVATAR_ICON_IDS.includes(body.avatarIcon as AvatarIconId)
        ) {
          sendJson(res, 400, { error: 'Ungültiges Profil-Icon ausgewählt.' });
          return;
        }
        updates.avatarIcon = body.avatarIcon as AvatarIconId;
      }
      if (newPassword) {
        if (newPassword.length < 6 || newPassword.length > 128) {
          sendJson(res, 400, { error: 'Neues Passwort muss 6–128 Zeichen lang sein.' });
          return;
        }
        const stored = await db.getUserById(user.id);
        if (!stored) {
          sendJson(res, 404, { error: 'Account nicht gefunden.' });
          return;
        }
        if (!(await verifyPassword(currentPassword, stored.passwordHash))) {
          sendJson(res, 401, { error: 'Aktuelles Passwort stimmt nicht.' });
          return;
        }
        updates.newPassword = newPassword;
      }

      const updated = await db.updateUserProfile(user.id, updates);
      if (!updated) {
        sendJson(res, 404, { error: 'Account nicht gefunden.' });
        return;
      }
      await gameManager.syncMemberProfile(updated);
      sendJson(res, 200, { user: updated });
      return;
    }

    // --- Categories ---
    if (pathname === '/api/categories' && method === 'GET') {
      const [cats, questions] = await Promise.all([db.listCategories(), db.listQuestions()]);
      const categories = cats.map((c) => ({
        ...c,
        questionCount: questions.filter((q) => q.categoryId === c.id).length,
      }));
      sendJson(res, 200, { categories });
      return;
    }

    // --- Rooms ---
    if (pathname === '/api/rooms' && method === 'POST') {
      const code = await gameManager.createRoomForUser(user);
      sendJson(res, 201, { code });
      return;
    }

    const roomStateMatch = pathname.match(/^\/api\/rooms\/(\d{6})\/state$/);
    if (roomStateMatch && method === 'GET') {
      const result = await gameManager.getRoomSnapshot(roomStateMatch[1], user);
      if (result.error) {
        sendJson(res, result.status ?? 404, { error: result.error });
        return;
      }
      sendJson(res, 200, { room: result.room });
      return;
    }

    const roomJoinMatch = pathname.match(/^\/api\/rooms\/(\d{6})\/join$/);
    if (roomJoinMatch && method === 'POST') {
      const result = await gameManager.joinRoom(roomJoinMatch[1], user);
      if (result.error) {
        sendJson(res, result.status ?? 400, { error: result.error });
        return;
      }
      sendJson(res, 200, { room: result.room });
      return;
    }

    const roomActionMatch = pathname.match(/^\/api\/rooms\/(\d{6})\/action$/);
    if (roomActionMatch && method === 'POST') {
      const body = await readJsonBody(req);
      const result = await gameManager.performAction(roomActionMatch[1], user, body);
      if (result.error) {
        sendJson(res, result.status ?? 400, { error: result.error });
        return;
      }
      if (result.left) {
        sendJson(res, 200, { left: true });
        return;
      }
      sendJson(res, 200, { room: result.room });
      return;
    }

    const roomExistsMatch = pathname.match(/^\/api\/rooms\/([^/]+)$/);
    if (roomExistsMatch && method === 'GET') {
      const code = sanitizeString(roomExistsMatch[1], 10);
      if (!/^\d{6}$/.test(code) || !(await gameManager.roomExists(code))) {
        sendJson(res, 404, { error: 'Raum wurde nicht gefunden.' });
        return;
      }
      sendJson(res, 200, { exists: true, code });
      return;
    }

    // --- Admin Routes ---
    if (pathname.startsWith('/api/admin')) {
      if (!user.isAdmin) {
        sendJson(res, 403, { error: 'Admin-Rechte erforderlich.' });
        return;
      }

      if (pathname === '/api/admin/overview' && method === 'GET') {
        const [users, categories, questions] = await Promise.all([
          db.listPublicUsers(),
          db.listCategories(),
          db.listQuestions(),
        ]);
        sendJson(res, 200, { users, categories, questions });
        return;
      }

      const adminUserMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
      if (adminUserMatch) {
        const id = sanitizeString(adminUserMatch[1], 64);
        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          const updates: { name?: string; isAdmin?: boolean; newPassword?: string } = {};
          if (body.name !== undefined) {
            const cleanName = sanitizeString(body.name, 40);
            if (cleanName.length < 2) {
              sendJson(res, 400, { error: 'Name zu kurz.' });
              return;
            }
            updates.name = cleanName;
          }
          if (typeof body.isAdmin === 'boolean') updates.isAdmin = body.isAdmin;
          if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
            if (body.newPassword.length < 6 || body.newPassword.length > 128) {
              sendJson(res, 400, { error: 'Passwort muss 6–128 Zeichen lang sein.' });
              return;
            }
            updates.newPassword = body.newPassword;
          }
          const result = await db.adminUpdateUser(id, updates);
          if (result.error === 'NOT_FOUND') {
            sendJson(res, 404, { error: 'Account nicht gefunden.' });
            return;
          }
          if (result.error === 'LAST_ADMIN') {
            sendJson(res, 400, { error: 'Der letzte Admin kann nicht herabgestuft werden.' });
            return;
          }
          sendJson(res, 200, { user: result.user });
          return;
        }
        if (method === 'DELETE') {
          if (id === user.id) {
            sendJson(res, 400, { error: 'Du kannst deinen eigenen Account hier nicht löschen.' });
            return;
          }
          const result = await db.deleteUser(id);
          if (!result.ok) {
            sendJson(res, result.error === 'LAST_ADMIN' ? 400 : 404, {
              error:
                result.error === 'LAST_ADMIN'
                  ? 'Der letzte Admin kann nicht gelöscht werden.'
                  : 'Account nicht gefunden.',
            });
            return;
          }
          sendJson(res, 200, { ok: true });
          return;
        }
      }

      if (pathname === '/api/admin/categories' && method === 'POST') {
        const body = await readJsonBody(req);
        const name = sanitizeString(body.name, 40);
        if (name.length < 2) {
          sendJson(res, 400, { error: 'Kategoriename muss mindestens 2 Zeichen lang sein.' });
          return;
        }
        const category = await db.createCategory(name);
        sendJson(res, 201, { category });
        return;
      }

      const adminCatMatch = pathname.match(/^\/api\/admin\/categories\/([^/]+)$/);
      if (adminCatMatch) {
        const id = sanitizeString(adminCatMatch[1], 64);
        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          const name = sanitizeString(body.name, 40);
          if (name.length < 2) {
            sendJson(res, 400, { error: 'Kategoriename muss mindestens 2 Zeichen lang sein.' });
            return;
          }
          const category = await db.updateCategory(id, name);
          if (!category) {
            sendJson(res, 404, { error: 'Kategorie nicht gefunden.' });
            return;
          }
          sendJson(res, 200, { category });
          return;
        }
        if (method === 'DELETE') {
          const ok = await db.deleteCategory(id);
          if (!ok) {
            sendJson(res, 404, { error: 'Kategorie nicht gefunden.' });
            return;
          }
          sendJson(res, 200, { ok: true });
          return;
        }
      }

      if (pathname === '/api/admin/questions' && method === 'POST') {
        const body = await readJsonBody(req);
        const categoryId = sanitizeString(body.categoryId, 64);
        const points = parsePointValue(body.points);
        const prompt = sanitizeString(body.prompt, 320);
        const answer = sanitizeString(body.answer, 120);
        const acceptedAnswers = parseAcceptedAnswers(body.acceptedAnswers);

        if (!categoryId || !points || prompt.length < 4 || !answer) {
          sendJson(res, 400, {
            error: 'Bitte Kategorie, Punkte (100/200/300/500), Frage und richtige Antwort ausfüllen.',
          });
          return;
        }
        const question = await db.createQuestion({
          categoryId,
          points,
          prompt,
          answer,
          acceptedAnswers,
        });
        if (!question) {
          sendJson(res, 404, { error: 'Kategorie wurde nicht gefunden.' });
          return;
        }
        sendJson(res, 201, { question });
        return;
      }

      const adminQMatch = pathname.match(/^\/api\/admin\/questions\/([^/]+)$/);
      if (adminQMatch) {
        const id = sanitizeString(adminQMatch[1], 64);
        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          const updates: {
            categoryId?: string;
            points?: PointValue;
            prompt?: string;
            answer?: string;
            acceptedAnswers?: string[];
          } = {};
          if (body.categoryId !== undefined) updates.categoryId = sanitizeString(body.categoryId, 64);
          if (body.points !== undefined) {
            const p = parsePointValue(body.points);
            if (!p) {
              sendJson(res, 400, { error: 'Ungültige Punktzahl.' });
              return;
            }
            updates.points = p;
          }
          if (body.prompt !== undefined) {
            const pr = sanitizeString(body.prompt, 320);
            if (pr.length < 4) {
              sendJson(res, 400, { error: 'Frage zu kurz.' });
              return;
            }
            updates.prompt = pr;
          }
          if (body.answer !== undefined) {
            const ans = sanitizeString(body.answer, 120);
            if (!ans) {
              sendJson(res, 400, { error: 'Antwort darf nicht leer sein.' });
              return;
            }
            updates.answer = ans;
          }
          if (body.acceptedAnswers !== undefined) {
            updates.acceptedAnswers = parseAcceptedAnswers(body.acceptedAnswers);
          }
          const question = await db.updateQuestion(id, updates);
          if (!question) {
            sendJson(res, 404, { error: 'Frage nicht gefunden.' });
            return;
          }
          sendJson(res, 200, { question });
          return;
        }
        if (method === 'DELETE') {
          const ok = await db.deleteQuestion(id);
          if (!ok) {
            sendJson(res, 404, { error: 'Frage nicht gefunden.' });
            return;
          }
          sendJson(res, 200, { ok: true });
          return;
        }
      }
    }

    sendJson(res, 404, { error: 'API-Route nicht gefunden.' });
  } catch (err) {
    if (err instanceof RedisNotConfiguredError) {
      sendJson(res, 500, { error: err.message });
      return;
    }
    const msg = err instanceof Error ? err.message : '';
    console.error('API Error:', err);
    if (/WRONGPASS|UNAUTHORIZED|NOAUTH|Upstash|fetch failed/i.test(msg)) {
      sendJson(res, 500, {
        error: 'Verbindung zu Upstash Redis fehlgeschlagen. Bitte prüfe URL und Token in Vercel.',
      });
      return;
    }
    sendJson(res, 500, { error: 'Interner Serverfehler.' });
  }
}
