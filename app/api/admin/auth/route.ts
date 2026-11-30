import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  createSignedToken,
  extractBearerToken,
  getClaimedRecord,
  hashPasscode,
  safeEqualStrings,
  saveClaimedRecord,
  verifySignedToken,
} from '@/lib/admin-auth-server';

export async function GET(req: NextRequest) {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
  const claimed = getClaimedRecord();
  const token = extractBearerToken(req);

  return NextResponse.json({
    configuredViaEnv: envPasscode.length > 0,
    hasClaimedPasscode: claimed !== null,
    authenticated: verifySignedToken(token),
  });
}

export async function POST(req: NextRequest) {
  let body: { action?: unknown; passcode?: unknown };
  try {
    body = (await req.json()) as { action?: unknown; passcode?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Solicitud inválida.' },
      { status: 400 }
    );
  }

  const action = typeof body.action === 'string' ? body.action : 'login';
  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';

  const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
  const claimed = getClaimedRecord();

  if (action === 'claim') {
    if (envPasscode.length > 0 || claimed !== null) {
      return NextResponse.json(
        { error: 'La clave de administración ya fue configurada.' },
        { status: 409 }
      );
    }
    if (passcode.length < 6) {
      return NextResponse.json(
        { error: 'La clave inicial debe tener al menos 6 caracteres.' },
        { status: 400 }
      );
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscode(passcode, salt);
    saveClaimedRecord({ salt, hash });

    return NextResponse.json({
      token: createSignedToken(),
      configuredViaEnv: false,
      hasClaimedPasscode: true,
    });
  }

  if (!passcode) {
    return NextResponse.json(
      { error: 'Ingresa tu clave de acceso.' },
      { status: 400 }
    );
  }

  let valid = false;
  if (envPasscode.length > 0) {
    valid = safeEqualStrings(passcode, envPasscode);
  } else if (claimed !== null) {
    const attemptHash = hashPasscode(passcode, claimed.salt);
    valid = safeEqualStrings(attemptHash, claimed.hash);
  } else {
    return NextResponse.json(
      { error: 'Aún no se ha configurado una clave inicial.' },
      { status: 403 }
    );
  }

  if (!valid) {
    return NextResponse.json(
      { error: 'Clave incorrecta.' },
      { status: 401 }
    );
  }

  return NextResponse.json({
    token: createSignedToken(),
    configuredViaEnv: envPasscode.length > 0,
    hasClaimedPasscode: claimed !== null,
  });
}
