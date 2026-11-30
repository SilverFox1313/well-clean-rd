import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextRequest } from 'next/server';

export interface ClaimedRecord {
  salt: string;
  hash: string;
}

const CLAIM_FILE_PATH = path.join('/tmp', '.wellclean_admin_claim.json');

const globalAuthStore = globalThis as typeof globalThis & {
  __wellcleanAdminClaim?: ClaimedRecord | null;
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

export function getClaimedRecord(): ClaimedRecord | null {
  if (globalAuthStore.__wellcleanAdminClaim) {
    return globalAuthStore.__wellcleanAdminClaim;
  }
  try {
    if (fs.existsSync(CLAIM_FILE_PATH)) {
      const raw = fs.readFileSync(CLAIM_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ClaimedRecord>;
      if (
        typeof parsed.salt === 'string' &&
        typeof parsed.hash === 'string'
      ) {
        globalAuthStore.__wellcleanAdminClaim = {
          salt: parsed.salt,
          hash: parsed.hash,
        };
        return globalAuthStore.__wellcleanAdminClaim;
      }
    }
  } catch {
    // Ignorar error de lectura temporal
  }
  return null;
}

export function saveClaimedRecord(record: ClaimedRecord): void {
  globalAuthStore.__wellcleanAdminClaim = record;
  try {
    fs.writeFileSync(CLAIM_FILE_PATH, JSON.stringify(record), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch {
    // Si el sistema de archivos es de solo lectura, permanece en memoria del servidor
  }
}

export function hashPasscode(passcode: string, saltHex: string): string {
  return crypto.scryptSync(passcode, saltHex, 64).toString('hex');
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createSignedToken(): string {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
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
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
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

export function extractBearerToken(req: NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

export function isAdminRequestAuthenticated(req: NextRequest): boolean {
  return verifySignedToken(extractBearerToken(req));
}
