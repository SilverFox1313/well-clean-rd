import { safeParseJson } from '@/lib/sanitize';
import {
  getSupabasePublicClient,
  isSupabaseClientConfigured,
} from '@/lib/supabase-client';
import type {
  CreateTestimonialInput,
  TestimonialRecord,
  TestimonialStatus,
} from '@/types/wellclean';

const STORAGE_KEY_TESTIMONIALS = 'wellclean_local_testimonials_v1';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export const TESTIMONIALS_UPDATED_EVENT = 'wellclean:testimonials-updated';

export class TestimonialServiceError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'TestimonialServiceError';
    this.statusCode = statusCode;
  }
}

function readLocalTestimonials(): TestimonialRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_TESTIMONIALS);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TestimonialRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalTestimonials(items: TestimonialRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY_TESTIMONIALS, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(TESTIMONIALS_UPDATED_EVENT));
  } catch {
    // Ignorar errores en modo privado/restringido
  }
}

function dispatchTestimonialsUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TESTIMONIALS_UPDATED_EVENT));
  }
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

async function fetchPublicApprovedFromSupabase(): Promise<{
  testimonials: TestimonialRecord[];
  tableUninitialized: boolean;
} | null> {
  const client = getSupabasePublicClient();
  if (!client) return null;

  const res = await client
    .from('testimonials')
    .select('id, created_at, client_name, service, rating, comment, status')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(50);

  if (res.error) {
    if (isMissingTestimonialsTableError(res.error)) {
      return { testimonials: [], tableUninitialized: true };
    }
    throw new TestimonialServiceError(
      'No se pudieron cargar los testimonios en este momento.',
      500
    );
  }

  return {
    testimonials: (res.data ?? []).map((row) => ({
      id: String(row.id ?? ''),
      createdAt: String(row.created_at ?? new Date().toISOString()),
      clientName: String(row.client_name ?? ''),
      service: String(row.service ?? ''),
      rating: Math.max(1, Math.min(5, Math.round(Number(row.rating ?? 5)))),
      comment: String(row.comment ?? ''),
      status: 'approved' as const,
    })),
    tableUninitialized: false,
  };
}

export async function getPublicApprovedTestimonials(): Promise<{
  testimonials: TestimonialRecord[];
  storageMode: 'supabase' | 'local';
  tableUninitialized?: boolean;
}> {
  try {
    const res = await fetch('/api/testimonials', { cache: 'no-store' });
    const data = await safeParseJson<{
      testimonials?: TestimonialRecord[];
      tableUninitialized?: boolean;
      fallback?: boolean;
      error?: string;
    }>(res);

    if (res.ok && data) {
      return {
        testimonials: data.testimonials ?? [],
        storageMode: 'supabase',
        tableUninitialized: Boolean(data.tableUninitialized),
      };
    }

    if (res.status === 503 && data?.fallback) {
      if (isSupabaseClientConfigured()) {
        const direct = await fetchPublicApprovedFromSupabase();
        if (direct) {
          return {
            testimonials: direct.testimonials,
            storageMode: 'supabase',
            tableUninitialized: direct.tableUninitialized,
          };
        }
      }
      if (IS_PRODUCTION) {
        throw new TestimonialServiceError(
          'Los testimonios no están disponibles temporalmente.',
          503
        );
      }
      const localApproved = readLocalTestimonials()
        .filter((t) => t.status === 'approved')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return {
        testimonials: localApproved,
        storageMode: 'local',
        tableUninitialized: false,
      };
    }

    throw new TestimonialServiceError(
      data?.error ?? 'No se pudieron cargar los testimonios.',
      res.status
    );
  } catch (err) {
    if (err instanceof TestimonialServiceError) throw err;
    if (IS_PRODUCTION) {
      throw new TestimonialServiceError(
        'Error de conexión al cargar testimonios.',
        503
      );
    }
    const localApproved = readLocalTestimonials()
      .filter((t) => t.status === 'approved')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return {
      testimonials: localApproved,
      storageMode: 'local',
      tableUninitialized: false,
    };
  }
}

export async function submitPublicTestimonial(
  input: CreateTestimonialInput
): Promise<{ testimonial: TestimonialRecord; message: string }> {
  const res = await fetch('/api/testimonials', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const data = await safeParseJson<{
    testimonial?: TestimonialRecord;
    message?: string;
    fallback?: boolean;
    error?: string;
  }>(res);

  if (res.status === 503 && data?.fallback) {
    if (IS_PRODUCTION) {
      throw new TestimonialServiceError(
        'El envío de testimonios no está disponible temporalmente en producción.',
        503
      );
    }

    const created: TestimonialRecord = {
      id: `tst_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      clientName: input.clientName.trim(),
      service: input.service.trim(),
      rating: Math.max(1, Math.min(5, Math.round(input.rating))),
      comment: input.comment.trim(),
      status: 'pending',
    };
    writeLocalTestimonials([created, ...readLocalTestimonials()]);
    return {
      testimonial: created,
      message:
        '¡Gracias por compartir tu experiencia! Tu testimonio quedó pendiente de revisión por el administrador.',
    };
  }

  if (!res.ok || !data?.testimonial) {
    throw new TestimonialServiceError(
      data?.error ?? 'No se pudo enviar tu testimonio.',
      res.status
    );
  }

  dispatchTestimonialsUpdated();
  return {
    testimonial: data.testimonial,
    message:
      data.message ??
      '¡Gracias por compartir tu experiencia! Tu testimonio quedó pendiente de revisión por el administrador.',
  };
}

export async function getAdminTestimonials(): Promise<{
  testimonials: TestimonialRecord[];
  storageMode: 'supabase' | 'local';
  tableUninitialized?: boolean;
}> {
  const res = await fetch('/api/admin/testimonials', {
    credentials: 'same-origin',
    cache: 'no-store',
  });

  const data = await safeParseJson<{
    testimonials?: TestimonialRecord[];
    tableUninitialized?: boolean;
    fallback?: boolean;
    error?: string;
  }>(res);

  if (res.status === 503 && data?.fallback) {
    if (IS_PRODUCTION) {
      throw new TestimonialServiceError(
        data.error ?? 'El almacenamiento en Supabase no está disponible.',
        503
      );
    }
    return {
      testimonials: readLocalTestimonials().sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      ),
      storageMode: 'local',
      tableUninitialized: false,
    };
  }

  if (!res.ok || !data) {
    throw new TestimonialServiceError(
      data?.error ?? 'No se pudieron cargar los testimonios.',
      res.status
    );
  }

  return {
    testimonials: data.testimonials ?? [],
    storageMode: 'supabase',
    tableUninitialized: Boolean(data.tableUninitialized),
  };
}

export async function updateAdminTestimonialStatus(
  testimonialId: string,
  status: TestimonialStatus
): Promise<TestimonialRecord> {
  const res = await fetch('/api/admin/testimonials', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({ testimonialId, status }),
  });

  const data = await safeParseJson<{
    testimonial?: TestimonialRecord;
    fallback?: boolean;
    error?: string;
  }>(res);

  if (res.status === 503 && data?.fallback) {
    if (IS_PRODUCTION) {
      throw new TestimonialServiceError(
        data.error ?? 'El almacenamiento en Supabase no está disponible.',
        503
      );
    }
    const current = readLocalTestimonials();
    const target = current.find((t) => t.id === testimonialId);
    if (!target) {
      throw new TestimonialServiceError('Testimonio no encontrado.', 404);
    }
    const updatedItem: TestimonialRecord = { ...target, status };
    writeLocalTestimonials(
      current.map((t) => (t.id === testimonialId ? updatedItem : t))
    );
    return updatedItem;
  }

  if (!res.ok || !data?.testimonial) {
    throw new TestimonialServiceError(
      data?.error ?? 'No se pudo actualizar el estado del testimonio.',
      res.status
    );
  }

  dispatchTestimonialsUpdated();
  return data.testimonial;
}

export async function deleteAdminTestimonial(
  testimonialId: string
): Promise<void> {
  const res = await fetch(
    `/api/admin/testimonials?id=${encodeURIComponent(testimonialId)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
    }
  );

  const data = await safeParseJson<{
    ok?: boolean;
    fallback?: boolean;
    error?: string;
  }>(res);

  if (res.status === 503 && data?.fallback) {
    if (IS_PRODUCTION) {
      throw new TestimonialServiceError(
        data.error ?? 'El almacenamiento en Supabase no está disponible.',
        503
      );
    }
    const current = readLocalTestimonials();
    writeLocalTestimonials(current.filter((t) => t.id !== testimonialId));
    return;
  }

  if (!res.ok || !data) {
    throw new TestimonialServiceError(
      data?.error ?? 'No se pudo eliminar el testimonio.',
      res.status
    );
  }

  dispatchTestimonialsUpdated();
}
