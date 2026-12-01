import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  attachAdminSessionCookie,
  clearAdminSessionCookie,
  createSignedToken,
  getClaimedRecord,
  hashPasscode,
  isAdminRequestAuthenticated,
  safeEqualStrings,
  saveClaimedRecord,
  verifySameOriginMutation,
} from '@/lib/admin-auth-server';

export async function GET(req: NextRequest) {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
  const claimed = getClaimedRecord();

  return NextResponse.json(
    {
      configuredViaEnv: envPasscode.length > 0,
      hasClaimedPasscode: claimed !== null,
      authenticated: isAdminRequestAuthenticated(req),
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}

export async function POST(req: NextRequest) {
  if (!verifySameOriginMutation(req)) {
    return NextResponse.json(
      { error: 'Origen de solicitud no permitido.' },
      { status: 403 }
    );
  }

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

    const res = NextResponse.json({
      authenticated: true,
      configuredViaEnv: false,
      hasClaimedPasscode: true,
    });
    attachAdminSessionCookie(res, createSignedToken());
    return res;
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

  const res = NextResponse.json({
    authenticated: true,
    configuredViaEnv: envPasscode.length > 0,
    hasClaimedPasscode: claimed !== null,
  });
  attachAdminSessionCookie(res, createSignedToken());
  return res;
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOriginMutation(req)) {
    return NextResponse.json(
      { error: 'Origen de solicitud no permitido.' },
      { status: 403 }
    );
  }

  const res = NextResponse.json({ authenticated: false });
  clearAdminSessionCookie(res);
  return res;
}
