import { NextRequest, NextResponse } from 'next/server';
import {
  isAdminRequestAuthenticated,
  verifySameOriginMutation,
} from '@/lib/admin-auth-server';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import type { TestimonialRecord, TestimonialStatus } from '@/types/wellclean';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_TESTIMONIAL_STATUSES: TestimonialStatus[] = [
  'pending',
  'approved',
  'rejected',
];

function sanitizeSingleLine(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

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

export async function GET(req: NextRequest) {
  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: 'No autorizado. Inicia sesión nuevamente.' },
      { status: 401, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { fallback: true, error: 'Supabase no está configurado.' },
      { status: 503 }
    );
  }

  const res = await admin
    .from('testimonials')
    .select('id, created_at, client_name, service, rating, comment, status')
    .order('created_at', { ascending: false })
    .limit(200);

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
            'Cache-Control': 'no-store, private',
          },
        }
      );
    }

    return NextResponse.json(
      { error: 'No se pudieron consultar los testimonios en Supabase.' },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      testimonials: (res.data ?? []).map((row) =>
        mapRowToTestimonial(row as Record<string, unknown>)
      ),
      storageMode: 'supabase',
    },
    {
      headers: {
        'Cache-Control': 'no-store, private',
      },
    }
  );
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOriginMutation(req)) {
    return NextResponse.json(
      { error: 'Origen de solicitud no permitido.' },
      { status: 403 }
    );
  }

  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: 'No autorizado. Inicia sesión nuevamente.' },
      { status: 401, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { fallback: true, error: 'Supabase no está configurado.' },
      { status: 503 }
    );
  }

  let body: { testimonialId?: unknown; status?: unknown };
  try {
    body = (await req.json()) as { testimonialId?: unknown; status?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Cuerpo JSON inválido.' },
      { status: 400 }
    );
  }

  const testimonialId = sanitizeSingleLine(body.testimonialId, 64);
  const status = sanitizeSingleLine(body.status, 24) as TestimonialStatus;

  if (
    !UUID_RE.test(testimonialId) ||
    !VALID_TESTIMONIAL_STATUSES.includes(status)
  ) {
    return NextResponse.json(
      { error: 'Parámetros inválidos para actualizar el testimonio.' },
      { status: 400 }
    );
  }

  const updateRes = await admin
    .from('testimonials')
    .update({ status })
    .eq('id', testimonialId)
    .select('id, created_at, client_name, service, rating, comment, status')
    .maybeSingle();

  if (updateRes.error) {
    return NextResponse.json(
      { error: 'No se pudo actualizar el estado del testimonio.' },
      { status: 500 }
    );
  }

  if (!updateRes.data) {
    return NextResponse.json(
      { error: 'El testimonio solicitado no existe.' },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      testimonial: mapRowToTestimonial(
        updateRes.data as Record<string, unknown>
      ),
    },
    {
      headers: {
        'Cache-Control': 'no-store, private',
      },
    }
  );
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOriginMutation(req)) {
    return NextResponse.json(
      { error: 'Origen de solicitud no permitido.' },
      { status: 403 }
    );
  }

  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: 'No autorizado. Inicia sesión nuevamente.' },
      { status: 401, headers: { 'Cache-Control': 'no-store, private' } }
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { fallback: true, error: 'Supabase no está configurado.' },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  let rawId = searchParams.get('id');

  if (!rawId) {
    try {
      const body = (await req.json()) as {
        id?: unknown;
        testimonialId?: unknown;
      };
      rawId =
        typeof body.testimonialId === 'string'
          ? body.testimonialId
          : typeof body.id === 'string'
          ? body.id
          : null;
    } catch {
      rawId = null;
    }
  }

  const testimonialId = sanitizeSingleLine(rawId, 64);
  if (!UUID_RE.test(testimonialId)) {
    return NextResponse.json(
      { error: 'Identificador de testimonio inválido.' },
      { status: 400 }
    );
  }

  const delRes = await admin
    .from('testimonials')
    .delete()
    .eq('id', testimonialId)
    .select('id')
    .maybeSingle();

  if (delRes.error) {
    return NextResponse.json(
      { error: 'No se pudo eliminar el testimonio.' },
      { status: 500 }
    );
  }

  if (!delRes.data) {
    return NextResponse.json(
      { error: 'El testimonio no fue encontrado.' },
      { status: 404 }
    );
  }

  return NextResponse.json(
    { ok: true, id: testimonialId },
    {
      headers: {
        'Cache-Control': 'no-store, private',
      },
    }
  );
}
