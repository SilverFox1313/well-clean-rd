import {
  BUSINESS_INFO,
  COVERAGE_ZONES,
  SERVICES_CATALOG,
} from '@/data/wellclean-config';
import type {
  BookingSlotSelection,
  DayOption,
  QuoteCalculation,
  QuoteSelection,
  TimeSlotOption,
} from '@/types/wellclean';

const CURRENCY_FORMATTER = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
});

export function formatCurrencyRD(amount: number): string {
  return `RD$${CURRENCY_FORMATTER.format(amount)}`;
}

export function calculateQuote(selection: QuoteSelection): QuoteCalculation {
  const service =
    SERVICES_CATALOG.find((s) => s.id === selection.serviceId) ??
    SERVICES_CATALOG[0];
  const sizeOption =
    service.sizeOptions.find((opt) => opt.id === selection.sizeOptionId) ??
    service.sizeOptions[0];
  const zone =
    COVERAGE_ZONES.find((z) => z.id === selection.zoneId) ?? COVERAGE_ZONES[0];

  const qty = Math.max(1, Math.min(20, Math.floor(Number(selection.quantity) || 1)));
  const hasPetAddon = service.supportsPetAddon && Boolean(selection.hasPetStainsOrOdor);

  let confirmedBaseTotal: number | null = null;
  let usingEditableDraftRate = false;

  if (sizeOption.confirmedPrice !== null) {
    confirmedBaseTotal = sizeOption.confirmedPrice * qty;
  } else if (
    selection.editableCustomRate !== null &&
    Number.isFinite(selection.editableCustomRate) &&
    selection.editableCustomRate > 0
  ) {
    confirmedBaseTotal = selection.editableCustomRate * qty;
    usingEditableDraftRate = true;
  }

  const pendingReasons: string[] = [];

  if (sizeOption.confirmedPrice === null && !usingEditableDraftRate) {
    pendingReasons.push(
      `Tarifa base de "${service.name} (${sizeOption.label})" por confirmar`
    );
  } else if (usingEditableDraftRate) {
    pendingReasons.push(
      'Monto calculado con tarifa editable de referencia (sujeta a confirmación)'
    );
  }

  if (hasPetAddon) {
    pendingReasons.push(
      'Extra por orina/pelos de mascotas (productos especiales con costo adicional por confirmar)'
    );
  }

  if (zone.hasExtraTransferFee) {
    pendingReasons.push(
      `Recargo adicional por traslado a ${zone.name} (por confirmar)`
    );
  }

  let estimatedDisplay = 'Cotización por confirmar';
  if (confirmedBaseTotal !== null) {
    const baseStr = formatCurrencyRD(confirmedBaseTotal);
    const hasExtras = hasPetAddon || zone.hasExtraTransferFee;
    estimatedDisplay = hasExtras
      ? `${baseStr} + adicionales por confirmar`
      : baseStr;
  }

  const transferDisplay = zone.hasExtraTransferFee
    ? 'Recargo adicional por confirmar'
    : 'Sin costo adicional';

  const petAddonDisplay = hasPetAddon
    ? 'Sí (requiere productos especiales · costo adicional por confirmar)'
    : 'No seleccionado';

  return {
    service,
    sizeOption,
    zone,
    confirmedBaseTotal,
    usingEditableDraftRate,
    hasPendingConfirmationItems: pendingReasons.length > 0,
    pendingReasons,
    estimatedDisplay,
    transferDisplay,
    petAddonDisplay,
  };
}

/**
 * Genera los próximos días calendarios a partir de `now` (por defecto 14 días).
 * Respeta: Lunes-Viernes (9 AM - 6 PM), Sábados (9 AM - 1 PM), Domingos bloqueados.
 */
export function generateUpcomingDays(
  now: Date = new Date(),
  daysCount = 14,
  customHolidayIsos: string[] = []
): DayOption[] {
  const days: DayOption[] = [];
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const dayNamesShort = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const monthNamesShort = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];

  for (let i = 0; i < daysCount; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateIso = `${yyyy}-${mm}-${dd}`;
    const weekday = d.getDay(); // 0 = Sunday, 6 = Saturday
    const isSunday = weekday === 0;
    const isSaturday = weekday === 6;
    const isHoliday = customHolidayIsos.includes(dateIso);
    const isClosedDay = isSunday || isHoliday;

    let scheduleWindowLabel = '9:00 AM – 6:00 PM';
    let closedReason: string | undefined;

    if (isSunday) {
      scheduleWindowLabel = 'Cerrado';
      closedReason = 'No laboramos los domingos';
    } else if (isHoliday) {
      scheduleWindowLabel = 'Feriado (Cerrado)';
      closedReason = 'No laboramos días feriados';
    } else if (isSaturday) {
      scheduleWindowLabel = '9:00 AM – 1:00 PM';
    }

    const fullDateLabel = `${dayNamesShort[weekday]} ${d.getDate()} de ${monthNamesShort[d.getMonth()]} ${yyyy}`;

    days.push({
      dateIso,
      dayNameShort: dayNamesShort[weekday],
      dayNumber: String(d.getDate()),
      monthShort: monthNamesShort[d.getMonth()],
      fullDateLabel,
      isSunday,
      isSaturday,
      isHoliday,
      scheduleWindowLabel,
      isClosedDay,
      closedReason,
    });
  }

  return days;
}

function formatHour24To12(hour24: number, minute = 0): string {
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const minStr = String(minute).padStart(2, '0');
  return `${h12}:${minStr} ${period}`;
}

/**
 * Genera bloques horarios válidos para una fecha dada.
 * - Lunes a viernes: 9:00 AM a 6:00 PM (último inicio a las 5:00 PM para respetar duración mín. 45 min).
 * - Sábados: 9:00 AM a 1:00 PM (último inicio a las 12:00 PM para respetar duración mín. 45 min).
 * - Domingos y feriados: sin bloques disponibles.
 * - Exige mínimo 12 horas de anticipación respecto a `now`.
 */
export function generateSlotsForDay(
  day: DayOption,
  now: Date = new Date(),
  manuallyBlockedSlotIds: string[] = []
): TimeSlotOption[] {
  if (day.isClosedDay) {
    return [];
  }

  const startHour = 9;
  // Último inicio para garantizar al menos 45 min antes del cierre (6 PM L-V, 1 PM Sáb)
  const lastStartHour = day.isSaturday ? 12 : 17;

  const minAdvanceMs =
    BUSINESS_INFO.schedule.minAdvanceHours * 60 * 60 * 1000;
  const earliestAllowedTime = now.getTime() + minAdvanceMs;

  const slots: TimeSlotOption[] = [];

  for (let h = startHour; h <= lastStartHour; h++) {
    const time24 = `${String(h).padStart(2, '0')}:00`;
    const slotId = `${day.dateIso}_${time24}`;
    const slotTimestamp = Date.parse(`${day.dateIso}T${time24}:00-04:00`);
    const isPastMinAdvance =
      Number.isNaN(slotTimestamp) || slotTimestamp < earliestAllowedTime;
    const isManuallyBlocked = manuallyBlockedSlotIds.includes(slotId);
    const isAvailable = !isPastMinAdvance && !isManuallyBlocked;

    let unavailableReason: string | undefined;
    if (isPastMinAdvance) {
      unavailableReason = 'Requiere mín. 12h de anticipación';
    } else if (isManuallyBlocked) {
      unavailableReason = 'Horario no disponible';
    }

    slots.push({
      id: slotId,
      dateIso: day.dateIso,
      time24,
      timeLabel: formatHour24To12(h, 0),
      isPastMinAdvance,
      isManuallyBlocked,
      isAvailable,
      unavailableReason,
    });
  }

  return slots;
}

/**
 * Genera los días de Lunes a Sábado para la semana `weekOffset` (0 = actual, 1..4 = próximas 4).
 */
export function generateWeekDays(
  now: Date = new Date(),
  weekOffset = 0,
  blockedDays: string[] = []
): { weekRangeLabel: string; days: DayOption[] } {
  const dayNamesShort = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const monthNamesShort = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];

  // Encontrar el lunes de la semana actual
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const currentDay = base.getDay(); // 0=Dom, 1=Lun ... 6=Sab
  const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay;
  const monday = new Date(base);
  monday.setDate(base.getDate() + diffToMonday + weekOffset * 7);

  const days: DayOption[] = [];
  for (let i = 0; i < 6; i++) {
    // Solo Lunes (0) a Sábado (5)
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateIso = `${yyyy}-${mm}-${dd}`;
    const weekday = d.getDay();
    const isSaturday = weekday === 6;
    const isHoliday = blockedDays.includes(dateIso);

    days.push({
      dateIso,
      dayNameShort: dayNamesShort[weekday],
      dayNumber: String(d.getDate()),
      monthShort: monthNamesShort[d.getMonth()],
      fullDateLabel: `${dayNamesShort[weekday]} ${d.getDate()} de ${monthNamesShort[d.getMonth()]} ${yyyy}`,
      isSunday: false,
      isSaturday,
      isHoliday,
      scheduleWindowLabel: isHoliday
        ? 'Día bloqueado completo'
        : isSaturday
        ? '9:00 AM – 1:00 PM'
        : '9:00 AM – 6:00 PM',
      isClosedDay: isHoliday,
      closedReason: isHoliday ? 'Día bloqueado desde administración' : undefined,
    });
  }

  const first = days[0];
  const last = days[days.length - 1];
  const weekRangeLabel = `${first.dayNumber} ${first.monthShort} – ${last.dayNumber} ${last.monthShort}`;

  return { weekRangeLabel, days };
}

/**
 * Genera todos los bloques horarios de un día (Lun–Sáb) para gestión en `/admin`.
 */
export function generateAdminSlotsForDay(
  day: DayOption,
  blockedSlotIds: string[] = []
): TimeSlotOption[] {
  const startHour = 9;
  const lastStartHour = day.isSaturday ? 12 : 17;
  const slots: TimeSlotOption[] = [];

  for (let h = startHour; h <= lastStartHour; h++) {
    const time24 = `${String(h).padStart(2, '0')}:00`;
    const slotId = `${day.dateIso}_${time24}`;
    const isManuallyBlocked = blockedSlotIds.includes(slotId);
    const isAvailable = !day.isClosedDay && !isManuallyBlocked;

    slots.push({
      id: slotId,
      dateIso: day.dateIso,
      time24,
      timeLabel: formatHour24To12(h, 0),
      isPastMinAdvance: false,
      isManuallyBlocked,
      isAvailable,
      unavailableReason: day.isClosedDay
        ? 'Día bloqueado completo'
        : isManuallyBlocked
        ? 'Bloqueado'
        : undefined,
    });
  }

  return slots;
}

export function formatIsoDateShort(dateIso: string): string {
  const parts = dateIso.split('-').map(Number);
  if (parts.length !== 3) return dateIso;
  const [y, m, d] = parts;
  const dateObj = new Date(y, m - 1, d);
  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const months = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  return `${dayNames[dateObj.getDay()]} ${d} ${months[m - 1]} ${y}`;
}

export function buildWhatsAppMessage(params: {
  selection: QuoteSelection;
  calculation: QuoteCalculation;
  booking: BookingSlotSelection;
  selectedDayLabel?: string;
}): string {
  const { selection, calculation, booking, selectedDayLabel } = params;
  const { service, sizeOption, zone } = calculation;

  const lines: string[] = [
    `Hola ${BUSINESS_INFO.brandName}, me gustaría solicitar una cotización / reserva:`,
    '',
  ];

  if (selection.clientName?.trim()) {
    lines.push(`• Cliente: ${selection.clientName.trim()}`);
  }
  if (selection.clientPhone?.trim()) {
    lines.push(`• Teléfono: ${selection.clientPhone.trim()}`);
  }

  const qty = Math.max(1, Math.min(20, Math.floor(Number(selection.quantity) || 1)));

  lines.push(
    `• Servicio: ${service.name}`,
    `• Tamaño / Modalidad: ${sizeOption.label}`,
    `• Cantidad: ${qty}`
  );

  if (service.supportsCarpetMode) {
    const effectiveCarpetMode = selection.carpetMode ?? 'profundo_retiro';
    const carpetModeText =
      effectiveCarpetMode === 'profundo_retiro'
        ? 'Lavado profundo con retiro (entrega en 7 días, sin domingos/feriados/lluvia)'
        : 'Lavado de mantenimiento en el lugar (queda húmeda)';
    lines.push(`• Modalidad alfombra: ${carpetModeText}`);
  }

  if (service.supportsPetAddon) {
    lines.push(
      `• Manchas/orina o pelos de mascotas: ${
        selection.hasPetStainsOrOdor
          ? 'Sí (requiere productos especiales · costo adicional por confirmar)'
          : 'No'
      }`
    );
  }

  const cleanZoneName =
    zone.id === 'zona-metropolitana' ? 'Zona Metropolitana' : zone.name;
  lines.push(`• Zona: ${cleanZoneName} (${calculation.transferDisplay})`);

  if (selection.specificSectorOrAddress.trim()) {
    lines.push(`• Sector / Dirección ref.: ${selection.specificSectorOrAddress.trim()}`);
  }

  lines.push(`• Estimado referencial: ${calculation.estimatedDisplay}`);

  if (booking.timeLabel && selectedDayLabel) {
    lines.push(`• Fecha y horario preferido: ${selectedDayLabel} a las ${booking.timeLabel}`);
  } else {
    lines.push(`• Fecha y horario preferido: Por coordinar (sujeto a disponibilidad)`);
  }

  if (selection.clientNotes.trim()) {
    lines.push(`• Notas adicionales: ${selection.clientNotes.trim()}`);
  }

  lines.push('');
  lines.push(
    'Confirmo que en el lugar contamos con corriente eléctrica y agua disponible.'
  );

  return lines.join('\n');
}

export function buildWhatsAppUrl(message: string): string {
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${BUSINESS_INFO.whatsappInternational}?text=${encoded}`;
}

export function buildClientWhatsAppUrl(
  rawPhone: string,
  message: string
): string | null {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 7) return null;

  let normalized = digits;
  if (
    digits.length === 10 &&
    (digits.startsWith('809') ||
      digits.startsWith('829') ||
      digits.startsWith('849'))
  ) {
    normalized = `1${digits}`;
  }

  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

