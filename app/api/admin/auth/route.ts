import { NextRequest, NextResponse } from 'next/server';
import {
  attachAdminSessionCookie,
  clearAdminSessionCookie,
  createSignedToken,
  isAdminRequestAuthenticated,
  safeEqualStrings,
  verifySameOriginMutation,
} from '@/lib/admin-auth-server';

function getConfiguredAdminPasscode(): string {
  return process.env.ADMIN_PASSCODE?.trim() ?? '';
}

export async function GET(req: NextRequest) {
  const envPasscode = getConfiguredAdminPasscode();

  return NextResponse.json(
    {
      configuredViaEnv: envPasscode.length > 0,
      authenticated: envPasscode.length > 0 && isAdminRequestAuthenticated(req),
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

  const envPasscode = getConfiguredAdminPasscode();
  if (!envPasscode) {
    return NextResponse.json(
      {
        error:
          'El acceso administrativo no está configurado en el servidor. Define ADMIN_PASSCODE en las variables de entorno.',
      },
      { status: 503 }
    );
  }

  let body: { passcode?: unknown };
  try {
    body = (await req.json()) as { passcode?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Solicitud inválida.' },
      { status: 400 }
    );
  }

  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
  if (!passcode) {
    return NextResponse.json(
      { error: 'Ingresa tu clave de acceso.' },
      { status: 400 }
    );
  }

  const valid = safeEqualStrings(passcode, envPasscode);
  if (!valid) {
    return NextResponse.json(
      { error: 'Clave incorrecta.' },
      { status: 401 }
    );
  }

  const res = NextResponse.json({
    authenticated: true,
    configuredViaEnv: true,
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
