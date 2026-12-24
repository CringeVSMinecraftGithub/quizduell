import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  POINT_VALUES,
  REPORT_REASONS,
  type PointValue,
  type PublicUser,
  type ReportDecision,
  type ReportReason,
  type UserRole,
} from '../src/types';
import {
  canAssignRoles,
  canDeleteSanctions,
  canManageAccounts,
  canManageContent,
  canManageRooms,
  canModerateTarget,
  canViewModeration,
  FOUNDER_USERNAME_LOWER,
  getAssignableRoles,
  isValidUserRole,
} from '../src/lib/roles';
import { db, getActiveBanInfo, SESSION_TTL_SECONDS, type StoredAvatar } from '../lib/db';
import { getStore } from '../lib/redis';
import { gameManager } from '../lib/gameManager';
import { RedisNotConfiguredError } from '../lib/redis';
import {
  generateSessionToken,
  parseCookieHeader,
  sanitizeString,
  verifyPassword,
} from '../lib/utils';

const SESSION_COOKIE = 'qd_session';
const MAX_AVATAR_BYTES = 1_572_864; // 1.5 MB decoded image/GIF limit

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

async function readJsonBody(req: ApiRequest, maxBytes = 512 * 1024): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    if (req.body.length > maxBytes) return {};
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
    if (total > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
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

function formatBanMessage(ban: { permanent: boolean; until: string | null; reason: string | null }): string {
  const reasonPart = ban.reason ? ` Grund: ${ban.reason}` : '';
  if (ban.permanent) {
    return `Dein Account wurde permanent gesperrt.${reasonPart}`;
  }
  if (ban.until) {
    const formatted = new Date(ban.until).toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    return `Dein Account ist bis ${formatted} gesperrt.${reasonPart}`;
  }
  return `Dein Account ist gesperrt.${reasonPart}`;
}

async function getSession(req: IncomingMessage): Promise<{
  user: PublicUser | null;
  token?: string;
  bannedInfo?: { permanent: boolean; until: string | null; reason: string | null };
}> {
  const cookies = parseCookieHeader(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  const state = await db.getSessionState(token);
  return { user: state.user, token, bannedInfo: state.bannedInfo };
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

function sanitizeFlagCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  return /^[a-z]{2}$/.test(cleaned) ? cleaned : null;
}

function parseOptions(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned = Array.from(
    new Set(
      raw
        .filter((item): item is string => typeof item === 'string')
        .map((s) => sanitizeString(s, 100))
        .filter(Boolean)
    )
  ).slice(0, 4);
  return cleaned.length >= 2 ? cleaned : undefined;
}

function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/assets/') && !trimmed.includes('..') && trimmed.length <= 400) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (trimmed.length > 500) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Strictly validates uploaded avatar image/GIF using binary magic bytes.
 * Explicitly blocks SVG, HTML, and any non-raster image formats.
 */
function validateAvatarDataUrl(
  dataUrl: unknown
): { ok: true; mime: StoredAvatar['mime']; base64: string } | { ok: false; error: string } {
  if (typeof dataUrl !== 'string') {
    return { ok: false, error: 'Bitte wähle eine gültige Bild- oder GIF-Datei aus.' };
  }
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return { ok: false, error: 'Nur PNG, JPG, WebP oder GIF werden unterstützt (kein SVG).' };
  }
  const declaredMime = match[1] as StoredAvatar['mime'];
  const base64 = match[2];
  const buf = Buffer.from(base64, 'base64');

  if (buf.length < 12) {
    return { ok: false, error: 'Die ausgewählte Datei ist beschädigt.' };
  }
  if (buf.length > MAX_AVATAR_BYTES) {
    return { ok: false, error: 'Das Bild oder GIF darf maximal 1,5 MB groß sein.' };
  }

  let detectedMime: StoredAvatar['mime'] | null = null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    detectedMime = 'image/png';
  }
  // JPEG: FF D8 FF
  else if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    detectedMime = 'image/jpeg';
  }
  // GIF: GIF87a or GIF89a
  else if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    detectedMime = 'image/gif';
  }
  // WebP: RIFF....WEBP
  else if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    detectedMime = 'image/webp';
  }

  if (!detectedMime || detectedMime !== declaredMime) {
    return { ok: false, error: 'Der Dateiinhalt entspricht keinem gültigen PNG-, JPG-, WebP- oder GIF-Bild.' };
  }

  return { ok: true, mime: detectedMime, base64: buf.toString('base64') };
}

function getClientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd;
  if (raw) {
    const first = raw.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return (req.socket?.remoteAddress ?? 'unknown').slice(0, 64);
}

async function checkRateLimit(
  bucket: string,
  identifier: string,
  limit: number,
  windowSec: number
): Promise<boolean> {
  const safeId = identifier.toLowerCase().replace(/[^a-z0-9._:@-]/g, '_').slice(0, 80);
  const key = `qd:rl:${bucket}:${safeId}`;
  const store = getStore();
  const count = await store.incr(key);
  if (count === 1) {
    await store.expire(key, windowSec);
  }
  return count <= limit;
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

    // Public safe avatar binary route (serves only validated PNG/JPG/WebP/GIF with nosniff)
    const avatarGetMatch = pathname.match(/^\/api\/avatars\/([^/]+)$/);
    if (avatarGetMatch && method === 'GET') {
      const userId = decodeURIComponent(avatarGetMatch[1]);
      if (!/^usr_[a-zA-Z0-9_-]{4,64}$/.test(userId)) {
        res.statusCode = 404;
        res.end();
        return;
      }
      const avatar = await db.getUserAvatar(userId);
      if (!avatar) {
        res.statusCode = 404;
        res.end();
        return;
      }
      const buf = Buffer.from(avatar.base64, 'base64');
      res.statusCode = 200;
      res.setHeader('Content-Type', avatar.mime);
      res.setHeader('Content-Length', String(buf.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.end(buf);
      return;
    }

    if (!checkCsrf(req)) {
      sendJson(res, 403, { error: 'Ungültige Anfragequelle.' });
      return;
    }

    // --- Auth ---
    if (pathname === '/api/auth/me' && method === 'GET') {
      const hasAdmin = await db.hasAdminUser();
      const { user, bannedInfo } = await getSession(req);
      if (bannedInfo) {
        clearSessionCookie(res);
        sendJson(res, 200, {
          user: null,
          activeRoomCode: null,
          hasAdmin,
          openReportCount: 0,
          banNotice: formatBanMessage(bannedInfo),
        });
        return;
      }
      if (!user) {
        sendJson(res, 200, { user: null, activeRoomCode: null, hasAdmin, openReportCount: 0 });
        return;
      }
      const [activeRoomCode, openReportCount] = await Promise.all([
        gameManager.getUserActiveRoomCode(user.id),
        canViewModeration(user.role) ? db.countOpenReports() : Promise.resolve(0),
      ]);
      sendJson(res, 200, { user, activeRoomCode, hasAdmin, openReportCount });
      return;
    }

    if (pathname === '/api/auth/register' && method === 'POST') {
      const ip = getClientIp(req);
      if (!(await checkRateLimit('register', ip, 8, 15 * 60))) {
        sendJson(res, 429, {
          error: 'Zu viele Registrierungsversuche. Bitte warte einige Minuten und versuche es erneut.',
        });
        return;
      }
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
        const openReportCount = canViewModeration(user.role) ? await db.countOpenReports() : 0;
        sendJson(res, 201, { user, activeRoomCode: null, openReportCount });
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

      const ip = getClientIp(req);
      const [ipOk, userOk] = await Promise.all([
        checkRateLimit('login_ip', ip, 25, 5 * 60),
        checkRateLimit('login_user', `${ip}:${username}`, 12, 5 * 60),
      ]);
      if (!ipOk || !userOk) {
        sendJson(res, 429, {
          error: 'Zu viele Anmeldeversuche. Bitte warte kurz und versuche es erneut.',
        });
        return;
      }

      const stored = await db.getUserByUsername(username);
      if (!stored || !(await verifyPassword(password, stored.passwordHash))) {
        sendJson(res, 401, { error: 'Benutzername oder Passwort falsch.' });
        return;
      }

      const ban = getActiveBanInfo(stored);
      if (ban.banned) {
        sendJson(res, 403, { error: formatBanMessage(ban) });
        return;
      }

      const token = generateSessionToken();
      await db.createSession(token, stored.id);
      setSessionCookie(req, res, token);
      const user = db.toPublic(stored);
      const [activeRoomCode, openReportCount] = await Promise.all([
        gameManager.getUserActiveRoomCode(user.id),
        canViewModeration(user.role) ? db.countOpenReports() : Promise.resolve(0),
      ]);
      sendJson(res, 200, { user, activeRoomCode, openReportCount });
      return;
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      const { token } = await getSession(req);
      await db.deleteSession(token);
      clearSessionCookie(res);
      sendJson(res, 200, { ok: true });
      return;
    }

    // All routes below require authenticated non-banned user
    const { user, bannedInfo } = await getSession(req);
    if (bannedInfo) {
      clearSessionCookie(res);
      sendJson(res, 403, { error: formatBanMessage(bannedInfo), banned: true });
      return;
    }
    if (!user) {
      sendJson(res, 401, { error: 'Bitte melde dich zuerst an.' });
      return;
    }

    // --- Account Profile & Avatar Upload ---
    if (pathname === '/api/account/profile' && method === 'PATCH') {
      const body = await readJsonBody(req);
      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      const updates: { name?: string; newPassword?: string } = {};

      if (body.name !== undefined) {
        const cleanName = sanitizeString(body.name, 40);
        if (cleanName.length < 2) {
          sendJson(res, 400, { error: 'Name muss mindestens 2 Zeichen lang sein.' });
          return;
        }
        updates.name = cleanName;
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

    if (pathname === '/api/account/avatar' && method === 'POST') {
      if (!(await checkRateLimit('avatar', user.id, 12, 10 * 60))) {
        sendJson(res, 429, {
          error: 'Zu viele Bild-Uploads in kurzer Zeit. Bitte warte einige Minuten.',
        });
        return;
      }
      let body: Record<string, unknown>;
      try {
        body = await readJsonBody(req, 2_500_000);
      } catch {
        sendJson(res, 413, { error: 'Das Bild oder GIF ist zu groß (maximal 1,5 MB).' });
        return;
      }
      const validated = validateAvatarDataUrl(body.dataUrl);
      if (!validated.ok) {
        sendJson(res, 400, { error: validated.error });
        return;
      }
      const updated = await db.setUserAvatar(user.id, validated.mime, validated.base64);
      if (!updated) {
        sendJson(res, 404, { error: 'Account nicht gefunden.' });
        return;
      }
      await gameManager.syncMemberProfile(updated);
      sendJson(res, 200, { user: updated });
      return;
    }

    if (pathname === '/api/account/avatar' && method === 'DELETE') {
      const updated = await db.removeUserAvatar(user.id);
      if (!updated) {
        sendJson(res, 404, { error: 'Account nicht gefunden.' });
        return;
      }
      await gameManager.syncMemberProfile(updated);
      sendJson(res, 200, { user: updated });
      return;
    }

    if (pathname === '/api/account/warnings/ack' && method === 'POST') {
      const updated = await db.acknowledgeWarnings(user.id);
      if (!updated) {
        sendJson(res, 404, { error: 'Account nicht gefunden.' });
        return;
      }
      sendJson(res, 200, { user: updated });
      return;
    }

    // --- Player Reports (authenticated players) ---
    if (pathname === '/api/reports' && method === 'POST') {
      if (!(await checkRateLimit('reports', user.id, 10, 10 * 60))) {
        sendJson(res, 429, {
          error: 'Zu viele Meldungen in kurzer Zeit. Bitte warte einige Minuten.',
        });
        return;
      }
      const body = await readJsonBody(req);
      const reportedUserId = sanitizeString(body.reportedUserId, 64);
      const reason = typeof body.reason === 'string' ? body.reason : '';
      const details = sanitizeString(body.details, 400);
      const roomCode =
        typeof body.roomCode === 'string' && /^\d{6}$/.test(body.roomCode) ? body.roomCode : null;

      if (!reportedUserId || reportedUserId === user.id) {
        sendJson(res, 400, { error: 'Du kannst dich nicht selbst melden.' });
        return;
      }
      if (!REPORT_REASONS.includes(reason as ReportReason)) {
        sendJson(res, 400, { error: 'Bitte wähle einen gültigen Meldegrund.' });
        return;
      }
      if (reason === 'Sonstiges' && details.length < 3) {
        sendJson(res, 400, { error: 'Bitte gib bei „Sonstiges“ eine kurze Begründung ein.' });
        return;
      }

      const targetStored = await db.getUserById(reportedUserId);
      if (!targetStored) {
        sendJson(res, 404, { error: 'Der gemeldete Spieler wurde nicht gefunden.' });
        return;
      }
      if (targetStored.usernameLower === FOUNDER_USERNAME_LOWER) {
        sendJson(res, 400, { error: 'Der Founder kann nicht gemeldet werden.' });
        return;
      }

      const report = await db.createReport({
        reporter: user,
        reported: db.toPublic(targetStored),
        roomCode,
        reason: reason as ReportReason,
        details,
      });
      sendJson(res, 201, { report });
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

    // --- Leaderboard, Personal Stats & Match History ---
    if (pathname === '/api/leaderboard' && method === 'GET') {
      const [leaderboard, myStats, recentMatches] = await Promise.all([
        db.getLeaderboard(25),
        db.getUserStats(user.id),
        db.listRecentMatches(20),
      ]);
      sendJson(res, 200, { leaderboard, myStats, recentMatches });
      return;
    }

    // --- Rooms ---
    if (pathname === '/api/rooms' && method === 'POST') {
      const code = await gameManager.createRoomForUser(user);
      sendJson(res, 201, { code });
      return;
    }

    if (pathname === '/api/rooms/public' && method === 'GET') {
      const rooms = await gameManager.listPublicRooms();
      sendJson(res, 200, { rooms });
      return;
    }

    const roomStateMatch = pathname.match(/^\/api\/rooms\/(\d{6})\/state$/);
    if (roomStateMatch && method === 'GET') {
      const sinceRaw = new URL(req.url ?? '/', 'http://localhost').searchParams.get('sinceVersion');
      const sinceParsed = sinceRaw !== null && /^\d+$/.test(sinceRaw) ? Number(sinceRaw) : undefined;
      const result = await gameManager.getRoomSnapshot(roomStateMatch[1], user, sinceParsed);
      if (result.error) {
        sendJson(res, result.status ?? 404, { error: result.error });
        return;
      }
      if (result.unchanged) {
        sendJson(res, 200, {
          unchanged: true,
          version: result.version,
          serverTimeMs: result.serverTimeMs,
          warnings: user.warnings,
        });
        return;
      }
      sendJson(res, 200, {
        room: result.room,
        warnings: user.warnings,
      });
      return;
    }

    const roomJoinMatch = pathname.match(/^\/api\/rooms\/(\d{6})\/join$/);
    if (roomJoinMatch && method === 'POST') {
      const result = await gameManager.joinRoom(roomJoinMatch[1], user);
      if (result.error) {
        sendJson(res, result.status ?? 400, { error: result.error });
        return;
      }
      sendJson(res, 200, { room: result.room, warnings: user.warnings });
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
      sendJson(res, 200, { room: result.room, warnings: user.warnings });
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

    // --- Moderation & Admin Routes (Strict RBAC) ---
    if (pathname.startsWith('/api/admin')) {
      if (!canViewModeration(user.role)) {
        sendJson(res, 403, { error: 'Moderator- oder Admin-Rechte erforderlich.' });
        return;
      }

      if (pathname === '/api/admin/overview' && method === 'GET') {
        const reports = await db.listReports();
        const openReportCount = reports.filter((r) => r.status === 'open').length;
        if (canManageAccounts(user.role)) {
          const [users, categories, questions] = await Promise.all([
            db.listPublicUsers(),
            db.listCategories(),
            db.listQuestions(),
          ]);
          sendJson(res, 200, { users, categories, questions, reports, openReportCount });
        } else {
          // Moderator: only sees reports
          sendJson(res, 200, { users: [], categories: [], questions: [], reports, openReportCount });
        }
        return;
      }

      if (pathname === '/api/admin/reports' && method === 'GET') {
        const reports = await db.listReports();
        sendJson(res, 200, {
          reports,
          openReportCount: reports.filter((r) => r.status === 'open').length,
        });
        return;
      }

      if (pathname === '/api/admin/audit' && method === 'GET') {
        const logs = await db.listAuditLogs(60);
        sendJson(res, 200, { logs });
        return;
      }

      // --- Room Management (strictly Admin, Manager & Founder only) ---
      if (pathname === '/api/admin/rooms' && method === 'GET') {
        if (!canManageRooms(user.role)) {
          sendJson(res, 403, { error: 'Nur Admin, Manager und Founder dürfen Räume verwalten.' });
          return;
        }
        const rooms = await gameManager.listAllRoomsForAdmin();
        sendJson(res, 200, { rooms });
        return;
      }

      const adminRoomDeleteMatch = pathname.match(/^\/api\/admin\/rooms\/(\d{6})$/);
      if (adminRoomDeleteMatch && method === 'DELETE') {
        if (!canManageRooms(user.role)) {
          sendJson(res, 403, { error: 'Nur Admin, Manager und Founder dürfen Räume beenden und löschen.' });
          return;
        }
        const code = adminRoomDeleteMatch[1];
        const result = await gameManager.deleteRoom(code);
        if (result.deleted) {
          await db.addAuditLog({
            action: 'room_delete',
            actor: user,
            targetLabel: `Raum ${code}`,
            details: `Beendet & gelöscht (Host: ${result.hostName ?? 'Unbekannt'}, ${result.memberCount ?? 0} Spieler, Phase: ${result.phase ?? 'unbekannt'})`,
          });
        }
        sendJson(res, 200, { ok: true, code, deleted: result.deleted });
        return;
      }

      const reportResolveMatch = pathname.match(/^\/api\/admin\/reports\/([^/]+)\/resolve$/);
      if (reportResolveMatch && method === 'POST') {
        const reportId = sanitizeString(reportResolveMatch[1], 64);
        const body = await readJsonBody(req);
        const decision = typeof body.decision === 'string' ? (body.decision as ReportDecision) : null;
        const note = sanitizeString(body.note, 300);
        const durationHoursRaw = Number(body.durationHours);

        if (!decision || !['dismiss', 'warn', 'temp_ban', 'perm_ban'].includes(decision)) {
          sendJson(res, 400, { error: 'Ungültige Entscheidung.' });
          return;
        }

        const report = await db.getReportById(reportId);
        if (!report) {
          sendJson(res, 404, { error: 'Meldung nicht gefunden.' });
          return;
        }
        if (report.status !== 'open') {
          sendJson(res, 409, { error: 'Diese Meldung wurde bereits bearbeitet.' });
          return;
        }

        if (decision !== 'dismiss') {
          const targetStored = await db.getUserById(report.reportedUserId);
          if (targetStored) {
            const targetPub = db.toPublic(targetStored);
            if (!canModerateTarget(user.role, targetPub.role, targetPub.username)) {
              sendJson(res, 403, {
                error: 'Deine Rolle hat keine Berechtigung, diesen Account zu sanktionieren.',
              });
              return;
            }
            const reasonText = note || `${report.reason}${report.details ? `: ${report.details}` : ''}`;
            if (decision === 'warn') {
              await db.issueWarning(targetPub.id, reasonText, `${user.name} (${user.role})`);
            } else if (decision === 'temp_ban') {
              const durationHours =
                Number.isFinite(durationHoursRaw) && durationHoursRaw >= 1
                  ? Math.min(24 * 365, Math.round(durationHoursRaw))
                  : 24;
              await db.applyBan(targetPub.id, {
                permanent: false,
                durationHours,
                reason: reasonText,
              });
              await gameManager.forceRemoveBannedUser(targetPub.id);
            } else if (decision === 'perm_ban') {
              await db.applyBan(targetPub.id, {
                permanent: true,
                reason: reasonText,
              });
              await gameManager.forceRemoveBannedUser(targetPub.id);
            }
          }
        }

        const resolved = await db.markReportResolved(reportId, decision, user, note);
        await db.addAuditLog({
          action: 'report_resolve',
          actor: user,
          targetLabel: `${report.reportedName} (@${report.reportedUsername})`,
          details: `Entscheidung: ${decision}${note ? ` — ${note}` : ''}`,
        });
        const openReportCount = await db.countOpenReports();
        sendJson(res, 200, { report: resolved, openReportCount });
        return;
      }

      // --- Sanction Deletion (strictly Founder & Manager only) ---
      const deleteWarningMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/warnings\/([^/]+)$/);
      if (deleteWarningMatch && method === 'DELETE') {
        if (!canDeleteSanctions(user.role)) {
          sendJson(res, 403, { error: 'Nur Founder und Manager dürfen Verwarnungen löschen.' });
          return;
        }
        const targetId = sanitizeString(deleteWarningMatch[1], 64);
        const warningId = sanitizeString(deleteWarningMatch[2], 64);
        const result = await db.deleteWarning(targetId, warningId);
        if (!result.user || !result.removed) {
          sendJson(res, 404, { error: 'Verwarnung oder Account nicht gefunden.' });
          return;
        }
        await db.addAuditLog({
          action: 'sanction_delete',
          actor: user,
          targetLabel: `${result.user.name} (@${result.user.username})`,
          details: `Verwarnung gelöscht: ${result.removed.reason}`,
        });
        sendJson(res, 200, { user: result.user });
        return;
      }

      const deleteBanMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)\/ban$/);
      if (deleteBanMatch && method === 'DELETE') {
        if (!canDeleteSanctions(user.role)) {
          sendJson(res, 403, { error: 'Nur Founder und Manager dürfen Sperren löschen.' });
          return;
        }
        const targetId = sanitizeString(deleteBanMatch[1], 64);
        const targetStored = await db.getUserById(targetId);
        if (!targetStored) {
          sendJson(res, 404, { error: 'Account nicht gefunden.' });
          return;
        }
        const updated = await db.unbanUser(targetId);
        if (!updated) {
          sendJson(res, 404, { error: 'Account nicht gefunden.' });
          return;
        }
        await db.addAuditLog({
          action: 'sanction_delete',
          actor: user,
          targetLabel: `${updated.name} (@${updated.username})`,
          details: 'Sperre nachträglich gelöscht',
        });
        sendJson(res, 200, { user: updated });
        return;
      }

      const deleteReportMatch = pathname.match(/^\/api\/admin\/reports\/([^/]+)$/);
      if (deleteReportMatch && method === 'DELETE') {
        if (!canDeleteSanctions(user.role)) {
          sendJson(res, 403, { error: 'Nur Founder und Manager dürfen Beschwerden/Sanktionen löschen.' });
          return;
        }
        const reportId = sanitizeString(deleteReportMatch[1], 64);
        const deleted = await db.deleteReport(reportId);
        if (!deleted) {
          sendJson(res, 404, { error: 'Meldung nicht gefunden.' });
          return;
        }
        await db.addAuditLog({
          action: 'sanction_delete',
          actor: user,
          targetLabel: `${deleted.reportedName} (@${deleted.reportedUsername})`,
          details: `Meldung/Sanktionseintrag gelöscht (${deleted.reason}, Status: ${deleted.status})`,
        });
        const openReportCount = await db.countOpenReports();
        sendJson(res, 200, { ok: true, openReportCount });
        return;
      }

      // Routes below require admin / manager / founder (Moderators are blocked)
      if (!canManageAccounts(user.role) && !canManageContent(user.role)) {
        sendJson(res, 403, { error: 'Für diesen Bereich sind Admin-Rechte erforderlich.' });
        return;
      }

      const adminUserMatch = pathname.match(/^\/api\/admin\/users\/([^/]+)$/);
      if (adminUserMatch) {
        const id = sanitizeString(adminUserMatch[1], 64);
        const targetStored = await db.getUserById(id);
        if (!targetStored) {
          sendJson(res, 404, { error: 'Account nicht gefunden.' });
          return;
        }
        const targetPub = db.toPublic(targetStored);

        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          const updates: {
            name?: string;
            role?: UserRole;
            newPassword?: string;
            unban?: boolean;
          } = {};

          if (targetPub.username.toLowerCase() === FOUNDER_USERNAME_LOWER && user.role !== 'founder') {
            sendJson(res, 403, { error: 'Der Founder-Account kann nicht verändert werden.' });
            return;
          }

          if (body.role !== undefined) {
            if (!canAssignRoles(user.role)) {
              sendJson(res, 403, {
                error: 'Nur Founder und Manager dürfen Rollen vergeben oder entziehen.',
              });
              return;
            }
            if (!isValidUserRole(body.role)) {
              sendJson(res, 400, { error: 'Ungültige Rolle.' });
              return;
            }
            if (targetPub.username.toLowerCase() === FOUNDER_USERNAME_LOWER) {
              sendJson(res, 403, { error: 'Die Founder-Rolle von Beolerger kann nicht geändert werden.' });
              return;
            }
            const allowed = getAssignableRoles(user.role);
            if (!allowed.includes(body.role)) {
              sendJson(res, 403, { error: 'Du darfst diese Rolle nicht vergeben.' });
              return;
            }
            if (!canModerateTarget(user.role, targetPub.role, targetPub.username)) {
              sendJson(res, 403, { error: 'Du darfst die Rolle dieses Accounts nicht ändern.' });
              return;
            }
            updates.role = body.role;
          }

          const hasOtherMutation =
            body.name !== undefined ||
            (typeof body.newPassword === 'string' && body.newPassword.length > 0) ||
            body.unban === true ||
            body.warnReason !== undefined ||
            body.banMode !== undefined;

          if (hasOtherMutation && targetPub.id !== user.id) {
            if (!canModerateTarget(user.role, targetPub.role, targetPub.username)) {
              sendJson(res, 403, {
                error: 'Deine Rolle hat keine Berechtigung, diesen Account zu bearbeiten.',
              });
              return;
            }
          }

          if (body.name !== undefined) {
            const cleanName = sanitizeString(body.name, 40);
            if (cleanName.length < 2) {
              sendJson(res, 400, { error: 'Name zu kurz.' });
              return;
            }
            updates.name = cleanName;
          }
          if (typeof body.newPassword === 'string' && body.newPassword.length > 0) {
            if (body.newPassword.length < 6 || body.newPassword.length > 128) {
              sendJson(res, 400, { error: 'Passwort muss 6–128 Zeichen lang sein.' });
              return;
            }
            updates.newPassword = body.newPassword;
          }
          if (body.unban === true) {
            updates.unban = true;
          }

          let updatedUser = targetPub;
          if (Object.keys(updates).length > 0) {
            const result = await db.adminUpdateUser(id, updates);
            if (!result.user) {
              sendJson(res, 404, { error: 'Account nicht gefunden.' });
              return;
            }
            updatedUser = result.user;
            await gameManager.syncMemberProfile(updatedUser);
            if (updates.role !== undefined && updates.role !== targetPub.role) {
              await db.addAuditLog({
                action: 'role_change',
                actor: user,
                targetLabel: `${updatedUser.name} (@${updatedUser.username})`,
                details: `Rolle: ${targetPub.role} → ${updates.role}`,
              });
            }
            if (updates.unban) {
              await db.addAuditLog({
                action: 'user_unban',
                actor: user,
                targetLabel: `${updatedUser.name} (@${updatedUser.username})`,
                details: 'Sperre aufgehoben',
              });
            }
          }

          if (typeof body.warnReason === 'string' && body.warnReason.trim().length > 0) {
            const cleanWarn = sanitizeString(body.warnReason, 300);
            const warned = await db.issueWarning(
              id,
              cleanWarn,
              `${user.name} (${user.role})`
            );
            if (warned) {
              updatedUser = warned;
              await db.addAuditLog({
                action: 'user_warn',
                actor: user,
                targetLabel: `${updatedUser.name} (@${updatedUser.username})`,
                details: `Verwarnung: ${cleanWarn}`,
              });
            }
          }

          if (body.banMode === 'temp' || body.banMode === 'perm') {
            const banReason = sanitizeString(body.banReason, 300) || 'Sperre durch Administration.';
            const durationHours = Number(body.durationHours);
            const safeHours = Number.isFinite(durationHours) ? durationHours : 24;
            const banned = await db.applyBan(id, {
              permanent: body.banMode === 'perm',
              durationHours: safeHours,
              reason: banReason,
            });
            if (banned) {
              updatedUser = banned;
              await gameManager.forceRemoveBannedUser(id);
              await db.addAuditLog({
                action: 'user_ban',
                actor: user,
                targetLabel: `${updatedUser.name} (@${updatedUser.username})`,
                details:
                  body.banMode === 'perm'
                    ? `Permanente Sperre — ${banReason}`
                    : `Temporäre Sperre (${Math.round(safeHours)} Std.) — ${banReason}`,
              });
            }
          }

          sendJson(res, 200, { user: updatedUser });
          return;
        }

        if (method === 'DELETE') {
          if (id === user.id) {
            sendJson(res, 400, { error: 'Du kannst deinen eigenen Account hier nicht löschen.' });
            return;
          }
          if (!canModerateTarget(user.role, targetPub.role, targetPub.username)) {
            sendJson(res, 403, { error: 'Du darfst diesen Account nicht löschen.' });
            return;
          }
          const result = await db.deleteUser(id);
          if (!result.ok) {
            sendJson(res, 400, { error: 'Account konnte nicht gelöscht werden.' });
            return;
          }
          await gameManager.forceRemoveBannedUser(id);
          await db.addAuditLog({
            action: 'user_delete',
            actor: user,
            targetLabel: `${targetPub.name} (@${targetPub.username})`,
            details: 'Account dauerhaft gelöscht',
          });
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
          const catsBefore = await db.listCategories();
          const targetCat = catsBefore.find((c) => c.id === id);
          const ok = await db.deleteCategory(id);
          if (!ok) {
            sendJson(res, 404, { error: 'Kategorie nicht gefunden.' });
            return;
          }
          await db.addAuditLog({
            action: 'category_delete',
            actor: user,
            targetLabel: targetCat?.name ?? id,
            details: 'Kategorie samt zugehörigen Fragen gelöscht',
          });
          sendJson(res, 200, { ok: true });
          return;
        }
      }

      if (pathname === '/api/admin/export-questions' && method === 'GET') {
        const exported = await db.exportQuestionBank();
        sendJson(res, 200, exported);
        return;
      }

      if (pathname === '/api/admin/import-questions' && method === 'POST') {
        if (!(await checkRateLimit('qimport', user.id, 10, 10 * 60))) {
          sendJson(res, 429, { error: 'Zu viele Importe in kurzer Zeit. Bitte kurz warten.' });
          return;
        }
        const body = await readJsonBody(req, 1024 * 1024);
        if (!Array.isArray(body.questions) && !Array.isArray(body.categories)) {
          sendJson(res, 400, { error: 'Ungültiges JSON-Format. Erwartet „categories“ und/oder „questions“.' });
          return;
        }
        const result = await db.importQuestionBank({
          categories: Array.isArray(body.categories) ? body.categories : undefined,
          questions: Array.isArray(body.questions) ? body.questions : undefined,
        });
        await db.addAuditLog({
          action: 'questions_import',
          actor: user,
          targetLabel: 'Fragebank',
          details: `${result.importedQuestions} Fragen, ${result.importedCategories} Kategorien importiert (${result.skipped} übersprungen)`,
        });
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/admin/questions' && method === 'POST') {
        const body = await readJsonBody(req);
        const categoryId = sanitizeString(body.categoryId, 64);
        const points = parsePointValue(body.points);
        const prompt = sanitizeString(body.prompt, 320);
        const answer = sanitizeString(body.answer, 120);
        const acceptedAnswers = parseAcceptedAnswers(body.acceptedAnswers);
        const options = parseOptions(body.options);
        const flagCode = sanitizeFlagCode(body.flagCode);
        const imageUrl = sanitizeImageUrl(body.imageUrl);

        if (body.flagCode && !flagCode) {
          sendJson(res, 400, { error: 'Ländercode muss aus genau 2 Buchstaben bestehen (z. B. de, fr, jp).' });
          return;
        }
        if (body.imageUrl && !imageUrl) {
          sendJson(res, 400, { error: 'Bild-URL muss eine gültige https:// Adresse sein.' });
          return;
        }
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
          ...(options ? { options } : {}),
          ...(flagCode ? { flagCode } : {}),
          ...(imageUrl ? { imageUrl } : {}),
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
            options?: string[] | null;
            flagCode?: string | null;
            imageUrl?: string | null;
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
          if (body.options !== undefined) {
            const parsedOpts = parseOptions(body.options);
            updates.options = parsedOpts ?? null;
          }
          if (body.flagCode !== undefined) {
            if (typeof body.flagCode === 'string' && body.flagCode.trim()) {
              const fc = sanitizeFlagCode(body.flagCode);
              if (!fc) {
                sendJson(res, 400, { error: 'Ländercode muss aus genau 2 Buchstaben bestehen (z. B. de).' });
                return;
              }
              updates.flagCode = fc;
            } else {
              updates.flagCode = null;
            }
          }
          if (body.imageUrl !== undefined) {
            if (typeof body.imageUrl === 'string' && body.imageUrl.trim()) {
              const iu = sanitizeImageUrl(body.imageUrl);
              if (!iu) {
                sendJson(res, 400, { error: 'Bild-URL muss eine gültige https:// Adresse sein.' });
                return;
              }
              updates.imageUrl = iu;
            } else {
              updates.imageUrl = null;
            }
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
