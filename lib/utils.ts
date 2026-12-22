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

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function isFuzzyMatch(sub: string, cand: string): boolean {
  if (sub === cand) return true;
  // Never tolerate typos on purely numeric answers (e.g. years like 1945 vs 1946) or very short terms
  if (/^\d+$/.test(cand) || /^\d+$/.test(sub)) return false;
  const maxLen = Math.max(sub.length, cand.length);
  const minLen = Math.min(sub.length, cand.length);
  if (cand.length <= 3 || minLen <= 2) return false;

  const maxDist = cand.length <= 6 ? 1 : cand.length <= 11 ? 2 : Math.min(3, Math.floor(cand.length * 0.2));
  if (maxLen - minLen > maxDist) return false;

  return levenshteinDistance(sub, cand) <= maxDist;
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
  const compactSub = normSub.replace(/\s+/g, '');
  for (const cand of candidates) {
    const compactCand = cand.replace(/\s+/g, '');
    if (compactSub === compactCand) return true;
  }
  for (const cand of candidates) {
    if (isFuzzyMatch(normSub, cand)) return true;
    const compactCand = cand.replace(/\s+/g, '');
    if (compactSub !== normSub || compactCand !== cand) {
      if (isFuzzyMatch(compactSub, compactCand)) return true;
    }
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
