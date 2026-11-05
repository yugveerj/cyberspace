import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCallback);

export const hashToken = value => createHash('sha256').update(value).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${hash.toString('hex')}`;
}

export async function verifyPassword(password, encoded) {
  const [, salt, expected] = encoded.split('$');
  const actual = await scrypt(password, salt, 64);
  const reference = Buffer.from(expected, 'hex');
  return reference.length === actual.length && timingSafeEqual(actual, reference);
}

export function sessionCookie(token, production, clear = false) {
  return `cyberspace_session=${clear ? '' : token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${clear ? 0 : 28800}${production ? '; Secure' : ''}`;
}

export function readSessionCookie(req) {
  const value = req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith('cyberspace_session='));
  const token = value?.slice('cyberspace_session='.length);
  return token && /^[\w-]{43}$/.test(token) ? token : null;
}

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function requireRole(user, role) {
  if (user.role !== role) throw new HttpError(403, `This action requires ${role} access.`);
}

export function uuid(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new HttpError(400, 'A valid record ID is required.');
  }
  return value;
}

export function text(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    throw new HttpError(400, `${label} must contain ${min}–${max} characters.`);
  }
  return value.trim();
}

export function points(value) {
  if (!['string', 'number'].includes(typeof value) || String(value).trim() === '' || !Number.isInteger(Number(value)) || Number(value) < 0 || Number(value) > 10000) {
    throw new HttpError(400, 'Points must be a whole number from 0 to 10,000.');
  }
  return Number(value);
}

export function evidenceUrl(value) {
  if (!value) return null;
  try {
    const parsed = new URL(text(value, 'Evidence link', 1, 2048));
    if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
    return parsed.href;
  } catch { throw new HttpError(400, 'Evidence links must be valid HTTP or HTTPS URLs without embedded credentials.'); }
}
