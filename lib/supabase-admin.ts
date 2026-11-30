import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { normalizeSupabaseUrl } from '@/lib/supabase-client';

let cachedAdminClient: SupabaseClient | null = null;

export function isSupabaseAdminConfigured(): boolean {
  if (typeof window !== 'undefined') {
    return false;
  }
  const url = normalizeSupabaseUrl(
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  );
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  return url.length > 0 && serviceRoleKey.length > 0;
}

/**
 * Cliente privilegiado exclusivo del servidor.
 * Nunca debe importarse desde componentes cliente.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  if (typeof window !== 'undefined') {
    throw new Error(
      'getSupabaseAdminClient solo puede ejecutarse en rutas o módulos de servidor.'
    );
  }

  const url = normalizeSupabaseUrl(
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  );
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  if (!url || !serviceRoleKey) return null;

  if (!cachedAdminClient) {
    cachedAdminClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  return cachedAdminClient;
}
