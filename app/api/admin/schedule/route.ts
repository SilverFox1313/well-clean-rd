import { NextRequest, NextResponse } from 'next/server';
import { COVERAGE_ZONES, SERVICES_CATALOG } from '@/data/wellclean-config';
import {
  isAdminRequestAuthenticated,
  verifySameOriginMutation,
} from '@/lib/admin-auth-server';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import type {
  AppointmentRecord,
  AppointmentSource,
  AppointmentStatus,
} from '@/types/wellclean';

const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLOT_ID_RE = /^(\d{4}-\d{2}-\d{2})_(\d{2}):00$/;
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

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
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

export async function GET(req: NextRequest) {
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

  const activeAppointmentSlots = appointments
    .filter((a) => a.status !== 'cancelada' && Boolean(a.timeSlotId))
    .map((a) => a.timeSlotId as string);

  return NextResponse.json({
    blockedDays: Array.from(new Set(blockedDays)),
    manualBlockedSlots: Array.from(new Set(manualBlockedSlots)),
    blockedSlots: Array.from(
      new Set([...manualBlockedSlots, ...activeAppointmentSlots])
    ),
    appointments,
  });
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

  const actionType = sanitizeText(body.type, 40);

  if (actionType === 'block_day') {
    const dateIso = sanitizeText(body.dateIso, 16);
    if (!DATE_ISO_RE.test(dateIso)) {
      return NextResponse.json(
        { error: 'Fecha inválida.' },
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
    const slotId = sanitizeText(body.slotId, 32);
    const match = SLOT_ID_RE.exec(slotId);
    const hour = match ? Number(match[2]) : -1;
    if (!match || !Number.isInteger(hour) || hour < 9 || hour > 17) {
      return NextResponse.json(
        { error: 'Identificador de horario inválido.' },
        { status: 400 }
      );
    }

    const res = await admin.from('blocked_slots').upsert(
      {
        slot_id: slotId,
        date_iso: match[1],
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
    const clientName = sanitizeText(body.clientName, 100);
    if (!clientName) {
      return NextResponse.json(
        { error: 'El nombre del cliente es obligatorio.' },
        { status: 400 }
      );
    }

    const serviceId = sanitizeText(body.serviceId, 64);
    const service = SERVICES_CATALOG.find((s) => s.id === serviceId);
    if (!service) {
      return NextResponse.json(
        { error: 'Servicio inválido.' },
        { status: 400 }
      );
    }

    const zoneId = sanitizeText(body.zoneId, 64);
    const zone = COVERAGE_ZONES.find((z) => z.id === zoneId);
    if (!zone) {
      return NextResponse.json(
        { error: 'Zona inválida.' },
        { status: 400 }
      );
    }

    const dateIso = sanitizeText(body.dateIso, 16);
    if (!DATE_ISO_RE.test(dateIso)) {
      return NextResponse.json(
        { error: 'Fecha inválida.' },
        { status: 400 }
      );
    }

    const quantity = Number(body.quantity ?? 1);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      return NextResponse.json(
        { error: 'Cantidad inválida.' },
        { status: 400 }
      );
    }

    const rawSource = sanitizeText(body.source, 24) as AppointmentSource;
    const source: AppointmentSource = VALID_SOURCES.includes(rawSource)
      ? rawSource
      : 'whatsapp';

    const rawStatus = sanitizeText(body.status, 24) as AppointmentStatus;
    const status: AppointmentStatus = VALID_STATUSES.includes(rawStatus)
      ? rawStatus
      : 'confirmada';

    const rawSlotId = sanitizeText(body.timeSlotId, 32);
    let timeSlotId: string | null = null;
    let timeLabel: string | null = null;
    if (rawSlotId) {
      const match = SLOT_ID_RE.exec(rawSlotId);
      const hour = match ? Number(match[2]) : -1;
      if (!match || match[1] !== dateIso || hour < 9 || hour > 17) {
        return NextResponse.json(
          { error: 'El horario no corresponde con la fecha.' },
          { status: 400 }
        );
      }
      timeSlotId = rawSlotId;
      timeLabel = sanitizeText(body.timeLabel, 24) || `${match[2]}:00`;

      if (status !== 'cancelada') {
        const existingAppt = await admin
          .from('appointments')
          .select('id')
          .eq('time_slot_id', timeSlotId)
          .neq('status', 'cancelada')
          .limit(1)
          .maybeSingle();

        if (existingAppt.error) {
          return NextResponse.json(
            { error: 'No se pudo verificar la disponibilidad del horario.' },
            { status: 500 }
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

    const insertRes = await admin
      .from('appointments')
      .insert({
        client_name: clientName,
        client_phone: sanitizeText(body.clientPhone, 30),
        service_id: service.id,
        service_name: service.name,
        size_label:
          sanitizeText(body.sizeLabel, 140) || service.sizeOptions[0].label,
        quantity,
        zone_id: zone.id,
        zone_name: zone.name,
        sector_or_address: sanitizeText(body.sectorOrAddress, 160),
        estimated_display:
          sanitizeText(body.estimatedDisplay, 120) || 'Cotización por confirmar',
        has_pet_addon: Boolean(body.hasPetAddon),
        date_iso: dateIso,
        time_slot_id: timeSlotId,
        time_label: timeLabel,
        status,
        source,
        notes: sanitizeText(body.notes, 500),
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

  const appointmentId = sanitizeText(body.appointmentId, 64);
  const status = sanitizeText(body.status, 24) as AppointmentStatus;

  if (!appointmentId || !VALID_STATUSES.includes(status)) {
    return NextResponse.json(
      { error: 'Parámetros inválidos para actualizar la cita.' },
      { status: 400 }
    );
  }

  const currentApptRes = await admin
    .from('appointments')
    .select('id, time_slot_id, status')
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

  if (
    status !== 'cancelada' &&
    typeof currentApptRes.data.time_slot_id === 'string' &&
    currentApptRes.data.time_slot_id
  ) {
    const conflictRes = await admin
      .from('appointments')
      .select('id')
      .eq('time_slot_id', currentApptRes.data.time_slot_id)
      .neq('id', appointmentId)
      .neq('status', 'cancelada')
      .limit(1)
      .maybeSingle();

    if (conflictRes.error) {
      return NextResponse.json(
        { error: 'No se pudo validar el horario de la cita.' },
        { status: 500 }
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
  const type = sanitizeText(searchParams.get('type'), 16);
  const id = sanitizeText(searchParams.get('id'), 32);

  if (type === 'day' && DATE_ISO_RE.test(id)) {
    const res = await admin.from('blocked_days').delete().eq('date_iso', id);
    if (res.error) {
      return NextResponse.json(
        { error: 'No se pudo desbloquear el día.' },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true });
  }

  if (type === 'slot' && SLOT_ID_RE.test(id)) {
    const res = await admin.from('blocked_slots').delete().eq('slot_id', id);
    if (res.error) {
      return NextResponse.json(
        { error: 'No se pudo desbloquear el horario.' },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json(
    { error: 'Parámetros inválidos para eliminar bloqueo.' },
    { status: 400 }
  );
}
