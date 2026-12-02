import {
  BUSINESS_INFO,
  COVERAGE_ZONES,
  SERVICES_CATALOG,
} from '@/data/wellclean-config';
import type {
  BookingSlotSelection,
  DayOption,
  PricingMode,
  QuoteCalculation,
  QuoteSelection,
  ServiceSizeOption,
  TimeSlotOption,
} from '@/types/wellclean';

const SANTO_DOMINGO_OFFSET_MS = -4 * 60 * 60 * 1000;
const MAX_EDITABLE_CUSTOM_RATE = 10_000_000;

const CURRENCY_FORMATTER = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
});

export function formatCurrencyRD(amount: number): string {
  return `RD$${CURRENCY_FORMATTER.format(amount)}`;
}

export function formatSizeOptionPriceSuffix(opt: ServiceSizeOption): string {
  if (opt.confirmedPrice === null) return '';
  const mode: PricingMode = opt.pricingMode ?? 'fixed';
  if (mode === 'unit_estimate') {
    return ` — ${formatCurrencyRD(opt.confirmedPrice)}/${opt.unitName ?? 'ud.'} (req. cot.)`;
  }
  if (mode === 'starting_from') {
    return ` — Desde ${formatCurrencyRD(opt.confirmedPrice)} (req. cot.)`;
  }
  return ` — ${formatCurrencyRD(opt.confirmedPrice)}`;
}

/**
 * Devuelve la fecha y día calendario exactos en Santo Domingo (UTC-4 fijo todo el año),
 * independientemente de la zona horaria del navegador o del servidor.
 */
export function getSantoDomingoNowParts(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  dateIso: string;
  weekday: number;
} {
  const shifted = new Date(now.getTime() + SANTO_DOMINGO_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const weekday = shifted.getUTCDay();
  const dateIso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, dateIso, weekday };
}

function sanitizeSingleLine(value?: string): string {
  if (!value) return '';
  return value.replace(/[\u0000-\u001F\u007F]+/g, ' ').trim();
}

function sanitizeMultiline(value?: string): string {
  if (!value) return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]+/g, ' ')
    .trim();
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

  const maxQuantity = sizeOption.maxQuantity ?? service.maxQuantity ?? 20;
  const qty = Math.max(
    1,
    Math.min(maxQuantity, Math.floor(Number(selection.quantity) || 1))
  );
  const unitLabelForQty = sizeOption.unitName ?? service.unitLabel;
  const hasPetAddon =
    service.supportsPetAddon && Boolean(selection.hasPetStainsOrOdor);

  const pricingMode: PricingMode =
    sizeOption.pricingMode ??
    (sizeOption.confirmedPrice !== null ? 'fixed' : 'pending_confirmation');
  const requiresQuoteConfirmation = Boolean(
    sizeOption.requiresQuoteConfirmation ||
      pricingMode === 'unit_estimate' ||
      pricingMode === 'starting_from' ||
      pricingMode === 'pending_confirmation'
  );

  let confirmedBaseTotal: number | null = null;
  let usingEditableDraftRate = false;

  if (sizeOption.confirmedPrice !== null) {
    confirmedBaseTotal = sizeOption.confirmedPrice * qty;
  } else if (
    selection.editableCustomRate !== null &&
    Number.isFinite(selection.editableCustomRate) &&
    selection.editableCustomRate > 0 &&
    selection.editableCustomRate <= MAX_EDITABLE_CUSTOM_RATE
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
  } else if (pricingMode === 'unit_estimate' && sizeOption.confirmedPrice !== null) {
    pendingReasons.push(
      `Servicio especial por medida (${formatCurrencyRD(
        sizeOption.confirmedPrice
      )}/${unitLabelForQty}): requiere cotización y verificación final`
    );
  } else if (pricingMode === 'starting_from' && sizeOption.confirmedPrice !== null) {
    pendingReasons.push(
      `Servicio especial desde ${formatCurrencyRD(
        sizeOption.confirmedPrice
      )}: el monto final requiere cotización según tamaño y material`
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

  const hasExtras = hasPetAddon || zone.hasExtraTransferFee;
  let estimatedDisplay = 'Cotización por confirmar';

  if (confirmedBaseTotal !== null) {
    const baseStr = formatCurrencyRD(confirmedBaseTotal);
    if (pricingMode === 'unit_estimate' && sizeOption.confirmedPrice !== null) {
      const unitRateStr = `${formatCurrencyRD(sizeOption.confirmedPrice)}/${unitLabelForQty}`;
      estimatedDisplay = hasExtras
        ? `~${baseStr} (${qty} × ${unitRateStr} · req. cotización + adicionales)`
        : `~${baseStr} (${qty} × ${unitRateStr} · req. cotización)`;
    } else if (pricingMode === 'starting_from') {
      estimatedDisplay = hasExtras
        ? `Desde ${baseStr} (req. cotización + adicionales)`
        : `Desde ${baseStr} (req. cotización)`;
    } else {
      estimatedDisplay = hasExtras
        ? `${baseStr} + adicionales por confirmar`
        : baseStr;
    }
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
    pricingMode,
    requiresQuoteConfirmation,
    maxQuantity,
    unitLabelForQty,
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
 * Genera los próximos días calendarios en hora de Santo Domingo (UTC-4).
 * Respeta: Lunes-Viernes (9 AM - 6 PM), Sábados (9 AM - 1 PM), Domingos bloqueados.
 */
export function generateUpcomingDays(
  now: Date = new Date(),
  daysCount = 14,
  customHolidayIsos: string[] = []
): DayOption[] {
  const days: DayOption[] = [];
  const sd = getSantoDomingoNowParts(now);
  const baseUtc = new Date(Date.UTC(sd.year, sd.month - 1, sd.day));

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
    const d = new Date(baseUtc.getTime());
    d.setUTCDate(baseUtc.getUTCDate() + i);
    const yyyy = d.getUTCFullYear();
    const monthIndex = d.getUTCMonth();
    const dayNum = d.getUTCDate();
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(dayNum).padStart(2, '0');
    const dateIso = `${yyyy}-${mm}-${dd}`;
    const weekday = d.getUTCDay(); // 0 = Sunday, 6 = Saturday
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

    const fullDateLabel = `${dayNamesShort[weekday]} ${dayNum} de ${monthNamesShort[monthIndex]} ${yyyy}`;

    days.push({
      dateIso,
      dayNameShort: dayNamesShort[weekday],
      dayNumber: String(dayNum),
      monthShort: monthNamesShort[monthIndex],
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

export function formatHour24To12(hour24: number, minute = 0): string {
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
 * Genera los días de Lunes a Sábado en hora de Santo Domingo (UTC-4) para la semana `weekOffset`.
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

  const sd = getSantoDomingoNowParts(now);
  const baseUtc = new Date(Date.UTC(sd.year, sd.month - 1, sd.day));
  const currentDay = baseUtc.getUTCDay(); // 0=Dom, 1=Lun ... 6=Sab
  const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay;
  const monday = new Date(baseUtc.getTime());
  monday.setUTCDate(baseUtc.getUTCDate() + diffToMonday + weekOffset * 7);

  const days: DayOption[] = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(monday.getTime());
    d.setUTCDate(monday.getUTCDate() + i);
    const yyyy = d.getUTCFullYear();
    const monthIndex = d.getUTCMonth();
    const dayNum = d.getUTCDate();
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(dayNum).padStart(2, '0');
    const dateIso = `${yyyy}-${mm}-${dd}`;
    const weekday = d.getUTCDay();
    const isSaturday = weekday === 6;
    const isHoliday = blockedDays.includes(dateIso);

    days.push({
      dateIso,
      dayNameShort: dayNamesShort[weekday],
      dayNumber: String(dayNum),
      monthShort: monthNamesShort[monthIndex],
      fullDateLabel: `${dayNamesShort[weekday]} ${dayNum} de ${monthNamesShort[monthIndex]} ${yyyy}`,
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
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateIso;
  const [y, m, d] = parts;
  const dateObj = new Date(Date.UTC(y, m - 1, d));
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
  return `${dayNames[dateObj.getUTCDay()]} ${d} ${months[m - 1]} ${y}`;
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

  const safeClientName = sanitizeSingleLine(selection.clientName);
  const safeClientPhone = sanitizeSingleLine(selection.clientPhone);
  const safeSector = sanitizeSingleLine(selection.specificSectorOrAddress);
  const safeNotes = sanitizeMultiline(selection.clientNotes);

  if (safeClientName) {
    lines.push(`• Cliente: ${safeClientName}`);
  }
  if (safeClientPhone) {
    lines.push(`• Teléfono: ${safeClientPhone}`);
  }

  const qty = Math.max(
    1,
    Math.min(
      calculation.maxQuantity,
      Math.floor(Number(selection.quantity) || 1)
    )
  );

  lines.push(
    `• Servicio: ${service.name}`,
    `• Tamaño / Modalidad: ${sizeOption.label}`,
    calculation.pricingMode === 'unit_estimate'
      ? `• Cantidad / Medida: ${qty} ${service.unitLabel}`
      : `• Cantidad: ${qty}`
  );

  if (
    calculation.pricingMode === 'unit_estimate' &&
    sizeOption.confirmedPrice !== null
  ) {
    lines.push(
      `• Tarifa unitaria base: ${formatCurrencyRD(
        sizeOption.confirmedPrice
      )}/${calculation.unitLabelForQty} (requiere cotización)`
    );
  } else if (
    calculation.pricingMode === 'starting_from' &&
    sizeOption.confirmedPrice !== null
  ) {
    lines.push(
      `• Tarifa base: Desde ${formatCurrencyRD(
        sizeOption.confirmedPrice
      )} (requiere cotización)`
    );
  }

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

  if (safeSector) {
    lines.push(`• Sector / Dirección ref.: ${safeSector}`);
  }

  lines.push(`• Estimado referencial: ${calculation.estimatedDisplay}`);

  if (booking.timeLabel && selectedDayLabel) {
    lines.push(`• Fecha y horario preferido: ${selectedDayLabel} a las ${booking.timeLabel}`);
  } else {
    lines.push(`• Fecha y horario preferido: Por coordinar (sujeto a disponibilidad)`);
  }

  if (safeNotes) {
    lines.push(`• Notas adicionales: ${safeNotes}`);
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
