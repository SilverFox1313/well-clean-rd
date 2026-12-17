import { NextRequest, NextResponse } from 'next/server';
import { COVERAGE_ZONES, SERVICES_CATALOG } from '@/data/wellclean-config';
import {
  isAdminRequestAuthenticated,
  verifySameOriginMutation,
} from '@/lib/admin-auth-server';
import { formatHour24To12, getSantoDomingoNowParts } from '@/lib/quote-logic';
import { sanitizeMultiline, sanitizeSingleLine } from '@/lib/sanitize';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import type {
  AdminAppointmentFilter,
  AdminScheduleMetrics,
  AppointmentRecord,
  AppointmentSource,
  AppointmentStatus,
  CarpetWashMode,
} from '@/types/wellclean';

const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLOT_ID_RE = /^(\d{4}-\d{2}-\d{2})_(\d{2}):00$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHONE_CHARS_RE = /^[+\d\s().-]{7,30}$/;
const DEFAULT_ADMIN_PAGE_SIZE = 10;
const MAX_ADMIN_PAGE_SIZE = 50;

const VALID_STATUSES: AppointmentStatus[] = [
  'pendiente',
  'confirmada',
  'cancelada',
];
const VALID_SOURCES: AppointmentSource[] = [
  'web',
  'whatsapp',
  'instagram',
  'otro',
];

function isValidOptionalPhone(phone: string): boolean {
  if (!phone) return true;
  if (!PHONE_CHARS_RE.test(phone)) return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function isValidCalendarDate(dateIso: string): {
  valid: boolean;
  weekday: number;
} {
  if (!DATE_ISO_RE.test(dateIso)) return { valid: false, weekday: -1 };
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const valid =
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d;
  return { valid, weekday: dt.getUTCDay() };
}

function mapRowToAppointment(row: Record<string, unknown>): AppointmentRecord {
  return {
    id: String(row.id ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    clientName: String(row.client_name ?? 'Cliente'),
    clientPhone: String(row.client_phone ?? ''),
    serviceId: String(row.service_id ?? ''),
    serviceName: String(row.service_name ?? ''),
    sizeLabel: String(row.size_label ?? ''),
    quantity: Number(row.quantity ?? 1),
    zoneId: String(row.zone_id ?? ''),
    zoneName: String(row.zone_name ?? ''),
    sectorOrAddress: String(row.sector_or_address ?? ''),
    estimatedDisplay: String(row.estimated_display ?? 'Cotización por confirmar'),
    hasPetAddon: Boolean(row.has_pet_addon),
    dateIso: String(row.date_iso ?? ''),
    timeSlotId:
      typeof row.time_slot_id === 'string' ? row.time_slot_id : null,
    timeLabel: typeof row.time_label === 'string' ? row.time_label : null,
    status: (row.status as AppointmentStatus) ?? 'pendiente',
    source: (row.source as AppointmentSource) ?? 'web',
    notes: String(row.notes ?? ''),
  };
}

function buildMetricsAndActiveSlots(
  rows: Array<{ date_iso?: unknown; time_slot_id?: unknown; status?: unknown }>,
  todayIso: string
): {
  metrics: AdminScheduleMetrics;
  activeAppointmentSlots: string[];
} {
  let activeCount = 0;
  let todayCount = 0;
  let pendingCount = 0;
  let confirmedCount = 0;
  const activeAppointmentSlots: string[] = [];

  for (const row of rows) {
    const status = String(row.status ?? 'pendiente');
    const dateIso = String(row.date_iso ?? '');
    const slotId =
      typeof row.time_slot_id === 'string' ? row.time_slot_id : '';

    if (status !== 'cancelada') {
      activeCount += 1;
      if (dateIso === todayIso) {
        todayCount += 1;
      }
      if (slotId) {
        activeAppointmentSlots.push(slotId);
      }
    }
    if (status === 'pendiente') {
      pendingCount += 1;
    } else if (status === 'confirmada') {
      confirmedCount += 1;
    }
  }

  return {
    metrics: {
      activeCount,
      todayCount,
      pendingCount,
      confirmedCount,
    },
    activeAppointmentSlots,
  };
}

function sanitizePostgrestIlikeTerm(raw: string | null): string {
  const cleaned = sanitizeSingleLine(raw, 80);
  return cleaned
    .replace(/[,()%_\\*"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

  const { searchParams } = new URL(req.url);
  const isPaginatedRequest =
    searchParams.has('page') ||
    searchParams.has('pageSize') ||
    searchParams.has('filter') ||
    searchParams.has('search');

  const rawPage = Number(searchParams.get('page'));
  const requestedPage =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const rawPageSize = Number(searchParams.get('pageSize'));
  const pageSize =
    Number.isFinite(rawPageSize) && rawPageSize >= 1
      ? Math.min(MAX_ADMIN_PAGE_SIZE, Math.floor(rawPageSize))
      : DEFAULT_ADMIN_PAGE_SIZE;

  const rawFilter = sanitizeSingleLine(searchParams.get('filter'), 16);
  const filter: AdminAppointmentFilter =
    rawFilter === 'hoy' || rawFilter === 'proximas' || rawFilter === 'todas'
      ? rawFilter
      : 'todas';

  const searchTerm = sanitizePostgrestIlikeTerm(searchParams.get('search'));

  const todayIso = getSantoDomingoNowParts(new Date()).dateIso;

  if (!isPaginatedRequest) {
    const [daysRes, slotsRes, apptsRes] = await Promise.all([
      admin.from('blocked_days').select('date_iso'),
      admin.from('blocked_slots').select('slot_id'),
      admin
        .from('appointments')
        .select('*')
        .order('date_iso', { ascending: true })
        .order('time_slot_id', { ascending: true }),
    ]);

    if (daysRes.error || slotsRes.error || apptsRes.error) {
      return NextResponse.json(
        { error: 'Error al consultar la agenda en Supabase.' },
        { status: 500 }
      );
    }

    const blockedDays = (daysRes.data ?? [])
      .map((r) => r.date_iso)
      .filter((v): v is string => typeof v === 'string');

    const manualBlockedSlots = (slotsRes.data ?? [])
      .map((r) => r.slot_id)
      .filter((v): v is string => typeof v === 'string');

    const appointments = (apptsRes.data ?? []).map((row) =>
      mapRowToAppointment(row as Record<string, unknown>)
    );

    const { metrics, activeAppointmentSlots } = buildMetricsAndActiveSlots(
      (apptsRes.data ?? []) as Array<{
        date_iso?: unknown;
        time_slot_id?: unknown;
        status?: unknown;
      }>,
      todayIso
    );

    const totalCount = appointments.length;

    return NextResponse.json(
      {
        blockedDays: Array.from(new Set(blockedDays)),
        manualBlockedSlots: Array.from(new Set(manualBlockedSlots)),
        blockedSlots: Array.from(
          new Set([...manualBlockedSlots, ...activeAppointmentSlots])
        ),
        appointments,
        totalCount,
        page: 1,
        pageSize: DEFAULT_ADMIN_PAGE_SIZE,
        totalPages: Math.max(1, Math.ceil(totalCount / DEFAULT_ADMIN_PAGE_SIZE)),
        filter: 'todas' as AdminAppointmentFilter,
        search: '',
        metrics,
      },
      {
        headers: {
          'Cache-Control': 'no-store, private',
        },
      }
    );
  }

  const buildFilteredQuery = (pageNum: number) => {
    let query = admin.from('appointments').select('*', { count: 'exact' });
    if (filter === 'hoy') {
      query = query.eq('date_iso', todayIso);
    } else if (filter === 'proximas') {
      query = query.gte('date_iso', todayIso).neq('status', 'cancelada');
    }

    if (searchTerm) {
      const pattern = `%${searchTerm}%`;
      query = query.or(
        `client_name.ilike.${pattern},client_phone.ilike.${pattern},service_name.ilike.${pattern},zone_name.ilike.${pattern},notes.ilike.${pattern}`
      );
    }

    if (filter === 'todas') {
      query = query
        .order('created_at', { ascending: false, nullsFirst: false })
        .order('date_iso', { ascending: false })
        .order('time_slot_id', { ascending: false, nullsFirst: false });
    } else {
      query = query
        .order('date_iso', { ascending: true })
        .order('time_slot_id', { ascending: true });
    }

    const from = (pageNum - 1) * pageSize;
    const to = from + pageSize - 1;
    return query.range(from, to);
  };

  const [daysRes, slotsRes, metaRes, pageRes] = await Promise.all([
    admin.from('blocked_days').select('date_iso'),
    admin.from('blocked_slots').select('slot_id'),
    admin.from('appointments').select('date_iso, time_slot_id, status'),
    buildFilteredQuery(requestedPage),
  ]);

  if (daysRes.error || slotsRes.error || metaRes.error || pageRes.error) {
    return NextResponse.json(
      { error: 'Error al consultar las citas en Supabase.' },
      { status: 500 }
    );
  }

  const totalCount = pageRes.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(requestedPage, totalPages);

  let finalRows = pageRes.data ?? [];
  if (totalCount > 0 && safePage !== requestedPage) {
    const clampedRes = await buildFilteredQuery(safePage);
    if (clampedRes.error) {
      return NextResponse.json(
        { error: 'Error al consultar la página solicitada.' },
        { status: 500 }
      );
    }
    finalRows = clampedRes.data ?? [];
  }

  const blockedDays = (daysRes.data ?? [])
    .map((r) => r.date_iso)
    .filter((v): v is string => typeof v === 'string');

  const manualBlockedSlots = (slotsRes.data ?? [])
    .map((r) => r.slot_id)
    .filter((v): v is string => typeof v === 'string');

  const { metrics, activeAppointmentSlots } = buildMetricsAndActiveSlots(
    (metaRes.data ?? []) as Array<{
      date_iso?: unknown;
      time_slot_id?: unknown;
      status?: unknown;
    }>,
    todayIso
  );

  const appointments = finalRows.map((row) =>
    mapRowToAppointment(row as Record<string, unknown>)
  );

  return NextResponse.json(
    {
      blockedDays: Array.from(new Set(blockedDays)),
      manualBlockedSlots: Array.from(new Set(manualBlockedSlots)),
      blockedSlots: Array.from(
        new Set([...manualBlockedSlots, ...activeAppointmentSlots])
      ),
      appointments,
      totalCount,
      page: safePage,
      pageSize,
      totalPages,
      filter,
      search: searchTerm,
      metrics,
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

  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json(
      { error: 'No autorizado. Inicia sesión nuevamente.' },
      { status: 401 }
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { fallback: true, error: 'Supabase no está configurado.' },
      { status: 503 }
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

  const actionType = sanitizeSingleLine(body.type, 40);

  if (actionType === 'block_day') {
    const dateIso = sanitizeSingleLine(body.dateIso, 16);
    const { valid, weekday } = isValidCalendarDate(dateIso);
    if (!valid || weekday === 0) {
      return NextResponse.json(
        { error: 'Fecha laboral inválida para bloqueo.' },
        { status: 400 }
      );
    }

    const res = await admin
      .from('blocked_days')
      .upsert({ date_iso: dateIso }, { onConflict: 'date_iso' });

    if (res.error) {
      return NextResponse.json(
        { error: 'No se pudo bloquear el día.' },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true });
  }

  if (actionType === 'block_slot') {
    const slotId = sanitizeSingleLine(body.slotId, 32);
    const match = SLOT_ID_RE.exec(slotId);
    const datePart = match?.[1] ?? '';
    const hour = match ? Number(match[2]) : -1;
    const { valid, weekday } = isValidCalendarDate(datePart);
    const maxHour = weekday === 6 ? 12 : 17;

    if (
      !match ||
      !valid ||
      weekday === 0 ||
      !Number.isInteger(hour) ||
      hour < 9 ||
      hour > maxHour
    ) {
      return NextResponse.json(
        { error: 'Identificador de horario inválido.' },
        { status: 400 }
      );
    }

    const res = await admin.from('blocked_slots').upsert(
      {
        slot_id: slotId,
        date_iso: datePart,
        time_24: `${match[2]}:00`,
      },
      { onConflict: 'slot_id' }
    );

    if (res.error) {
      return NextResponse.json(
        { error: 'No se pudo bloquear el horario.' },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true });
  }

  if (actionType === 'create_appointment') {
    const clientName = sanitizeSingleLine(body.clientName, 100);
    if (!clientName) {
      return NextResponse.json(
        { error: 'El nombre del cliente es obligatorio.' },
        { status: 400 }
      );
    }

    const clientPhone = sanitizeSingleLine(body.clientPhone, 30);
    if (!isValidOptionalPhone(clientPhone)) {
      return NextResponse.json(
        { error: 'El teléfono ingresado no tiene un formato válido.' },
        { status: 400 }
      );
    }

    const serviceId = sanitizeSingleLine(body.serviceId, 64);
    const service = SERVICES_CATALOG.find((s) => s.id === serviceId);
    if (!service) {
      return NextResponse.json(
        { error: 'Servicio inválido.' },
        { status: 400 }
      );
    }

    const zoneId = sanitizeSingleLine(body.zoneId, 64);
    const zone = COVERAGE_ZONES.find((z) => z.id === zoneId);
    if (!zone) {
      return NextResponse.json(
        { error: 'Zona inválida.' },
        { status: 400 }
      );
    }

    const dateIso = sanitizeSingleLine(body.dateIso, 16);
    const { valid: validDate, weekday } = isValidCalendarDate(dateIso);
    if (!validDate || weekday === 0) {
      return NextResponse.json(
        { error: 'Fecha laboral inválida.' },
        { status: 400 }
      );
    }

    const requestedSizeId = sanitizeSingleLine(body.sizeOptionId, 64);
    const requestedSizeLabel = sanitizeSingleLine(body.sizeLabel, 140);
    let matchedSizeOption = requestedSizeId
      ? service.sizeOptions.find((opt) => opt.id === requestedSizeId)
      : undefined;

    if (requestedSizeId && !matchedSizeOption) {
      return NextResponse.json(
        { error: 'La modalidad o tamaño seleccionado no corresponde al servicio.' },
        { status: 400 }
      );
    }

    if (!matchedSizeOption && requestedSizeLabel) {
      matchedSizeOption = service.sizeOptions.find(
        (opt) =>
          requestedSizeLabel === opt.label ||
          requestedSizeLabel.startsWith(`${opt.label} (`)
      );
    }

    const maxAllowedQty =
      matchedSizeOption?.maxQuantity ?? service.maxQuantity ?? 20;
    const quantity = Number(body.quantity ?? 1);
    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > maxAllowedQty
    ) {
      return NextResponse.json(
        { error: `Cantidad inválida (1–${maxAllowedQty}).` },
        { status: 400 }
      );
    }

    const hasCarpetModeField =
      body.carpetMode !== undefined &&
      body.carpetMode !== null &&
      body.carpetMode !== '';
    const rawCarpetMode = sanitizeSingleLine(body.carpetMode, 32);
    let carpetMode: CarpetWashMode | undefined;
    if (service.supportsCarpetMode && hasCarpetModeField) {
      if (
        rawCarpetMode !== 'profundo_retiro' &&
        rawCarpetMode !== 'mantenimiento_en_sitio'
      ) {
        return NextResponse.json(
          { error: 'Modalidad de alfombra inválida.' },
          { status: 400 }
        );
      }
      carpetMode = rawCarpetMode;
    } else if (!service.supportsCarpetMode && hasCarpetModeField) {
      return NextResponse.json(
        { error: 'La modalidad de alfombra no aplica para este servicio.' },
        { status: 400 }
      );
    }

    const rawSource = sanitizeSingleLine(body.source, 24) as AppointmentSource;
    const source: AppointmentSource = VALID_SOURCES.includes(rawSource)
      ? rawSource
      : 'whatsapp';

    const rawStatus = sanitizeSingleLine(body.status, 24) as AppointmentStatus;
    const status: AppointmentStatus = VALID_STATUSES.includes(rawStatus)
      ? rawStatus
      : 'confirmada';

    // Verificar que el día no esté bloqueado
    if (status !== 'cancelada') {
      const dayBlock = await admin
        .from('blocked_days')
        .select('date_iso')
        .eq('date_iso', dateIso)
        .maybeSingle();

      if (dayBlock.error) {
        return NextResponse.json(
          { error: 'No se pudo verificar la disponibilidad del día.' },
          { status: 500 }
        );
      }

      if (dayBlock.data) {
        return NextResponse.json(
          {
            code: 'DAY_BLOCKED',
            error: 'Ese día completo está bloqueado. Desbloquéalo antes de agendar.',
          },
          { status: 409 }
        );
      }
    }

    const rawSlotId = sanitizeSingleLine(body.timeSlotId, 32);
    let timeSlotId: string | null = null;
    let timeLabel: string | null = null;
    if (rawSlotId) {
      const match = SLOT_ID_RE.exec(rawSlotId);
      const hour = match ? Number(match[2]) : -1;
      const maxHour = weekday === 6 ? 12 : 17;
      if (!match || match[1] !== dateIso || hour < 9 || hour > maxHour) {
        return NextResponse.json(
          { error: 'El horario no corresponde a la jornada laboral de la fecha.' },
          { status: 400 }
        );
      }
      timeSlotId = rawSlotId;
      timeLabel = formatHour24To12(hour);

      if (status !== 'cancelada') {
        const [slotBlock, existingAppt] = await Promise.all([
          admin
            .from('blocked_slots')
            .select('slot_id')
            .eq('slot_id', timeSlotId)
            .maybeSingle(),
          admin
            .from('appointments')
            .select('id')
            .eq('time_slot_id', timeSlotId)
            .neq('status', 'cancelada')
            .limit(1)
            .maybeSingle(),
        ]);

        if (slotBlock.error || existingAppt.error) {
          return NextResponse.json(
            { error: 'No se pudo verificar la disponibilidad del horario.' },
            { status: 500 }
          );
        }

        if (slotBlock.data) {
          return NextResponse.json(
            {
              code: 'SLOT_BLOCKED',
              error: 'Ese horario está bloqueado manualmente. Libéralo primero o elige otro.',
            },
            { status: 409 }
          );
        }

        if (existingAppt.data) {
          return NextResponse.json(
            {
              code: 'SLOT_ALREADY_BOOKED',
              error: 'Ese horario ya tiene una cita activa registrada.',
            },
            { status: 409 }
          );
        }
      }
    }

    const baseSizeLabel =
      matchedSizeOption?.label ??
      (requestedSizeLabel || service.sizeOptions[0].label);
    const registeredSizeLabel =
      service.supportsCarpetMode && carpetMode
        ? `${baseSizeLabel} (${
            carpetMode === 'profundo_retiro'
              ? 'Profundo con retiro'
              : 'Mantenimiento en sitio'
          })`
        : requestedSizeLabel || baseSizeLabel;

    const insertRes = await admin
      .from('appointments')
      .insert({
        client_name: clientName,
        client_phone: clientPhone,
        service_id: service.id,
        service_name: service.name,
        size_label: registeredSizeLabel,
        quantity,
        zone_id: zone.id,
        zone_name: zone.name,
        sector_or_address: sanitizeSingleLine(body.sectorOrAddress, 160),
        estimated_display:
          sanitizeSingleLine(body.estimatedDisplay, 120) ||
          'Cotización por confirmar',
        has_pet_addon: service.supportsPetAddon && Boolean(body.hasPetAddon),
        date_iso: dateIso,
        time_slot_id: timeSlotId,
        time_label: timeLabel,
        status,
        source,
        notes: sanitizeMultiline(body.notes, 500),
      })
      .select('*')
      .single();

    if (insertRes.error) {
      if (insertRes.error.code === '23505') {
        return NextResponse.json(
          {
            code: 'SLOT_ALREADY_BOOKED',
            error: 'Ese horario ya tiene una cita activa registrada.',
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: 'No se pudo guardar la cita en Supabase.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        appointment: mapRowToAppointment(
          insertRes.data as Record<string, unknown>
        ),
      },
      { status: 201 }
    );
  }

  return NextResponse.json(
    { error: 'Acción no soportada.' },
    { status: 400 }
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
      { status: 401 }
    );
  }

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { fallback: true, error: 'Supabase no está configurado.' },
      { status: 503 }
    );
  }

  let body: { appointmentId?: unknown; status?: unknown };
  try {
    body = (await req.json()) as { appointmentId?: unknown; status?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Cuerpo JSON inválido.' },
      { status: 400 }
    );
  }

  const appointmentId = sanitizeSingleLine(body.appointmentId, 64);
  const status = sanitizeSingleLine(body.status, 24) as AppointmentStatus;

  if (!UUID_RE.test(appointmentId) || !VALID_STATUSES.includes(status)) {
    return NextResponse.json(
      { error: 'Parámetros inválidos para actualizar la cita.' },
      { status: 400 }
    );
  }

  const currentApptRes = await admin
    .from('appointments')
    .select('id, date_iso, time_slot_id, status')
    .eq('id', appointmentId)
    .maybeSingle();

  if (currentApptRes.error) {
    return NextResponse.json(
      { error: 'No se pudo consultar la cita solicitada.' },
      { status: 500 }
    );
  }

  if (!currentApptRes.data) {
    return NextResponse.json(
      { error: 'La cita no fue encontrada.' },
      { status: 404 }
    );
  }

  const wasCancelled = currentApptRes.data.status === 'cancelada';
  const currentDateIso =
    typeof currentApptRes.data.date_iso === 'string'
      ? currentApptRes.data.date_iso
      : '';
  const currentSlotId =
    typeof currentApptRes.data.time_slot_id === 'string'
      ? currentApptRes.data.time_slot_id
      : '';

  if (status !== 'cancelada' && wasCancelled) {
    if (currentDateIso) {
      const dayBlockRes = await admin
        .from('blocked_days')
        .select('date_iso')
        .eq('date_iso', currentDateIso)
        .maybeSingle();

      if (dayBlockRes.error) {
        return NextResponse.json(
          { error: 'No se pudo validar el estado del día.' },
          { status: 500 }
        );
      }

      if (dayBlockRes.data) {
        return NextResponse.json(
          {
            code: 'DAY_BLOCKED',
            error:
              'No se puede reactivar esta cita porque ese día fue bloqueado por completo.',
          },
          { status: 409 }
        );
      }
    }

    if (currentSlotId) {
      const [slotBlockRes, conflictRes] = await Promise.all([
        admin
          .from('blocked_slots')
          .select('slot_id')
          .eq('slot_id', currentSlotId)
          .maybeSingle(),
        admin
          .from('appointments')
          .select('id')
          .eq('time_slot_id', currentSlotId)
          .neq('id', appointmentId)
          .neq('status', 'cancelada')
          .limit(1)
          .maybeSingle(),
      ]);

      if (slotBlockRes.error || conflictRes.error) {
        return NextResponse.json(
          { error: 'No se pudo validar el horario de la cita.' },
          { status: 500 }
        );
      }

      if (slotBlockRes.data) {
        return NextResponse.json(
          {
            code: 'SLOT_BLOCKED',
            error:
              'No se puede reactivar esta cita porque ese horario está bloqueado manualmente.',
          },
          { status: 409 }
        );
      }

      if (conflictRes.data) {
        return NextResponse.json(
          {
            code: 'SLOT_ALREADY_BOOKED',
            error:
              'No se puede reactivar esta cita porque otro cliente ya ocupó ese horario.',
          },
          { status: 409 }
        );
      }
    }
  }

  const updateRes = await admin
    .from('appointments')
    .update({ status })
    .eq('id', appointmentId)
    .select('*')
    .single();

  if (updateRes.error) {
    if (updateRes.error.code === '23505') {
      return NextResponse.json(
        {
          code: 'SLOT_ALREADY_BOOKED',
          error:
            'No se puede reactivar esta cita porque otro cliente ya ocupó ese horario.',
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: 'No se pudo actualizar el estado de la cita.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    appointment: mapRowToAppointment(updateRes.data as Record<string, unknown>),
  });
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
      { status: 401 }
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
  const type = sanitizeSingleLine(searchParams.get('type'), 16);
  const id = sanitizeSingleLine(searchParams.get('id'), 32);

  if (type === 'day' && isValidCalendarDate(id).valid) {
    const res = await admin.from('blocked_days').delete().eq('date_iso', id);
    if (res.error) {
      return NextResponse.json(
        { error: 'No se pudo desbloquear el día.' },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true });
  }

  if (type === 'slot') {
    const match = SLOT_ID_RE.exec(id);
    if (match && isValidCalendarDate(match[1]).valid) {
      const res = await admin.from('blocked_slots').delete().eq('slot_id', id);
      if (res.error) {
        return NextResponse.json(
          { error: 'No se pudo desbloquear el horario.' },
          { status: 500 }
        );
      }
      return NextResponse.json({ ok: true });
    }
  }

  return NextResponse.json(
    { error: 'Parámetros inválidos para eliminar bloqueo.' },
    { status: 400 }
  );
}
