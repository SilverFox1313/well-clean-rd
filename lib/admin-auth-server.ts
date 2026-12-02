import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';

export const ADMIN_SESSION_COOKIE_NAME = 'wellclean_admin_session';
const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60; // 12 horas

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const globalAuthStore = globalThis as typeof globalThis & {
  __wellcleanSessionSecret?: string;
  __wellcleanRateLimits?: Map<string, RateLimitBucket>;
};

function getRateLimitStore(): Map<string, RateLimitBucket> {
  if (!globalAuthStore.__wellcleanRateLimits) {
    globalAuthStore.__wellcleanRateLimits = new Map<string, RateLimitBucket>();
  }
  return globalAuthStore.__wellcleanRateLimits;
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

export function checkRateLimit(
  bucketKey: string,
  maxAttempts: number,
  windowMs: number
): { allowed: boolean; retryAfterSeconds: number } {
  const store = getRateLimitStore();
  const now = Date.now();

  // Limpieza oportunista para evitar crecimiento ilimitado en memoria
  if (store.size > 500) {
    for (const [key, entry] of store.entries()) {
      if (entry.resetAt <= now) {
        store.delete(key);
      }
    }
  }

  const current = store.get(bucketKey);
  if (!current || current.resetAt <= now) {
    store.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (current.count >= maxAttempts) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((current.resetAt - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  current.count += 1;
  store.set(bucketKey, current);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function peekRateLimitBlocked(bucketKey: string): {
  blocked: boolean;
  retryAfterSeconds: number;
} {
  const store = getRateLimitStore();
  const current = store.get(bucketKey);
  const now = Date.now();
  if (!current || current.resetAt <= now) {
    return { blocked: false, retryAfterSeconds: 0 };
  }
  return { blocked: false, retryAfterSeconds: 0 };
}

export function resetRateLimit(bucketKey: string): void {
  getRateLimitStore().delete(bucketKey);
}

export function getConfiguredAdminPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() ?? '';
}

export function getSessionSecret(): string {
  const envSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  if (!globalAuthStore.__wellcleanSessionSecret) {
    globalAuthStore.__wellcleanSessionSecret = crypto
      .randomBytes(32)
      .toString('hex');
  }
  return globalAuthStore.__wellcleanSessionSecret;
}

/**
 * Deriva la clave HMAC combinando ADMIN_SESSION_SECRET y un hash del ADMIN_PASSCODE
 * actual: si cualquiera de los dos rota en el servidor, las sesiones previas caducan.
 */
function getEffectiveSigningKey(): Buffer {
  const envPasscode = getConfiguredAdminPasscode();
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(envPasscode, 'utf8')
    .digest();
}

export function safeEqualStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function createSignedToken(): string {
  const exp = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getEffectiveSigningKey())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySignedToken(token: string | null): boolean {
  if (!token) return false;
  if (!getConfiguredAdminPasscode()) return false;

  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', getEffectiveSigningKey())
    .update(payload)
    .digest('base64url');

  if (!safeEqualStrings(sig, expectedSig)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { role?: string; exp?: number };
    return (
      decoded.role === 'admin' &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

export function extractAdminSessionToken(req: NextRequest): string | null {
  const cookieToken = req.cookies.get(ADMIN_SESSION_COOKIE_NAME)?.value?.trim();
  if (cookieToken) return cookieToken;
  return null;
}

export function isAdminRequestAuthenticated(req: NextRequest): boolean {
  if (!getConfiguredAdminPasscode()) return false;
  return verifySignedToken(extractAdminSessionToken(req));
}

export function verifySameOriginMutation(req: NextRequest): boolean {
  const customHeader = req.headers.get('x-requested-with');
  const originHeader = req.headers.get('origin');
  const expectedHost =
    req.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    req.headers.get('host')?.trim() ||
    '';

  if (originHeader) {
    try {
      const originHost = new URL(originHeader).host;
      if (!expectedHost || originHost !== expectedHost) {
        return false;
      }
    } catch {
      return false;
    }
  } else if (customHeader !== 'XMLHttpRequest') {
    return false;
  }

  return customHeader === 'XMLHttpRequest';
}

export function attachAdminSessionCookie(
  res: NextResponse,
  token: string
): void {
  const cookieValue = [
    `${ADMIN_SESSION_COOKIE_NAME}=${token}`,
    'Path=/',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ].join('; ');
  res.headers.append('Set-Cookie', cookieValue);
}

export function clearAdminSessionCookie(res: NextResponse): void {
  const cookieValue = [
    `${ADMIN_SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ].join('; ');
  res.headers.append('Set-Cookie', cookieValue);
}
