import crypto from 'node:crypto';

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return resolve(false);
    const [salt, keyHex] = parts;
    if (!salt || !keyHex) return resolve(false);
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      const keyBuf = Buffer.from(keyHex, 'hex');
      if (keyBuf.length !== derivedKey.length) return resolve(false);
      resolve(crypto.timingSafeEqual(keyBuf, derivedKey));
    });
  });
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateRoomCode(): string {
  const digits = '0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += digits[crypto.randomInt(0, digits.length)];
  }
  return code;
}

export function normalizeAnswer(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[„“"'`´.,!?;:()\[\]{}\-_/\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(der|die|das|ein|eine|einer|eines|dem|den|the|a|an)\s+/i, '')
    .trim();
}

export function isAnswerMatch(submitted: string, acceptedAnswers: string[], primaryAnswer: string): boolean {
  const normSub = normalizeAnswer(submitted);
  if (!normSub) return false;
  const candidates = [primaryAnswer, ...acceptedAnswers]
    .map((a) => normalizeAnswer(a))
    .filter(Boolean);
  for (const cand of candidates) {
    if (normSub === cand) return true;
  }
  // Allow compact match for numbers/units without spaces (e.g. "42.195 km" vs "42195km")
  const compactSub = normSub.replace(/\s+/g, '');
  for (const cand of candidates) {
    const compactCand = cand.replace(/\s+/g, '');
    if (compactSub === compactCand) return true;
  }
  return false;
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  const pairs = header.split(';');
  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    if (eq === -1) continue;
    const key = pair.slice(0, eq).trim();
    const val = pair.slice(eq + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

export function sanitizeString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}
