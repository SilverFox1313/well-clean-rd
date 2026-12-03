import { NextRequest, NextResponse } from 'next/server';
import {
  attachAdminSessionCookie,
  checkSharedRateLimit,
  clearAdminSessionCookie,
  createSignedToken,
  getClientIp,
  getConfiguredAdminPasscode,
  isAdminRequestAuthenticated,
  isAdminSessionSecretConfigured,
  resetSharedRateLimit,
  safeEqualStrings,
  verifySameOriginMutation,
} from '@/lib/admin-auth-server';

const AUTH_MAX_FAILED_ATTEMPTS = 5;
const AUTH_WINDOW_MS = 15 * 60 * 1000; // 15 minutos

export async function GET(req: NextRequest) {
  const envPasscode = getConfiguredAdminPasscode();
  const configured = envPasscode.length > 0 && isAdminSessionSecretConfigured();

  return NextResponse.json(
    {
      configuredViaEnv: configured,
      authenticated: configured && isAdminRequestAuthenticated(req),
    },
    {
      headers: {
        'Cache-Control': 'no-store, private',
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
  if (!envPasscode || !isAdminSessionSecretConfigured()) {
    return NextResponse.json(
      {
        error:
          'El acceso administrativo no está completamente configurado en el servidor (ADMIN_PASSCODE y ADMIN_SESSION_SECRET).',
      },
      { status: 503 }
    );
  }

  const ip = getClientIp(req);
  const rateBucket = `admin_auth:${ip}`;

  let body: { passcode?: unknown };
  try {
    body = (await req.json()) as { passcode?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Solicitud inválida.' },
      { status: 400 }
    );
  }

  const rawPasscode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
  if (!rawPasscode) {
    return NextResponse.json(
      { error: 'Ingresa tu clave de acceso.' },
      { status: 400 }
    );
  }

  if (rawPasscode.length > 256) {
    return NextResponse.json(
      { error: 'La clave supera la longitud permitida.' },
      { status: 400 }
    );
  }

  const rate = await checkSharedRateLimit(
    rateBucket,
    AUTH_MAX_FAILED_ATTEMPTS,
    AUTH_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          'Demasiados intentos fallidos. Espera unos minutos antes de intentar nuevamente.',
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(rate.retryAfterSeconds),
          'Cache-Control': 'no-store, private',
        },
      }
    );
  }

  const valid = safeEqualStrings(rawPasscode, envPasscode);
  if (!valid) {
    return NextResponse.json(
      { error: 'Clave incorrecta.' },
      {
        status: 401,
        headers: {
          'Cache-Control': 'no-store, private',
        },
      }
    );
  }

  await resetSharedRateLimit(rateBucket);

  const token = createSignedToken();
  if (!token) {
    return NextResponse.json(
      {
        error:
          'No se pudo inicializar la firma de sesión administrativa en el servidor.',
      },
      { status: 503 }
    );
  }

  const res = NextResponse.json(
    {
      authenticated: true,
      configuredViaEnv: true,
    },
    {
      headers: {
        'Cache-Control': 'no-store, private',
      },
    }
  );
  attachAdminSessionCookie(res, token);
  return res;
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOriginMutation(req)) {
    return NextResponse.json(
      { error: 'Origen de solicitud no permitido.' },
      { status: 403 }
    );
  }

  const res = NextResponse.json(
    { authenticated: false },
    {
      headers: {
        'Cache-Control': 'no-store, private',
      },
    }
  );
  clearAdminSessionCookie(res);
  return res;
}
