import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';

export const ADMIN_SESSION_COOKIE_NAME = 'wellclean_admin_session';
const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60; // 12 horas
const CANONICAL_PRODUCTION_ORIGINS = [
  'https://www.somoswellcleanrd.com',
  'https://somoswellcleanrd.com',
];
const SAFE_DEPLOYMENT_HOST_RE =
  /^(www\.)?somoswellcleanrd\.com$|^[a-z0-9-]+\.run\.app$|^[a-z0-9-]+\.vercel\.app$/i;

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

function sanitizeIpCandidate(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().slice(0, 64);
  if (!cleaned || !/^[0-9a-fA-F:.,\s]+$/.test(cleaned)) return null;
  return cleaned;
}

/**
 * Prioriza cabeceras de borde confiables de la plataforma y, si solo existe
 * `x-forwarded-for`, toma el último salto agregado por el proxy en vez del primero
 * (que puede venir falsificado desde el cliente).
 */
export function getClientIp(req: NextRequest): string {
  const vercelForwarded = sanitizeIpCandidate(
    req.headers.get('x-vercel-forwarded-for')?.split(',')[0]
  );
  if (vercelForwarded) return vercelForwarded;

  const cfIp = sanitizeIpCandidate(req.headers.get('cf-connecting-ip'));
  if (cfIp) return cfIp;

  const flyIp = sanitizeIpCandidate(req.headers.get('fly-client-ip'));
  if (flyIp) return flyIp;

  const trueClientIp = sanitizeIpCandidate(req.headers.get('true-client-ip'));
  if (trueClientIp) return trueClientIp;

  const realIp = sanitizeIpCandidate(req.headers.get('x-real-ip'));
  if (realIp) return realIp;

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((part) => sanitizeIpCandidate(part))
      .filter((part): part is string => Boolean(part));
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }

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

/**
 * Aplica rate limit compartido vía RPC atómica en Supabase (`consume_rate_limit`)
 * para consistencia entre instancias serverless, con respaldo en memoria si el RPC aún no existe.
 */
export async function checkSharedRateLimit(
  bucketKey: string,
  maxAttempts: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const safeKey = bucketKey.slice(0, 128);
  const admin = getSupabaseAdminClient();

  if (admin) {
    try {
      const { data, error } = await admin.rpc('consume_rate_limit', {
        p_bucket_key: safeKey,
        p_max_attempts: maxAttempts,
        p_window_ms: windowMs,
      });

      if (!error) {
        const row = Array.isArray(data) ? data[0] : data;
        if (
          row &&
          typeof row === 'object' &&
          typeof (row as { allowed?: unknown }).allowed === 'boolean'
        ) {
          const allowed = (row as { allowed: boolean }).allowed;
          const retryRaw = Number(
            (row as { retry_after_seconds?: unknown }).retry_after_seconds ?? 0
          );
          return {
            allowed,
            retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil(retryRaw)),
          };
        }
      }
    } catch {
      // Fallback limpio al limitador en memoria si el RPC aún no está desplegado
    }
  }

  return checkRateLimit(safeKey, maxAttempts, windowMs);
}

export async function resetSharedRateLimit(bucketKey: string): Promise<void> {
  const safeKey = bucketKey.slice(0, 128);
  getRateLimitStore().delete(safeKey);

  const admin = getSupabaseAdminClient();
  if (admin) {
    try {
      await admin.from('rate_limits').delete().eq('bucket_key', safeKey);
    } catch {
      // Limpieza best-effort en almacén compartido
    }
  }
}

export function getConfiguredAdminPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() ?? '';
}

export function isAdminSessionSecretConfigured(): boolean {
  const envSecret = process.env.ADMIN_SESSION_SECRET?.trim() ?? '';
  if (process.env.NODE_ENV === 'production') {
    return envSecret.length > 0;
  }
  return true;
}

export function getSessionSecret(): string | null {
  const envSecret = process.env.ADMIN_SESSION_SECRET?.trim() ?? '';
  if (envSecret) return envSecret;

  // En producción se exige ADMIN_SESSION_SECRET explícita para evitar claves efímeras por instancia
  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  if (!globalAuthStore.__wellcleanSessionSecret) {
    globalAuthStore.__wellcleanSessionSecret = crypto
      .randomBytes(32)
      .toString('hex');
  }
  return globalAuthStore.__wellcleanSessionSecret;
}

/**
 * Deriva la clave HMAC combinando ADMIN_SESSION_SECRET y el ADMIN_PASSCODE
 * actual: si cualquiera de los dos rota en el servidor, las sesiones previas caducan.
 */
function getEffectiveSigningKey(): Buffer | null {
  const secret = getSessionSecret();
  const envPasscode = getConfiguredAdminPasscode();
  if (!secret || !envPasscode) return null;

  return crypto
    .createHmac('sha256', secret)
    .update(envPasscode, 'utf8')
    .digest();
}

export function safeEqualStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function createSignedToken(): string | null {
  const signingKey = getEffectiveSigningKey();
  if (!signingKey) return null;

  const exp = Date.now() + SESSION_MAX_AGE_SECONDS * 1000;
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', signingKey)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySignedToken(token: string | null): boolean {
  if (!token) return false;
  const signingKey = getEffectiveSigningKey();
  if (!signingKey) return false;

  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', signingKey)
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
  if (!getConfiguredAdminPasscode() || !isAdminSessionSecretConfigured()) {
    return false;
  }
  return verifySignedToken(extractAdminSessionToken(req));
}

function getAllowedMutationOrigins(req: NextRequest): Set<string> {
  const origins = new Set<string>(CANONICAL_PRODUCTION_ORIGINS);

  const envUrlCandidates = [
    process.env.APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
  ];
  for (const raw of envUrlCandidates) {
    if (!raw) continue;
    try {
      origins.add(new URL(raw).origin);
    } catch {
      // Ignora URL malformada en entorno
    }
  }

  const hostCandidates = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ];
  for (const host of hostCandidates) {
    const cleaned = host?.trim();
    if (cleaned) {
      origins.add(`https://${cleaned}`);
    }
  }

  // Solo acepta `Host` directo (nunca `x-forwarded-host`) en dev local o hosts de despliegue verificados
  const requestHost = req.headers.get('host')?.trim() ?? '';
  if (requestHost) {
    if (process.env.NODE_ENV !== 'production') {
      origins.add(`http://${requestHost}`);
      origins.add(`https://${requestHost}`);
    } else {
      const hostnameOnly = requestHost.split(':')[0] ?? '';
      if (SAFE_DEPLOYMENT_HOST_RE.test(hostnameOnly)) {
        origins.add(`https://${requestHost}`);
      }
    }
  }

  return origins;
}

export function verifySameOriginMutation(req: NextRequest): boolean {
  if (req.headers.get('x-requested-with') !== 'XMLHttpRequest') {
    return false;
  }

  const secFetchSite = req.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin') {
    return false;
  }

  const rawOrigin = req.headers.get('origin')?.trim();
  const rawReferer = req.headers.get('referer')?.trim();
  const sourceHeader = rawOrigin || rawReferer;

  if (!sourceHeader || sourceHeader === 'null') {
    return false;
  }

  try {
    const parsedOrigin = new URL(sourceHeader).origin;
    const allowedOrigins = getAllowedMutationOrigins(req);
    return allowedOrigins.has(parsedOrigin);
  } catch {
    return false;
  }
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
