import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { POINT_VALUES, type PointValue, type PublicUser } from './src/types.ts';
import { db, SESSION_TTL_MS } from './server/db.ts';
import { gameManager } from './server/gameManager.ts';
import {
  generateSessionToken,
  parseCookieHeader,
  sanitizeString,
  verifyPassword,
} from './server/utils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_COOKIE = 'qd_session';
const PORT = Number(process.env.PORT ?? 3000);

declare module 'express-serve-static-core' {
  interface Request {
    user?: PublicUser;
    sessionToken?: string;
  }
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const host = (req.headers['x-forwarded-host'] ?? req.headers.host ?? '').toString();
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  if (isHttps || isLocal) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`
    );
  }
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function getSessionFromReq(req: Request): { user: PublicUser | null; token: string | undefined } {
  const cookies = parseCookieHeader(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  const user = db.getUserBySessionToken(token);
  return { user, token };
}

function csrfGuard(req: Request, res: Response, next: NextFunction): void {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    next();
    return;
  }
  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'QuizDuell') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] ?? req.headers.host ?? '').toString();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      const allowedOrigin = (process.env.FRONTEND_ORIGIN ?? '').trim().replace(/\/$/, '');
      if (originHost === host || (allowedOrigin && origin === allowedOrigin)) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'Ungültige Anfragequelle.' });
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const { user, token } = getSessionFromReq(req);
  if (!user) {
    res.status(401).json({ error: 'Bitte melde dich zuerst an.' });
    return;
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.user?.isAdmin) {
      res.status(403).json({ error: 'Admin-Rechte erforderlich.' });
      return;
    }
    next();
  });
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

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  const frontendOrigin = (process.env.FRONTEND_ORIGIN ?? '').trim().replace(/\/$/, '');
  if (frontendOrigin) {
    app.use('/api', (req: Request, res: Response, next: NextFunction) => {
      if (req.headers.origin === frontendOrigin) {
        res.setHeader('Access-Control-Allow-Origin', frontendOrigin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
        if (req.method === 'OPTIONS') {
          res.status(204).end();
          return;
        }
      }
      next();
    });
  }

  app.use('/api', csrfGuard);

  // --- Auth Routes ---
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const hasAdmin = db.hasAdminUser();
    const { user } = getSessionFromReq(req);
    if (!user) {
      res.json({ user: null, activeRoomCode: null, hasAdmin });
      return;
    }
    res.json({
      user,
      activeRoomCode: gameManager.getUserActiveRoomCode(user.id),
      hasAdmin,
    });
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const name = sanitizeString(req.body?.name, 40);
    const username = sanitizeString(req.body?.username, 28);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Bitte gib deinen Namen ein (mindestens 2 Zeichen).' });
      return;
    }
    if (!/^[a-zA-Z0-9._-]{3,28}$/.test(username)) {
      res.status(400).json({
        error: 'Benutzername: 3–28 Zeichen (Buchstaben, Zahlen, Punkt, Unterstrich oder Bindestrich).',
      });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Passwort muss zwischen 6 und 128 Zeichen lang sein.' });
      return;
    }

    try {
      const user = await db.createUser(name, username, password);
      const token = generateSessionToken();
      db.createSession(token, user.id);
      setSessionCookie(req, res, token);
      res.status(201).json({ user, activeRoomCode: null });
    } catch (err) {
      if (err instanceof Error && err.message === 'USERNAME_EXISTS') {
        res.status(409).json({ error: 'Dieser Benutzername ist bereits vergeben.' });
        return;
      }
      res.status(500).json({ error: 'Registrierung fehlgeschlagen.' });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const username = sanitizeString(req.body?.username, 28);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Bitte Benutzername und Passwort eingeben.' });
      return;
    }

    const stored = db.getUserByUsername(username);
    if (!stored) {
      res.status(401).json({ error: 'Benutzername oder Passwort falsch.' });
      return;
    }

    const valid = await verifyPassword(password, stored.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Benutzername oder Passwort falsch.' });
      return;
    }

    const token = generateSessionToken();
    db.createSession(token, stored.id);
    setSessionCookie(req, res, token);
    const user = db.toPublic(stored);
    res.json({
      user,
      activeRoomCode: gameManager.getUserActiveRoomCode(user.id),
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const { token } = getSessionFromReq(req);
    db.deleteSession(token);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // --- Account Profile ---
  app.patch('/api/account/profile', requireAuth, async (req: Request, res: Response) => {
    const currentUser = req.user!;
    const nameRaw = req.body?.name;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    const updates: { name?: string; newPassword?: string } = {};
    if (nameRaw !== undefined) {
      const cleanName = sanitizeString(nameRaw, 40);
      if (cleanName.length < 2) {
        res.status(400).json({ error: 'Name muss mindestens 2 Zeichen lang sein.' });
        return;
      }
      updates.name = cleanName;
    }
    if (newPassword) {
      if (newPassword.length < 6 || newPassword.length > 128) {
        res.status(400).json({ error: 'Neues Passwort muss 6–128 Zeichen lang sein.' });
        return;
      }
      const stored = db.getUserById(currentUser.id);
      if (!stored) {
        res.status(404).json({ error: 'Account nicht gefunden.' });
        return;
      }
      const ok = await verifyPassword(currentPassword, stored.passwordHash);
      if (!ok) {
        res.status(401).json({ error: 'Aktuelles Passwort stimmt nicht.' });
        return;
      }
      updates.newPassword = newPassword;
    }

    const updated = await db.updateUserProfile(currentUser.id, updates);
    if (!updated) {
      res.status(404).json({ error: 'Account nicht gefunden.' });
      return;
    }
    res.json({ user: updated });
  });

  // --- Public Quiz Categories (for Lobby selection) ---
  app.get('/api/categories', requireAuth, (_req: Request, res: Response) => {
    const categories = db.listCategories().map((c) => {
      const qs = db.getQuestionsByCategory(c.id);
      return {
        ...c,
        questionCount: qs.length,
      };
    });
    res.json({ categories });
  });

  // --- Rooms ---
  app.post('/api/rooms', requireAuth, (req: Request, res: Response) => {
    const code = gameManager.createRoomForUser(req.user!);
    res.status(201).json({ code });
  });

  app.get('/api/rooms/:code', requireAuth, (req: Request, res: Response) => {
    const code = sanitizeString(req.params.code, 10);
    if (!/^\d{6}$/.test(code) || !gameManager.roomExists(code)) {
      res.status(404).json({ error: 'Raum wurde nicht gefunden.' });
      return;
    }
    res.json({ exists: true, code });
  });

  // --- Admin Routes ---
  app.get('/api/admin/overview', requireAdmin, (_req: Request, res: Response) => {
    res.json({
      users: db.listPublicUsers(),
      categories: db.listCategories(),
      questions: db.listQuestions(),
    });
  });

  app.patch('/api/admin/users/:id', requireAdmin, async (req: Request, res: Response) => {
    const id = sanitizeString(req.params.id, 64);
    const updates: { name?: string; isAdmin?: boolean; newPassword?: string } = {};
    if (req.body?.name !== undefined) {
      const cleanName = sanitizeString(req.body.name, 40);
      if (cleanName.length < 2) {
        res.status(400).json({ error: 'Name zu kurz.' });
        return;
      }
      updates.name = cleanName;
    }
    if (typeof req.body?.isAdmin === 'boolean') {
      updates.isAdmin = req.body.isAdmin;
    }
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
      if (req.body.newPassword.length < 6 || req.body.newPassword.length > 128) {
        res.status(400).json({ error: 'Passwort muss 6–128 Zeichen lang sein.' });
        return;
      }
      updates.newPassword = req.body.newPassword;
    }

    const result = await db.adminUpdateUser(id, updates);
    if (result.error === 'NOT_FOUND') {
      res.status(404).json({ error: 'Account nicht gefunden.' });
      return;
    }
    if (result.error === 'LAST_ADMIN') {
      res.status(400).json({ error: 'Der letzte Admin kann nicht herabgestuft werden.' });
      return;
    }
    res.json({ user: result.user });
  });

  app.delete('/api/admin/users/:id', requireAdmin, (req: Request, res: Response) => {
    const id = sanitizeString(req.params.id, 64);
    if (id === req.user!.id) {
      res.status(400).json({ error: 'Du kannst deinen eigenen Account hier nicht löschen.' });
      return;
    }
    const result = db.deleteUser(id);
    if (!result.ok) {
      res.status(result.error === 'LAST_ADMIN' ? 400 : 404).json({
        error:
          result.error === 'LAST_ADMIN'
            ? 'Der letzte Admin kann nicht gelöscht werden.'
            : 'Account nicht gefunden.',
      });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/categories', requireAdmin, (req: Request, res: Response) => {
    const name = sanitizeString(req.body?.name, 40);
    if (name.length < 2) {
      res.status(400).json({ error: 'Kategoriename muss mindestens 2 Zeichen lang sein.' });
      return;
    }
    const category = db.createCategory(name);
    res.status(201).json({ category });
  });

  app.patch('/api/admin/categories/:id', requireAdmin, (req: Request, res: Response) => {
    const id = sanitizeString(req.params.id, 64);
    const name = sanitizeString(req.body?.name, 40);
    if (name.length < 2) {
      res.status(400).json({ error: 'Kategoriename muss mindestens 2 Zeichen lang sein.' });
      return;
    }
    const category = db.updateCategory(id, name);
    if (!category) {
      res.status(404).json({ error: 'Kategorie nicht gefunden.' });
      return;
    }
    res.json({ category });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req: Request, res: Response) => {
    const id = sanitizeString(req.params.id, 64);
    const ok = db.deleteCategory(id);
    if (!ok) {
      res.status(404).json({ error: 'Kategorie nicht gefunden.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/questions', requireAdmin, (req: Request, res: Response) => {
    const categoryId = sanitizeString(req.body?.categoryId, 64);
    const points = parsePointValue(req.body?.points);
    const prompt = sanitizeString(req.body?.prompt, 320);
    const answer = sanitizeString(req.body?.answer, 120);
    const acceptedAnswers = parseAcceptedAnswers(req.body?.acceptedAnswers);

    if (!categoryId || !points || prompt.length < 4 || !answer) {
      res.status(400).json({
        error: 'Bitte Kategorie, Punkte (100/200/300/500), Frage und richtige Antwort ausfüllen.',
      });
      return;
    }

    const question = db.createQuestion({
      categoryId,
      points,
      prompt,
      answer,
      acceptedAnswers,
    });
    if (!question) {
      res.status(404).json({ error: 'Kategorie wurde nicht gefunden.' });
      return;
    }
    res.status(201).json({ question });
  });

  app.patch('/api/admin/questions/:id', requireAdmin, (req: Request, res: Response) => {
    const id = sanitizeString(req.params.id, 64);
    const updates: {
      categoryId?: string;
      points?: PointValue;
      prompt?: string;
      answer?: string;
      acceptedAnswers?: string[];
    } = {};
    if (req.body?.categoryId !== undefined) {
      updates.categoryId = sanitizeString(req.body.categoryId, 64);
    }
    if (req.body?.points !== undefined) {
      const p = parsePointValue(req.body.points);
      if (!p) {
        res.status(400).json({ error: 'Ungültige Punktzahl.' });
        return;
      }
      updates.points = p;
    }
    if (req.body?.prompt !== undefined) {
      const pr = sanitizeString(req.body.prompt, 320);
      if (pr.length < 4) {
        res.status(400).json({ error: 'Frage zu kurz.' });
        return;
      }
      updates.prompt = pr;
    }
    if (req.body?.answer !== undefined) {
      const ans = sanitizeString(req.body.answer, 120);
      if (!ans) {
        res.status(400).json({ error: 'Antwort darf nicht leer sein.' });
        return;
      }
      updates.answer = ans;
    }
    if (req.body?.acceptedAnswers !== undefined) {
      updates.acceptedAnswers = parseAcceptedAnswers(req.body.acceptedAnswers);
    }

    const question = db.updateQuestion(id, updates);
    if (!question) {
      res.status(404).json({ error: 'Frage nicht gefunden.' });
      return;
    }
    res.json({ question });
  });

  app.delete('/api/admin/questions/:id', requireAdmin, (req: Request, res: Response) => {
    const id = sanitizeString(req.params.id, 64);
    const ok = db.deleteQuestion(id);
    if (!ok) {
      res.status(404).json({ error: 'Frage nicht gefunden.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- HTTP & WebSocket Server ---
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    const token = cookies[SESSION_COOKIE];
    const user = db.getUserBySessionToken(token);
    if (!user) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    gameManager.registerSocket(ws, user);
    ws.send(JSON.stringify({ type: 'ws:ready', userId: user.id }));

    ws.on('message', (data) => {
      gameManager.handleMessage(ws, data.toString());
    });

    ws.on('close', () => {
      gameManager.unregisterSocket(ws);
    });
  });

  // --- Vite dev middleware OR static dist ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Quizduell server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
