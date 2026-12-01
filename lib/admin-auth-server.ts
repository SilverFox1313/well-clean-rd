import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';

export const ADMIN_SESSION_COOKIE_NAME = 'wellclean_admin_session';
const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60; // 12 horas

const globalAuthStore = globalThis as typeof globalThis & {
  __wellcleanSessionSecret?: string;
};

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
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySignedToken(token: string | null): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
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
