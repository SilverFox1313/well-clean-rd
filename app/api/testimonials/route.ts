import { NextRequest, NextResponse } from 'next/server';
import { SERVICES_CATALOG } from '@/data/wellclean-config';
import { checkSharedRateLimit, getClientIp } from '@/lib/admin-auth-server';
import { sanitizeMultiline, sanitizeSingleLine } from '@/lib/sanitize';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import type { TestimonialRecord, TestimonialStatus } from '@/types/wellclean';

const PUBLIC_TESTIMONIAL_MAX_REQUESTS = 5;
const PUBLIC_TESTIMONIAL_WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const HAS_ALNUM_RE = /[\p{L}\p{N}]/u;
const ALLOWED_TESTIMONIAL_SERVICES = new Set<string>([
  ...SERVICES_CATALOG.map((service) => service.name),
  'Otro servicio de limpieza',
]);

function mapRowToTestimonial(
  row: Record<string, unknown>
): TestimonialRecord {
  const rawStatus = String(row.status ?? 'pending');
  const status: TestimonialStatus =
    rawStatus === 'approved' || rawStatus === 'rejected'
      ? rawStatus
      : 'pending';

  return {
    id: String(row.id ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    clientName: String(row.client_name ?? ''),
    service: String(row.service ?? ''),
    rating: Math.max(1, Math.min(5, Math.round(Number(row.rating ?? 5)))),
    comment: String(row.comment ?? ''),
    status,
  };
}

function isMissingTestimonialsTableError(
  error: { code?: string | null; message?: string | null } | null | undefined
): boolean {
  if (!error) return false;
  const code = String(error.code ?? '').toUpperCase();
  const message = String(error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    message.includes('does not exist') ||
    message.includes('schema cache') ||
    message.includes('could not find the table')
  );
}

export async function GET() {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      {
        fallback: true,
        error: 'Supabase no está configurado en el servidor.',
      },
      { status: 503 }
    );
  }

  const res = await admin
    .from('testimonials')
    .select('id, created_at, client_name, service, rating, comment, status')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(50);

  if (res.error) {
    if (isMissingTestimonialsTableError(res.error)) {
      return NextResponse.json(
        {
          testimonials: [],
          storageMode: 'supabase',
          tableUninitialized: true,
        },
        {
          headers: {
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    return NextResponse.json(
      { error: 'No se pudieron consultar los testimonios.' },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      testimonials: (res.data ?? []).map((row) =>
        mapRowToTestimonial(row as Record<string, unknown>)
      ),
      storageMode: 'supabase',
      tableUninitialized: false,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}

export async function POST(req: NextRequest) {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      {
        fallback: true,
        error: 'Supabase no está configurado en el servidor.',
      },
      { status: 503 }
    );
  }

  const ip = getClientIp(req);
  const rate = await checkSharedRateLimit(
    `public_testimonial:${ip}`,
    PUBLIC_TESTIMONIAL_MAX_REQUESTS,
    PUBLIC_TESTIMONIAL_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          'Has enviado varios testimonios en poco tiempo. Espera unos minutos antes de enviar otro.',
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(rate.retryAfterSeconds),
        },
      }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Cuerpo JSON inválido.' },
      { status: 400 }
    );
  }

  const clientName = sanitizeSingleLine(body.clientName, 80);
  if (Array.from(clientName).length < 2 || !HAS_ALNUM_RE.test(clientName)) {
    return NextResponse.json(
      { error: 'Ingresa tu nombre (mínimo 2 caracteres).' },
      { status: 400 }
    );
  }

  const service = sanitizeSingleLine(body.service, 140);
  if (!ALLOWED_TESTIMONIAL_SERVICES.has(service)) {
    return NextResponse.json(
      { error: 'Selecciona un servicio válido del catálogo.' },
      { status: 400 }
    );
  }

  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json(
      { error: 'La calificación debe ser entre 1 y 5 estrellas.' },
      { status: 400 }
    );
  }

  const comment = sanitizeMultiline(body.comment, 600);
  if (Array.from(comment).length < 10 || !HAS_ALNUM_RE.test(comment)) {
    return NextResponse.json(
      { error: 'Cuéntanos un poco más de tu experiencia (mínimo 10 caracteres).' },
      { status: 400 }
    );
  }

  // El estado siempre se fuerza a 'pending' en el servidor; nunca se confía en el cliente.
  const insertRes = await admin
    .from('testimonials')
    .insert({
      client_name: clientName,
      service,
      rating,
      comment,
      status: 'pending',
    })
    .select('id, created_at, client_name, service, rating, comment, status')
    .single();

  if (insertRes.error) {
    if (isMissingTestimonialsTableError(insertRes.error)) {
      return NextResponse.json(
        {
          error:
            'El envío de testimonios aún no está disponible porque el almacenamiento no ha sido inicializado.',
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { error: 'No se pudo registrar tu testimonio en este momento.' },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      testimonial: mapRowToTestimonial(
        insertRes.data as Record<string, unknown>
      ),
      message:
        '¡Gracias por tu comentario! Tu testimonio quedó pendiente de revisión por el administrador.',
    },
    { status: 201 }
  );
}
