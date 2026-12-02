import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Normaliza la URL base de Supabase incluso si se configuró con `/rest/v1/`.
 */
export function normalizeSupabaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return '';
  return trimmed.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
}

const publicUrl = normalizeSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
const publicAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

let cachedPublicClient: SupabaseClient | null = null;

export function isSupabaseClientConfigured(): boolean {
  return publicUrl.length > 0 && publicAnonKey.length > 0;
}

export function getSupabasePublicClient(): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) return null;
  if (!cachedPublicClient) {
    cachedPublicClient = createClient(publicUrl, publicAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedPublicClient;
}

function extractSlotIdsFromRpc(data: unknown): string[] {
  if (!Array.isArray(data)) return [];
  const results: string[] = [];
  for (const item of data) {
    if (typeof item === 'string') {
      results.push(item);
    } else if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      const candidate =
        record.slot_id ?? record.time_slot_id ?? record.id ?? record.slot;
      if (typeof candidate === 'string') {
        results.push(candidate);
      }
    }
  }
  return results;
}

/**
 * Lee la disponibilidad pública desde Supabase usando únicamente la clave pública:
 * - `blocked_days`
 * - `blocked_slots`
 * - RPC `get_booked_slot_ids()`
 */
export async function fetchPublicAvailabilityFromSupabase(): Promise<{
  blockedDays: string[];
  blockedSlots: string[];
} | null> {
  const client = getSupabasePublicClient();
  if (!client) return null;

  const [daysRes, slotsRes, rpcRes] = await Promise.all([
    client.from('blocked_days').select('date_iso'),
    client.from('blocked_slots').select('slot_id'),
    client.rpc('get_booked_slot_ids'),
  ]);

  if (daysRes.error || slotsRes.error || rpcRes.error) {
    throw new Error(
      daysRes.error?.message ??
        slotsRes.error?.message ??
        rpcRes.error?.message ??
        'No se pudo leer la disponibilidad desde Supabase.'
    );
  }

  const blockedDays = (daysRes.data ?? [])
    .map((row) => row.date_iso)
    .filter((v): v is string => typeof v === 'string');

  const manualBlockedSlots = (slotsRes.data ?? [])
    .map((row) => row.slot_id)
    .filter((v): v is string => typeof v === 'string');

  const bookedSlots = extractSlotIdsFromRpc(rpcRes.data);

  return {
    blockedDays: Array.from(new Set(blockedDays)),
    blockedSlots: Array.from(new Set([...manualBlockedSlots, ...bookedSlots])),
  };
}
