import { NextRequest, NextResponse } from 'next/server';
import {
  BUSINESS_INFO,
  COVERAGE_ZONES,
  SERVICES_CATALOG,
} from '@/data/wellclean-config';
import { checkSharedRateLimit, getClientIp } from '@/lib/admin-auth-server';
import { notifyOwnerNewAppointment } from '@/lib/owner-notifications';
import {
  calculateQuote,
  formatHour24To12,
  getSantoDomingoNowParts,
} from '@/lib/quote-logic';
import { sanitizeMultiline, sanitizeSingleLine } from '@/lib/sanitize';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import type { AppointmentRecord, CarpetWashMode } from '@/types/wellclean';

const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLOT_ID_RE = /^(\d{4}-\d{2}-\d{2})_(\d{2}):00$/;
const PHONE_CHARS_RE = /^[+\d\s().-]{7,30}$/;
const HAS_ALNUM_RE = /[\p{L}\p{N}]/u;
const MAX_BOOKING_ADVANCE_DAYS = 60;
const MAX_UNSLOTTED_REQUESTS_PER_DAY = 25;
const PUBLIC_BOOKING_MAX_REQUESTS = 15;
const PUBLIC_BOOKING_WINDOW_MS = 10 * 60 * 1000; // 10 minutos

function isValidPhoneFormat(phone: string): boolean {
  if (!PHONE_CHARS_RE.test(phone)) return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function isValidOptionalPhone(phone: string): boolean {
  if (!phone) return true;
  return isValidPhoneFormat(phone);
}

function normalizeComparablePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    return digits.slice(1);
  }
  return digits;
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

function addDaysIso(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function mapRowToAppointment(row: Record<string, unknown>): AppointmentRecord {
  return {
    id: String(row.id ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    clientName: String(row.client_name ?? 'Cliente Web'),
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
    status: (row.status as AppointmentRecord['status']) ?? 'pendiente',
    source: (row.source as AppointmentRecord['source']) ?? 'web',
    notes: String(row.notes ?? ''),
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawDate = searchParams.get('date');
  let dateFilter: string | null = null;

  if (rawDate !== null && rawDate !== '') {
    const sanitizedDate = sanitizeSingleLine(rawDate, 16);
    const { valid } = isValidCalendarDate(sanitizedDate);
    if (!valid) {
      return NextResponse.json(
        { error: 'El parámetro de fecha no tiene un formato válido (YYYY-MM-DD).' },
        { status: 400 }
      );
    }
    dateFilter = sanitizedDate;
  }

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

  const sdToday = getSantoDomingoNowParts();
  const minDateIso = sdToday.dateIso;
  const maxDateIso = addDaysIso(sdToday.dateIso, MAX_BOOKING_ADVANCE_DAYS);

  const daysBaseQuery = admin.from('blocked_days').select('date_iso');
  const daysQuery = dateFilter
    ? daysBaseQuery.eq('date_iso', dateFilter)
    : daysBaseQuery.gte('date_iso', minDateIso).lte('date_iso', maxDateIso);

  const slotsBaseQuery = admin.from('blocked_slots').select('slot_id');
  const slotsQuery = dateFilter
    ? slotsBaseQuery.eq('date_iso', dateFilter)
    : slotsBaseQuery.gte('date_iso', minDateIso).lte('date_iso', maxDateIso);

  const apptsBaseQuery = admin
    .from('appointments')
    .select('time_slot_id')
    .neq('status', 'cancelada')
    .not('time_slot_id', 'is', null);
  const apptsQuery = dateFilter
    ? apptsBaseQuery.eq('date_iso', dateFilter)
    : apptsBaseQuery.gte('date_iso', minDateIso).lte('date_iso', maxDateIso);

  const [daysRes, slotsRes, apptsRes] = await Promise.all([
    daysQuery,
    slotsQuery,
    apptsQuery,
  ]);

  if (daysRes.error || slotsRes.error || apptsRes.error) {
    return NextResponse.json(
      { error: 'No se pudo consultar la disponibilidad de horarios en Supabase.' },
      { status: 500 }
    );
  }

  const blockedDays = Array.from(
    new Set(
      (daysRes.data ?? [])
        .map((r) => r.date_iso)
        .filter((v): v is string => typeof v === 'string')
    )
  );

  const manualBlockedSlots = (slotsRes.data ?? [])
    .map((r) => r.slot_id)
    .filter((v): v is string => typeof v === 'string');

  const bookedSlots = (apptsRes.data ?? [])
    .map((r) => r.time_slot_id)
    .filter((v): v is string => typeof v === 'string');

  const blockedSlots = Array.from(
    new Set([...manualBlockedSlots, ...bookedSlots])
  );

  return NextResponse.json(
    {
      date: dateFilter,
      blockedDays,
      blockedSlots,
      storageMode: 'supabase',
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
    `public_booking:${ip}`,
    PUBLIC_BOOKING_MAX_REQUESTS,
    PUBLIC_BOOKING_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error:
          'Has enviado demasiadas solicitudes en poco tiempo. Espera unos minutos o escríbenos directo por WhatsApp.',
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

  const serviceId = sanitizeSingleLine(body.serviceId, 64);
  const service = SERVICES_CATALOG.find((s) => s.id === serviceId);
  if (!service) {
    return NextResponse.json(
      { error: 'El servicio seleccionado no es válido.' },
      { status: 400 }
    );
  }

  const requestedSizeId = sanitizeSingleLine(body.sizeOptionId, 64);
  const requestedSizeLabel = sanitizeSingleLine(body.sizeLabel, 140);
  let sizeOption = requestedSizeId
    ? service.sizeOptions.find((opt) => opt.id === requestedSizeId)
    : undefined;

  if (requestedSizeId && !sizeOption) {
    return NextResponse.json(
      { error: 'La modalidad o tamaño seleccionado no corresponde al servicio.' },
      { status: 400 }
    );
  }

  if (!sizeOption && requestedSizeLabel) {
    sizeOption = service.sizeOptions.find(
      (opt) =>
        requestedSizeLabel === opt.label ||
        requestedSizeLabel.startsWith(`${opt.label} (`)
    );
  }

  if (!sizeOption) {
    return NextResponse.json(
      { error: 'Debes seleccionar una modalidad o tamaño válido para el servicio.' },
      { status: 400 }
    );
  }

  const zoneId = sanitizeSingleLine(body.zoneId, 64);
  const zone = COVERAGE_ZONES.find((z) => z.id === zoneId);
  if (!zone) {
    return NextResponse.json(
      { error: 'La zona seleccionada no es válida.' },
      { status: 400 }
    );
  }

  const maxAllowedQty = sizeOption.maxQuantity ?? service.maxQuantity ?? 20;
  const rawQty = Number(body.quantity ?? 1);
  if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > maxAllowedQty) {
    return NextResponse.json(
      { error: `La cantidad debe estar entre 1 y ${maxAllowedQty}.` },
      { status: 400 }
    );
  }

  const dateIso = sanitizeSingleLine(body.dateIso, 16);
  const { valid: validDate, weekday } = isValidCalendarDate(dateIso);
  if (!validDate) {
    return NextResponse.json(
      { error: 'La fecha seleccionada no es válida.' },
      { status: 400 }
    );
  }
  if (weekday === 0) {
    return NextResponse.json(
      { error: 'No laboramos los domingos. Selecciona una fecha de lunes a sábado.' },
      { status: 400 }
    );
  }

  const sdToday = getSantoDomingoNowParts();
  const maxAllowedDateIso = addDaysIso(
    sdToday.dateIso,
    MAX_BOOKING_ADVANCE_DAYS
  );
  if (dateIso < sdToday.dateIso || dateIso > maxAllowedDateIso) {
    return NextResponse.json(
      {
        error:
          'La fecha debe estar dentro de los próximos 60 días calendario disponibles.',
      },
      { status: 400 }
    );
  }

  const rawClientName = sanitizeSingleLine(body.clientName, 100);
  const clientPhone = sanitizeSingleLine(body.clientPhone, 30);
  if (!isValidOptionalPhone(clientPhone)) {
    return NextResponse.json(
      {
        error:
          'El número de teléfono o WhatsApp ingresado no tiene un formato válido.',
      },
      { status: 400 }
    );
  }

  const sectorOrAddress = sanitizeSingleLine(body.sectorOrAddress, 160);
  const notes = sanitizeMultiline(body.notes, 500);
  const hasPetAddon = service.supportsPetAddon && Boolean(body.hasPetAddon);

  const hasCarpetModeField =
    body.carpetMode !== undefined &&
    body.carpetMode !== null &&
    body.carpetMode !== '';
  const rawCarpetMode = sanitizeSingleLine(body.carpetMode, 32);
  let carpetMode: CarpetWashMode | undefined;

  if (service.supportsCarpetMode) {
    if (
      rawCarpetMode !== 'profundo_retiro' &&
      rawCarpetMode !== 'mantenimiento_en_sitio'
    ) {
      return NextResponse.json(
        {
          error:
            'Selecciona una modalidad válida para el lavado de alfombras (con retiro o en sitio).',
        },
        { status: 400 }
      );
    }
    carpetMode = rawCarpetMode;
  } else if (hasCarpetModeField) {
    return NextResponse.json(
      { error: 'La modalidad de alfombra no aplica para este servicio.' },
      { status: 400 }
    );
  }

  const rawCustomRate =
    sizeOption.confirmedPrice === null &&
    body.editableCustomRate !== null &&
    body.editableCustomRate !== undefined
      ? Number(body.editableCustomRate)
      : null;
  const editableCustomRate =
    rawCustomRate !== null &&
    Number.isFinite(rawCustomRate) &&
    rawCustomRate > 0 &&
    rawCustomRate <= 10_000_000
      ? rawCustomRate
      : null;

  let timeSlotId: string | null = null;
  let timeLabel: string | null = null;

  if (
    body.timeSlotId !== null &&
    body.timeSlotId !== undefined &&
    body.timeSlotId !== ''
  ) {
    const rawSlotId = sanitizeSingleLine(body.timeSlotId, 32);
    const match = SLOT_ID_RE.exec(rawSlotId);
    if (!match || match[1] !== dateIso) {
      return NextResponse.json(
        { error: 'El bloque horario seleccionado no corresponde a la fecha.' },
        { status: 400 }
      );
    }

    const hour = Number(match[2]);
    const isSaturday = weekday === 6;
    const maxHour = isSaturday ? 12 : 17;
    if (!Number.isInteger(hour) || hour < 9 || hour > maxHour) {
      return NextResponse.json(
        { error: 'El horario está fuera de la jornada laboral permitida.' },
        { status: 400 }
      );
    }

    // Validación estricta de mínimo 12 horas de anticipación (hora local Santo Domingo UTC-4)
    const slotTimestamp = Date.parse(`${dateIso}T${match[2]}:00:00-04:00`);
    const minAdvanceMs = BUSINESS_INFO.schedule.minAdvanceHours * 60 * 60 * 1000;
    if (Number.isNaN(slotTimestamp) || slotTimestamp < Date.now() + minAdvanceMs) {
      return NextResponse.json(
        {
          error: `Las reservas requieren al menos ${BUSINESS_INFO.schedule.minAdvanceHours} horas de anticipación.`,
        },
        { status: 400 }
      );
    }

    timeSlotId = rawSlotId;
    timeLabel = formatHour24To12(hour);

    if (
      Array.from(rawClientName).length < 2 ||
      !HAS_ALNUM_RE.test(rawClientName)
    ) {
      return NextResponse.json(
        {
          error:
            'Ingresa tu nombre (mínimo 2 caracteres) para apartar un bloque horario.',
        },
        { status: 400 }
      );
    }

    if (!clientPhone || !isValidPhoneFormat(clientPhone)) {
      return NextResponse.json(
        {
          error:
            'Ingresa un número de WhatsApp o teléfono válido para apartar un bloque horario.',
        },
        { status: 400 }
      );
    }
  } else {
    // Sin horario específico: el día aún debe tener margen >= 12h antes de su último bloque operativo
    const isSaturday = weekday === 6;
    const latestSlotHour24 = isSaturday ? '12:00' : '17:00';
    const latestDaySlotTs = Date.parse(`${dateIso}T${latestSlotHour24}:00-04:00`);
    const minAdvanceMs = BUSINESS_INFO.schedule.minAdvanceHours * 60 * 60 * 1000;
    if (Number.isNaN(latestDaySlotTs) || latestDaySlotTs < Date.now() + minAdvanceMs) {
      return NextResponse.json(
        {
          error: `Las solicitudes requieren al menos ${BUSINESS_INFO.schedule.minAdvanceHours} horas de anticipación dentro del horario laboral. Selecciona otra fecha.`,
        },
        { status: 400 }
      );
    }
  }

  const clientName = rawClientName || 'Cliente Web';

  // Verificar si el día o el slot están bloqueados manualmente en Supabase
  const dayCheck = await admin
    .from('blocked_days')
    .select('date_iso')
    .eq('date_iso', dateIso)
    .maybeSingle();

  if (dayCheck.error) {
    return NextResponse.json(
      { error: 'No se pudo verificar la disponibilidad del día.' },
      { status: 500 }
    );
  }

  if (dayCheck.data) {
    return NextResponse.json(
      {
        code: 'DAY_BLOCKED',
        error: 'Este día no está disponible para reservas. Selecciona otro día.',
      },
      { status: 409 }
    );
  }

  if (timeSlotId) {
    const [slotCheck, existingAppointment] = await Promise.all([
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

    if (slotCheck.error || existingAppointment.error) {
      return NextResponse.json(
        { error: 'No se pudo verificar la disponibilidad del horario.' },
        { status: 500 }
      );
    }

    if (slotCheck.data) {
      return NextResponse.json(
        {
          code: 'SLOT_BLOCKED',
          error: 'Este horario acaba de ser bloqueado. Por favor elige otro bloque.',
        },
        { status: 409 }
      );
    }

    if (existingAppointment.data) {
      return NextResponse.json(
        {
          code: 'SLOT_ALREADY_BOOKED',
          error:
            'Este horario acaba de ser reservado por otro cliente. Selecciona otro bloque disponible.',
        },
        { status: 409 }
      );
    }
  } else {
    // Control anti-duplicados y saturación para solicitudes sin bloque horario fijo (timeSlotId: null)
    const existingUnslottedRes = await admin
      .from('appointments')
      .select('id, client_phone, client_name, service_id')
      .eq('date_iso', dateIso)
      .is('time_slot_id', null)
      .neq('status', 'cancelada')
      .limit(MAX_UNSLOTTED_REQUESTS_PER_DAY);

    if (existingUnslottedRes.error) {
      return NextResponse.json(
        { error: 'No se pudo validar solicitudes previas para esa fecha.' },
        { status: 500 }
      );
    }

    const existingUnslotted = existingUnslottedRes.data ?? [];
    if (existingUnslotted.length >= MAX_UNSLOTTED_REQUESTS_PER_DAY) {
      return NextResponse.json(
        {
          code: 'DAY_CAPACITY_REACHED',
          error:
            'Se alcanzó el máximo de solicitudes sin horario fijo para esta fecha. Elige otro día o escríbenos por WhatsApp.',
        },
        { status: 409 }
      );
    }

    const normalizedIncomingPhone = normalizeComparablePhone(clientPhone);
    const normalizedIncomingName = clientName.toLowerCase();

    const hasDuplicate = existingUnslotted.some((row) => {
      if (normalizedIncomingPhone.length >= 7) {
        const rowPhone = normalizeComparablePhone(String(row.client_phone ?? ''));
        return rowPhone.length >= 7 && rowPhone === normalizedIncomingPhone;
      }
      return (
        String(row.client_name ?? '').trim().toLowerCase() ===
          normalizedIncomingName &&
        String(row.service_id ?? '') === service.id
      );
    });

    if (hasDuplicate) {
      return NextResponse.json(
        {
          code: 'DUPLICATE_PENDING_REQUEST',
          error:
            'Ya existe una solicitud activa registrada para esa fecha con esos datos. Contáctanos por WhatsApp para actualizarla.',
        },
        { status: 409 }
      );
    }
  }

  // Recálculo autoritativo en servidor para evitar manipulación de precios confirmados
  const authoritativeCalc = calculateQuote({
    serviceId: service.id,
    sizeOptionId: sizeOption.id,
    quantity: rawQty,
    carpetMode,
    hasPetStainsOrOdor: hasPetAddon,
    zoneId: zone.id,
    specificSectorOrAddress: sectorOrAddress,
    editableCustomRate,
    clientNotes: notes,
    clientName,
    clientPhone,
  });

  const registeredSizeLabel = service.supportsCarpetMode
    ? `${sizeOption.label} (${
        carpetMode === 'profundo_retiro'
          ? 'Profundo con retiro'
          : 'Mantenimiento en sitio'
      })`
    : sizeOption.label;

  const insertRes = await admin
    .from('appointments')
    .insert({
      client_name: clientName,
      client_phone: clientPhone,
      service_id: service.id,
      service_name: service.name,
      size_label: registeredSizeLabel,
      quantity: rawQty,
      zone_id: zone.id,
      zone_name: zone.name,
      sector_or_address: sectorOrAddress,
      estimated_display: authoritativeCalc.estimatedDisplay,
      has_pet_addon: hasPetAddon,
      date_iso: dateIso,
      time_slot_id: timeSlotId,
      time_label: timeLabel,
      status: 'pendiente',
      source: 'web',
      notes,
    })
    .select('*')
    .single();

  if (insertRes.error) {
    if (insertRes.error.code === '23505') {
      return NextResponse.json(
        {
          code: 'SLOT_ALREADY_BOOKED',
          error:
            'Este horario acaba de ser reservado por otro cliente. Selecciona otro bloque disponible.',
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: 'No se pudo registrar la solicitud en este momento.' },
      { status: 500 }
    );
  }

  const appointment = mapRowToAppointment(
    insertRes.data as Record<string, unknown>
  );

  try {
    await notifyOwnerNewAppointment(appointment);
  } catch (err) {
    console.warn(
      '[appointments] Error inesperado en notificación por correo:',
      err instanceof Error ? err.message : 'Error desconocido'
    );
  }

  return NextResponse.json({ appointment }, { status: 201 });
}
