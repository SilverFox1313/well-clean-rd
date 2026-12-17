import { getSantoDomingoNowParts } from '@/lib/quote-logic';
import { safeParseJson } from '@/lib/sanitize';
import {
  fetchPublicAvailabilityFromSupabase,
  isSupabaseClientConfigured,
} from '@/lib/supabase-client';
import type {
  AdminAppointmentFilter,
  AdminScheduleMetrics,
  AppointmentRecord,
  AppointmentStatus,
  AvailabilitySnapshot,
  CreateAppointmentInput,
  PaginatedAppointmentsPage,
  ScheduleAvailabilityProvider,
} from '@/types/wellclean';

const STORAGE_KEY_BLOCKED_SLOTS = 'wellclean_local_blocked_slots_v1';
const STORAGE_KEY_BLOCKED_DAYS = 'wellclean_local_holidays_v1';
const STORAGE_KEY_APPOINTMENTS = 'wellclean_local_appointments_v1';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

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
    input: CreateAppointmentInput
  ): AppointmentRecord {
    const current = readJsonArray<AppointmentRecord>(STORAGE_KEY_APPOINTMENTS);
    const blockedDays = readJsonArray<string>(STORAGE_KEY_BLOCKED_DAYS).filter(
      (id): id is string => typeof id === 'string'
    );
    const blockedSlots = this.getManualBlockedSlotsSync();

    if (input.status !== 'cancelada') {
      if (blockedDays.includes(input.dateIso)) {
        throw new AvailabilityConflictError(
          'Este día no está disponible para reservas. Selecciona otro día.',
          409
        );
      }

      if (input.timeSlotId) {
        if (blockedSlots.includes(input.timeSlotId)) {
          throw new AvailabilityConflictError(
            'Este horario está bloqueado. Por favor elige otro bloque.',
            409
          );
        }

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
    }

    const id = `apt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const created: AppointmentRecord = {
      id,
      createdAt: new Date().toISOString(),
      clientName: input.clientName,
      clientPhone: input.clientPhone,
      serviceId: input.serviceId,
      serviceName: input.serviceName,
      sizeLabel: input.sizeLabel,
      quantity: input.quantity,
      zoneId: input.zoneId,
      zoneName: input.zoneName,
      sectorOrAddress: input.sectorOrAddress,
      estimatedDisplay: input.estimatedDisplay,
      hasPetAddon: input.hasPetAddon,
      dateIso: input.dateIso,
      timeSlotId: input.timeSlotId,
      timeLabel: input.timeLabel,
      status: input.status,
      source: input.source,
      notes: input.notes,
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
    const target = current.find((a) => a.id === appointmentId);
    if (!target) {
      throw new AvailabilityConflictError('La cita no fue encontrada.', 404);
    }

    if (status !== 'cancelada' && target.status === 'cancelada') {
      const blockedDays = readJsonArray<string>(STORAGE_KEY_BLOCKED_DAYS).filter(
        (id): id is string => typeof id === 'string'
      );
      if (blockedDays.includes(target.dateIso)) {
        throw new AvailabilityConflictError(
          'No se puede reactivar esta cita porque el día está bloqueado.',
          409
        );
      }

      if (target.timeSlotId) {
        if (this.getManualBlockedSlotsSync().includes(target.timeSlotId)) {
          throw new AvailabilityConflictError(
            'No se puede reactivar esta cita porque el horario está bloqueado.',
            409
          );
        }

        const conflict = current.some(
          (a) =>
            a.id !== appointmentId &&
            a.timeSlotId === target.timeSlotId &&
            a.status !== 'cancelada'
        );
        if (conflict) {
          throw new AvailabilityConflictError(
            'No se puede reactivar esta cita porque otro cliente ya ocupó ese horario.',
            409
          );
        }
      }
    }

    const updated = current.map((a) =>
      a.id === appointmentId ? { ...a, status } : a
    );
    writeJsonArray(STORAGE_KEY_APPOINTMENTS, updated);
  }

  async getSnapshot(useAdminSession = false): Promise<AvailabilitySnapshot> {
    if (useAdminSession) {
      try {
        const res = await fetch('/api/admin/schedule', {
          credentials: 'same-origin',
          cache: 'no-store',
        });

        const data = await safeParseJson<
          Partial<AvailabilitySnapshot> & {
            fallback?: boolean;
            error?: string;
          }
        >(res);

        if (res.status === 503 && data?.fallback) {
          if (IS_PRODUCTION) {
            throw new AvailabilityConflictError(
              'El almacenamiento en Supabase no está disponible en producción.',
              503
            );
          }
          return this.getSnapshotSync();
        }

        if (!res.ok || !data) {
          throw new AvailabilityConflictError(
            data?.error ?? 'No se pudo cargar la agenda administrativa.',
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
        if (IS_PRODUCTION) {
          throw new AvailabilityConflictError(
            'Error de conexión al consultar la agenda administrativa.',
            503
          );
        }
        return this.getSnapshotSync();
      }
    }

    // Ruta pública vía API route (consulta Supabase en el servidor de forma segura)
    try {
      const res = await fetch('/api/appointments', {
        cache: 'no-store',
      });

      const data = await safeParseJson<
        Partial<AvailabilitySnapshot> & {
          fallback?: boolean;
          error?: string;
        }
      >(res);

      if (res.ok && data) {
        return {
          blockedDays: data.blockedDays ?? [],
          blockedSlots: data.blockedSlots ?? [],
          appointments: [],
          storageMode: 'supabase',
        };
      }

      if (res.status === 503 && data?.fallback) {
        if (isSupabaseClientConfigured()) {
          const publicData = await fetchPublicAvailabilityFromSupabase();
          if (publicData) {
            return {
              blockedDays: publicData.blockedDays,
              blockedSlots: publicData.blockedSlots,
              appointments: [],
              storageMode: 'supabase',
            };
          }
        }
        if (IS_PRODUCTION) {
          throw new AvailabilityConflictError(
            'No se pudo consultar la disponibilidad del servidor.',
            503
          );
        }
        return this.getSnapshotSync();
      }
    } catch (err) {
      if (err instanceof AvailabilityConflictError) throw err;
      // En desarrollo permite fallback si falla la red o el servidor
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
        if (IS_PRODUCTION) {
          throw new AvailabilityConflictError(
            'No se pudo consultar la disponibilidad en Supabase.',
            503
          );
        }
        return this.getSnapshotSync();
      }
    }

    if (IS_PRODUCTION) {
      throw new AvailabilityConflictError(
        'No se pudo consultar la disponibilidad del servidor.',
        503
      );
    }

    return this.getSnapshotSync();
  }

  async getAvailabilityForDate(dateIso: string): Promise<{
    blockedDays: string[];
    blockedSlots: string[];
    storageMode: 'supabase' | 'local';
  }> {
    try {
      const res = await fetch(
        `/api/appointments?date=${encodeURIComponent(dateIso)}`,
        { cache: 'no-store' }
      );
      const data = await safeParseJson<{
        blockedDays?: string[];
        blockedSlots?: string[];
        fallback?: boolean;
      }>(res);

      if (res.ok && data) {
        return {
          blockedDays: data.blockedDays ?? [],
          blockedSlots: data.blockedSlots ?? [],
          storageMode: 'supabase',
        };
      }

      if (res.status === 503 && data?.fallback) {
        if (IS_PRODUCTION && !isSupabaseClientConfigured()) {
          throw new AvailabilityConflictError(
            'No se pudo consultar la disponibilidad de la fecha seleccionada.',
            503
          );
        }
        const snap = await this.getSnapshot();
        return {
          blockedDays: snap.blockedDays,
          blockedSlots: snap.blockedSlots.filter((id) =>
            id.startsWith(dateIso)
          ),
          storageMode: snap.storageMode ?? 'local',
        };
      }
    } catch (err) {
      if (err instanceof AvailabilityConflictError) throw err;
    }

    if (IS_PRODUCTION) {
      throw new AvailabilityConflictError(
        'Error de conexión al consultar la disponibilidad de la fecha.',
        503
      );
    }

    const snap = this.getSnapshotSync();
    return {
      blockedDays: snap.blockedDays,
      blockedSlots: snap.blockedSlots.filter((id) => id.startsWith(dateIso)),
      storageMode: 'local',
    };
  }

  async getBlockedSlots(dateIso: string): Promise<string[]> {
    const availability = await this.getAvailabilityForDate(dateIso);
    return availability.blockedSlots;
  }

  async getBlockedDays(): Promise<string[]> {
    const { blockedDays } = await this.getSnapshot();
    return blockedDays;
  }

  async toggleSlotBlock(
    slotId: string,
    blocked: boolean,
    useAdminSession = false
  ): Promise<void> {
    if (useAdminSession) {
      const res = await fetch(
        blocked
          ? '/api/admin/schedule'
          : `/api/admin/schedule?type=slot&id=${encodeURIComponent(slotId)}`,
        {
          method: blocked ? 'POST' : 'DELETE',
          credentials: 'same-origin',
          headers: {
            'X-Requested-With': 'XMLHttpRequest',
            ...(blocked ? { 'Content-Type': 'application/json' } : {}),
          },
          ...(blocked
            ? { body: JSON.stringify({ type: 'block_slot', slotId }) }
            : {}),
        }
      );

      const data = await safeParseJson<{
        fallback?: boolean;
        error?: string;
      }>(res);

      if (res.status === 503 && data?.fallback) {
        if (IS_PRODUCTION) {
          throw new AvailabilityConflictError(
            data.error ?? 'Supabase no está disponible en producción.',
            503
          );
        }
        this.toggleLocalSlotBlock(slotId, blocked);
        return;
      }

      if (!res.ok || !data) {
        throw new AvailabilityConflictError(
          data?.error ?? 'No se pudo actualizar el horario.',
          res.status
        );
      }

      dispatchAvailabilityUpdated();
      return;
    }

    if (IS_PRODUCTION) {
      throw new AvailabilityConflictError(
        'Acción administrativa no permitida sin sesión autenticada.',
        401
      );
    }

    this.toggleLocalSlotBlock(slotId, blocked);
  }

  async toggleDayBlock(
    dateIso: string,
    blocked: boolean,
    useAdminSession = false
  ): Promise<void> {
    if (useAdminSession) {
      const res = await fetch(
        blocked
          ? '/api/admin/schedule'
          : `/api/admin/schedule?type=day&id=${encodeURIComponent(dateIso)}`,
        {
          method: blocked ? 'POST' : 'DELETE',
          credentials: 'same-origin',
          headers: {
            'X-Requested-With': 'XMLHttpRequest',
            ...(blocked ? { 'Content-Type': 'application/json' } : {}),
          },
          ...(blocked
            ? { body: JSON.stringify({ type: 'block_day', dateIso }) }
            : {}),
        }
      );

      const data = await safeParseJson<{
        fallback?: boolean;
        error?: string;
      }>(res);

      if (res.status === 503 && data?.fallback) {
        if (IS_PRODUCTION) {
          throw new AvailabilityConflictError(
            data.error ?? 'Supabase no está disponible en producción.',
            503
          );
        }
        this.toggleLocalDayBlock(dateIso, blocked);
        return;
      }

      if (!res.ok || !data) {
        throw new AvailabilityConflictError(
          data?.error ?? 'No se pudo actualizar el día.',
          res.status
        );
      }

      dispatchAvailabilityUpdated();
      return;
    }

    if (IS_PRODUCTION) {
      throw new AvailabilityConflictError(
        'Acción administrativa no permitida sin sesión autenticada.',
        401
      );
    }

    this.toggleLocalDayBlock(dateIso, blocked);
  }

  private getLocalAppointmentsPage(
    filter: AdminAppointmentFilter,
    page: number,
    pageSize: number,
    search = ''
  ): PaginatedAppointmentsPage {
    const snapshot = this.getSnapshotSync();
    const todayIso = getSantoDomingoNowParts(new Date()).dateIso;

    const allAppointments = snapshot.appointments;
    const metrics: AdminScheduleMetrics = {
      activeCount: allAppointments.filter((a) => a.status !== 'cancelada').length,
      todayCount: allAppointments.filter(
        (a) => a.dateIso === todayIso && a.status !== 'cancelada'
      ).length,
      pendingCount: allAppointments.filter((a) => a.status === 'pendiente').length,
      confirmedCount: allAppointments.filter((a) => a.status === 'confirmada')
        .length,
    };

    const sorted = [...allAppointments].sort((a, b) => {
      if (filter === 'todas') {
        const aTime = Date.parse(a.createdAt || '');
        const bTime = Date.parse(b.createdAt || '');
        const aValid = Number.isFinite(aTime);
        const bValid = Number.isFinite(bTime);
        if (aValid && bValid && bTime !== aTime) {
          return bTime - aTime;
        }
        if (aValid !== bValid) {
          return bValid ? 1 : -1;
        }
        const dateCmpDesc = b.dateIso.localeCompare(a.dateIso);
        if (dateCmpDesc !== 0) return dateCmpDesc;
        return (b.timeSlotId ?? '').localeCompare(a.timeSlotId ?? '');
      }

      const dateCmp = a.dateIso.localeCompare(b.dateIso);
      if (dateCmp !== 0) return dateCmp;
      return (a.timeSlotId ?? '').localeCompare(b.timeSlotId ?? '');
    });

    const filteredByTab =
      filter === 'hoy'
        ? sorted.filter((a) => a.dateIso === todayIso)
        : filter === 'proximas'
        ? sorted.filter(
            (a) => a.dateIso >= todayIso && a.status !== 'cancelada'
          )
        : sorted;

    const normalizedSearch = search.trim().toLowerCase();
    const filtered = normalizedSearch
      ? filteredByTab.filter((a) => {
          const haystacks = [
            a.clientName,
            a.clientPhone,
            a.serviceName,
            a.zoneName,
            a.notes,
          ];
          return haystacks.some((value) =>
            (value ?? '').toLowerCase().includes(normalizedSearch)
          );
        })
      : filteredByTab;

    const safeSize = Math.max(1, Math.min(50, Math.floor(pageSize)));
    const totalCount = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / safeSize));
    const safePage = Math.max(1, Math.min(Math.floor(page), totalPages));
    const start = (safePage - 1) * safeSize;

    return {
      appointments: filtered.slice(start, start + safeSize),
      totalCount,
      page: safePage,
      pageSize: safeSize,
      totalPages,
      filter,
      search: search.trim(),
      blockedDays: snapshot.blockedDays,
      manualBlockedSlots: snapshot.manualBlockedSlots ?? [],
      blockedSlots: snapshot.blockedSlots,
      metrics,
      storageMode: 'local',
    };
  }

  async getAdminAppointmentsPage(params: {
    filter: AdminAppointmentFilter;
    page?: number;
    pageSize?: number;
    search?: string;
  }): Promise<PaginatedAppointmentsPage> {
    const safePage =
      Number.isFinite(params.page) && (params.page ?? 1) >= 1
        ? Math.floor(params.page ?? 1)
        : 1;
    const safeSize =
      Number.isFinite(params.pageSize) && (params.pageSize ?? 10) >= 1
        ? Math.min(50, Math.floor(params.pageSize ?? 10))
        : 10;
    const trimmedSearch = (params.search ?? '').trim();

    try {
      const searchQuery = trimmedSearch
        ? `&search=${encodeURIComponent(trimmedSearch)}`
        : '';
      const url = `/api/admin/schedule?filter=${encodeURIComponent(
        params.filter
      )}&page=${safePage}&pageSize=${safeSize}${searchQuery}`;
      const res = await fetch(url, {
        credentials: 'same-origin',
        cache: 'no-store',
      });

      const data = await safeParseJson<
        Partial<PaginatedAppointmentsPage> & {
          fallback?: boolean;
          error?: string;
        }
      >(res);

      if (res.status === 503 && data?.fallback) {
        if (IS_PRODUCTION) {
          throw new AvailabilityConflictError(
            'El almacenamiento en Supabase no está disponible en producción.',
            503
          );
        }
        return this.getLocalAppointmentsPage(
          params.filter,
          safePage,
          safeSize,
          trimmedSearch
        );
      }

      if (!res.ok || !data) {
        throw new AvailabilityConflictError(
          data?.error ?? 'No se pudo cargar la página de citas.',
          res.status
        );
      }

      const totalCount = Number(data.totalCount ?? 0);
      const totalPages = Math.max(
        1,
        Number(data.totalPages ?? Math.ceil(totalCount / safeSize))
      );

      return {
        appointments: data.appointments ?? [],
        totalCount,
        page: Math.max(1, Math.min(Number(data.page ?? safePage), totalPages)),
        pageSize: Number(data.pageSize ?? safeSize),
        totalPages,
        filter: data.filter ?? params.filter,
        search: data.search ?? trimmedSearch,
        blockedDays: data.blockedDays ?? [],
        manualBlockedSlots: data.manualBlockedSlots ?? [],
        blockedSlots: data.blockedSlots ?? [],
        metrics: data.metrics ?? {
          activeCount: 0,
          todayCount: 0,
          pendingCount: 0,
          confirmedCount: 0,
        },
        storageMode: 'supabase',
      };
    } catch (err) {
      if (err instanceof AvailabilityConflictError) throw err;
      if (IS_PRODUCTION) {
        throw new AvailabilityConflictError(
          'Error de conexión al consultar las citas.',
          503
        );
      }
      return this.getLocalAppointmentsPage(
        params.filter,
        safePage,
        safeSize,
        trimmedSearch
      );
    }
  }

  async getAppointments(useAdminSession = false): Promise<AppointmentRecord[]> {
    const snapshot = await this.getSnapshot(useAdminSession);
    return snapshot.appointments.sort((a, b) => {
      const dateCmp = a.dateIso.localeCompare(b.dateIso);
      if (dateCmp !== 0) return dateCmp;
      return (a.timeSlotId ?? '').localeCompare(b.timeSlotId ?? '');
    });
  }

  async createAppointment(
    input: CreateAppointmentInput,
    useAdminSession = false
  ): Promise<AppointmentRecord> {
    if (useAdminSession) {
      const res = await fetch('/api/admin/schedule', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          type: 'create_appointment',
          ...input,
        }),
      });

      const data = await safeParseJson<{
        appointment?: AppointmentRecord;
        fallback?: boolean;
        error?: string;
      }>(res);

      if (res.status === 503 && data?.fallback) {
        if (IS_PRODUCTION) {
          throw new AvailabilityConflictError(
            data.error ?? 'Supabase no está disponible en producción.',
            503
          );
        }
        return this.createLocalAppointment(input);
      }

      if (!res.ok || !data?.appointment) {
        throw new AvailabilityConflictError(
          data?.error ?? 'No se pudo registrar la cita.',
          res.status
        );
      }

      dispatchAvailabilityUpdated();
      return data.appointment;
    }

    const res = await fetch('/api/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });

    const data = await safeParseJson<{
      appointment?: AppointmentRecord;
      fallback?: boolean;
      error?: string;
    }>(res);

    if (res.status === 503 && data?.fallback) {
      if (IS_PRODUCTION) {
        throw new AvailabilityConflictError(
          'El sistema de reservas no está disponible temporalmente. Por favor escríbenos por WhatsApp.',
          503
        );
      }
      return this.createLocalAppointment(input);
    }

    if (!res.ok || !data?.appointment) {
      throw new AvailabilityConflictError(
        data?.error ?? 'No se pudo registrar la solicitud.',
        res.status
      );
    }

    dispatchAvailabilityUpdated();
    return data.appointment;
  }

  async updateAppointmentStatus(
    appointmentId: string,
    status: AppointmentStatus,
    useAdminSession = false
  ): Promise<void> {
    if (useAdminSession) {
      const res = await fetch('/api/admin/schedule', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ appointmentId, status }),
      });

      const data = await safeParseJson<{
        fallback?: boolean;
        error?: string;
      }>(res);

      if (res.status === 503 && data?.fallback) {
        if (IS_PRODUCTION) {
          throw new AvailabilityConflictError(
            data.error ?? 'Supabase no está disponible en producción.',
            503
          );
        }
        this.updateLocalAppointmentStatus(appointmentId, status);
        return;
      }

      if (!res.ok || !data) {
        throw new AvailabilityConflictError(
          data?.error ?? 'No se pudo actualizar el estado.',
          res.status
        );
      }

      dispatchAvailabilityUpdated();
      return;
    }

    if (IS_PRODUCTION) {
      throw new AvailabilityConflictError(
        'Acción administrativa no permitida sin sesión autenticada.',
        401
      );
    }

    this.updateLocalAppointmentStatus(appointmentId, status);
  }
}

export const localAvailabilityService =
  new SupabaseWithLocalFallbackProvider();
