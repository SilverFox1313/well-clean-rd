import {
  fetchPublicAvailabilityFromSupabase,
  isSupabaseClientConfigured,
} from '@/lib/supabase-client';
import type {
  AppointmentRecord,
  AppointmentStatus,
  AvailabilitySnapshot,
  ScheduleAvailabilityProvider,
} from '@/types/wellclean';

const STORAGE_KEY_BLOCKED_SLOTS = 'wellclean_local_blocked_slots_v1';
const STORAGE_KEY_BLOCKED_DAYS = 'wellclean_local_holidays_v1';
const STORAGE_KEY_APPOINTMENTS = 'wellclean_local_appointments_v1';

export const AVAILABILITY_UPDATED_EVENT = 'wellclean:availability-updated';

function readJsonArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(key: string, value: T[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent(AVAILABILITY_UPDATED_EVENT));
  } catch {
    // Ignorar errores en modo privado/restringido
  }
}

function dispatchAvailabilityUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AVAILABILITY_UPDATED_EVENT));
  }
}

export class AvailabilityConflictError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 409) {
    super(message);
    this.name = 'AvailabilityConflictError';
    this.statusCode = statusCode;
  }
}

/**
 * Proveedor unificado de disponibilidad y citas:
 * - Usa Supabase (cliente público para lectura + rutas API seguras para escrituras y /admin)
 *   cuando las variables de entorno están configuradas.
 * - Mantiene fallback automático a localStorage si las variables de Supabase aún no están presentes.
 */
export class SupabaseWithLocalFallbackProvider
  implements ScheduleAvailabilityProvider
{
  getSnapshotSync(): AvailabilitySnapshot {
    const manualBlockedSlots = readJsonArray<string>(
      STORAGE_KEY_BLOCKED_SLOTS
    ).filter((id): id is string => typeof id === 'string');

    const blockedDays = readJsonArray<string>(STORAGE_KEY_BLOCKED_DAYS).filter(
      (id): id is string => typeof id === 'string'
    );

    const appointments = readJsonArray<AppointmentRecord>(
      STORAGE_KEY_APPOINTMENTS
    );

    const activeAppointmentSlots = appointments
      .filter((a) => a.status !== 'cancelada' && Boolean(a.timeSlotId))
      .map((a) => a.timeSlotId as string);

    const combinedBlockedSlots = Array.from(
      new Set([...manualBlockedSlots, ...activeAppointmentSlots])
    );

    return {
      blockedSlots: combinedBlockedSlots,
      manualBlockedSlots,
      blockedDays,
      appointments,
      storageMode: 'local',
    };
  }

  getManualBlockedSlotsSync(): string[] {
    return readJsonArray<string>(STORAGE_KEY_BLOCKED_SLOTS).filter(
      (id): id is string => typeof id === 'string'
    );
  }

  private createLocalAppointment(
    input: Omit<AppointmentRecord, 'id' | 'createdAt'>
  ): AppointmentRecord {
    const current = readJsonArray<AppointmentRecord>(STORAGE_KEY_APPOINTMENTS);

    if (input.timeSlotId && input.status !== 'cancelada') {
      const alreadyBooked = current.some(
        (a) => a.timeSlotId === input.timeSlotId && a.status !== 'cancelada'
      );
      if (alreadyBooked) {
        throw new AvailabilityConflictError(
          'Este horario acaba de ser ocupado. Por favor selecciona otro bloque disponible.',
          409
        );
      }
    }

    const id = `apt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const created: AppointmentRecord = {
      ...input,
      id,
      createdAt: new Date().toISOString(),
    };

    writeJsonArray(STORAGE_KEY_APPOINTMENTS, [created, ...current]);
    return created;
  }

  private toggleLocalSlotBlock(slotId: string, blocked: boolean): void {
    const current = this.getManualBlockedSlotsSync();
    const next = blocked
      ? Array.from(new Set([...current, slotId]))
      : current.filter((id) => id !== slotId);
    writeJsonArray(STORAGE_KEY_BLOCKED_SLOTS, next);
  }

  private toggleLocalDayBlock(dateIso: string, blocked: boolean): void {
    const current = readJsonArray<string>(STORAGE_KEY_BLOCKED_DAYS).filter(
      (id): id is string => typeof id === 'string'
    );
    const next = blocked
      ? Array.from(new Set([...current, dateIso]))
      : current.filter((d) => d !== dateIso);
    writeJsonArray(STORAGE_KEY_BLOCKED_DAYS, next);
  }

  private updateLocalAppointmentStatus(
    appointmentId: string,
    status: AppointmentStatus
  ): void {
    const current = readJsonArray<AppointmentRecord>(STORAGE_KEY_APPOINTMENTS);
    const updated = current.map((a) =>
      a.id === appointmentId ? { ...a, status } : a
    );
    writeJsonArray(STORAGE_KEY_APPOINTMENTS, updated);
  }

  async getSnapshot(adminToken?: string): Promise<AvailabilitySnapshot> {
    if (adminToken) {
      try {
        const res = await fetch('/api/admin/schedule', {
          headers: {
            Authorization: `Bearer ${adminToken}`,
          },
          cache: 'no-store',
        });

        const data = (await res.json()) as Partial<AvailabilitySnapshot> & {
          fallback?: boolean;
          error?: string;
        };

        if (res.status === 503 && data.fallback) {
          return this.getSnapshotSync();
        }

        if (!res.ok) {
          throw new AvailabilityConflictError(
            data.error ?? 'No se pudo cargar la agenda administrativa.',
            res.status
          );
        }

        return {
          blockedDays: data.blockedDays ?? [],
          manualBlockedSlots: data.manualBlockedSlots ?? [],
          blockedSlots: data.blockedSlots ?? [],
          appointments: data.appointments ?? [],
          storageMode: 'supabase',
        };
      } catch (err) {
        if (err instanceof AvailabilityConflictError) throw err;
        return this.getSnapshotSync();
      }
    }

    if (isSupabaseClientConfigured()) {
      try {
        const publicData = await fetchPublicAvailabilityFromSupabase();
        if (publicData) {
          return {
            blockedDays: publicData.blockedDays,
            blockedSlots: publicData.blockedSlots,
            appointments: [],
            storageMode: 'supabase',
          };
        }
      } catch {
        // Fallback limpio si Supabase no responde o aún faltan tablas/RPC
        return this.getSnapshotSync();
      }
    }

    return this.getSnapshotSync();
  }

  async getBlockedSlots(dateIso: string): Promise<string[]> {
    const { blockedSlots } = await this.getSnapshot();
    return blockedSlots.filter((id) => id.startsWith(dateIso));
  }

  async getBlockedDays(): Promise<string[]> {
    const { blockedDays } = await this.getSnapshot();
    return blockedDays;
  }

  async toggleSlotBlock(
    slotId: string,
    blocked: boolean,
    adminToken?: string
  ): Promise<void> {
    if (adminToken) {
      const res = await fetch(
        blocked
          ? '/api/admin/schedule'
          : `/api/admin/schedule?type=slot&id=${encodeURIComponent(slotId)}`,
        {
          method: blocked ? 'POST' : 'DELETE',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            ...(blocked ? { 'Content-Type': 'application/json' } : {}),
          },
          ...(blocked
            ? { body: JSON.stringify({ type: 'block_slot', slotId }) }
            : {}),
        }
      );

      const data = (await res.json()) as {
        fallback?: boolean;
        error?: string;
      };

      if (res.status === 503 && data.fallback) {
        this.toggleLocalSlotBlock(slotId, blocked);
        return;
      }

      if (!res.ok) {
        throw new AvailabilityConflictError(
          data.error ?? 'No se pudo actualizar el horario.',
          res.status
        );
      }

      dispatchAvailabilityUpdated();
      return;
    }

    this.toggleLocalSlotBlock(slotId, blocked);
  }

  async toggleDayBlock(
    dateIso: string,
    blocked: boolean,
    adminToken?: string
  ): Promise<void> {
    if (adminToken) {
      const res = await fetch(
        blocked
          ? '/api/admin/schedule'
          : `/api/admin/schedule?type=day&id=${encodeURIComponent(dateIso)}`,
        {
          method: blocked ? 'POST' : 'DELETE',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            ...(blocked ? { 'Content-Type': 'application/json' } : {}),
          },
          ...(blocked
            ? { body: JSON.stringify({ type: 'block_day', dateIso }) }
            : {}),
        }
      );

      const data = (await res.json()) as {
        fallback?: boolean;
        error?: string;
      };

      if (res.status === 503 && data.fallback) {
        this.toggleLocalDayBlock(dateIso, blocked);
        return;
      }

      if (!res.ok) {
        throw new AvailabilityConflictError(
          data.error ?? 'No se pudo actualizar el día.',
          res.status
        );
      }

      dispatchAvailabilityUpdated();
      return;
    }

    this.toggleLocalDayBlock(dateIso, blocked);
  }

  async getAppointments(adminToken?: string): Promise<AppointmentRecord[]> {
    const snapshot = await this.getSnapshot(adminToken);
    return snapshot.appointments.sort((a, b) => {
      const dateCmp = a.dateIso.localeCompare(b.dateIso);
      if (dateCmp !== 0) return dateCmp;
      return (a.timeSlotId ?? '').localeCompare(b.timeSlotId ?? '');
    });
  }

  async createAppointment(
    input: Omit<AppointmentRecord, 'id' | 'createdAt'>,
    adminToken?: string
  ): Promise<AppointmentRecord> {
    // Ruta administrativa autenticada
    if (adminToken) {
      const res = await fetch('/api/admin/schedule', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          type: 'create_appointment',
          ...input,
        }),
      });

      const data = (await res.json()) as {
        appointment?: AppointmentRecord;
        fallback?: boolean;
        error?: string;
      };

      if (res.status === 503 && data.fallback) {
        return this.createLocalAppointment(input);
      }

      if (!res.ok || !data.appointment) {
        throw new AvailabilityConflictError(
          data.error ?? 'No se pudo registrar la cita.',
          res.status
        );
      }

      dispatchAvailabilityUpdated();
      return data.appointment;
    }

    // Ruta pública: POST /api/appointments cuando Supabase está configurado
    if (isSupabaseClientConfigured()) {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });

      const data = (await res.json()) as {
        appointment?: AppointmentRecord;
        fallback?: boolean;
        error?: string;
      };

      if (res.status === 503 && data.fallback) {
        return this.createLocalAppointment(input);
      }

      if (!res.ok || !data.appointment) {
        throw new AvailabilityConflictError(
          data.error ?? 'No se pudo registrar la solicitud.',
          res.status
        );
      }

      dispatchAvailabilityUpdated();
      return data.appointment;
    }

    return this.createLocalAppointment(input);
  }

  async updateAppointmentStatus(
    appointmentId: string,
    status: AppointmentStatus,
    adminToken?: string
  ): Promise<void> {
    if (adminToken) {
      const res = await fetch('/api/admin/schedule', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ appointmentId, status }),
      });

      const data = (await res.json()) as {
        fallback?: boolean;
        error?: string;
      };

      if (res.status === 503 && data.fallback) {
        this.updateLocalAppointmentStatus(appointmentId, status);
        return;
      }

      if (!res.ok) {
        throw new AvailabilityConflictError(
          data.error ?? 'No se pudo actualizar el estado.',
          res.status
        );
      }

      dispatchAvailabilityUpdated();
      return;
    }

    this.updateLocalAppointmentStatus(appointmentId, status);
  }
}

export const localAvailabilityService =
  new SupabaseWithLocalFallbackProvider();
