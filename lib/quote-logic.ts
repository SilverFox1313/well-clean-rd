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
  ServiceItem,
  ServiceSizeOption,
  TimeSlotOption,
} from '@/types/wellclean';

const SANTO_DOMINGO_OFFSET_MS = -4 * 60 * 60 * 1000;
const MAX_EDITABLE_CUSTOM_RATE = 10_000_000;
const MAX_SAFE_WHATSAPP_URL_LENGTH = 1900;

const CURRENCY_FORMATTER = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
});

export function formatCurrencyRD(amount: number): string {
  return `RD$${CURRENCY_FORMATTER.format(amount)}`;
}

export function formatQuantityWithUnit(
  qty: number,
  service: ServiceItem,
  sizeOption?: ServiceSizeOption
): string {
  const unit =
    qty === 1
      ? sizeOption?.unitName ?? service.unitLabel
      : service.unitLabel;
  return `${qty} ${unit}`;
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

function stripUnpairedSurrogates(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < value.length ? value.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += value[i] + value[i + 1];
        i++;
      }
    } else if (code < 0xdc00 || code > 0xdfff) {
      out += value[i];
    }
  }
  return out;
}

function sanitizeSingleLine(value?: string): string {
  if (!value) return '';
  return stripUnpairedSurrogates(value)
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .trim();
}

function sanitizeMultiline(value?: string): string {
  if (!value) return '';
  return stripUnpairedSurrogates(value)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n')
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
    } else if (usingEditableDraftRate) {
      estimatedDisplay = hasExtras
        ? `~${baseStr} (tarifa tentativa · sujeta a confirmación + adicionales)`
        : `~${baseStr} (tarifa tentativa · sujeta a confirmación)`;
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

function formatNotesLines(notes: string): string[] {
  if (!notes) return [];
  const rawLines = notes
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (rawLines.length === 0) return [];
  if (rawLines.length === 1) {
    return [`• Notas: ${rawLines[0]}`];
  }
  return ['• Notas:', ...rawLines.map((line) => `  ${line}`)];
}

function buildCoreWhatsAppLines(params: {
  selection: QuoteSelection;
  calculation: QuoteCalculation;
  booking: BookingSlotSelection;
  selectedDayLabel?: string;
  petSelectionExplicit?: boolean;
}): {
  prefixLines: string[];
  safeNotes: string;
  suffixLines: string[];
} {
  const {
    selection,
    calculation,
    booking,
    selectedDayLabel,
    petSelectionExplicit = true,
  } = params;
  const { service, sizeOption, zone } = calculation;

  const prefixLines: string[] = [
    `Hola ${BUSINESS_INFO.brandName}, solicito cotización / reserva:`,
    '',
  ];

  const safeClientName = sanitizeSingleLine(selection.clientName);
  const safeClientPhone = sanitizeSingleLine(selection.clientPhone);
  const safeSector = sanitizeSingleLine(selection.specificSectorOrAddress);
  const safeNotes = sanitizeMultiline(selection.clientNotes);

  if (safeClientName) {
    prefixLines.push(`• Cliente: ${safeClientName}`);
  }
  if (safeClientPhone) {
    prefixLines.push(`• Teléfono: ${safeClientPhone}`);
  }

  const qty = Math.max(
    1,
    Math.min(
      calculation.maxQuantity,
      Math.floor(Number(selection.quantity) || 1)
    )
  );

  prefixLines.push(
    `• Servicio: ${service.name}`,
    `• Opción: ${sizeOption.label}`,
    calculation.pricingMode === 'unit_estimate'
      ? `• Medida / Cant.: ${formatQuantityWithUnit(qty, service, sizeOption)}`
      : `• Cantidad: ${qty}`
  );

  if (
    calculation.pricingMode === 'unit_estimate' &&
    sizeOption.confirmedPrice !== null
  ) {
    prefixLines.push(
      `• Tarifa base: ${formatCurrencyRD(
        sizeOption.confirmedPrice
      )}/${calculation.unitLabelForQty} (req. cotización)`
    );
  } else if (
    calculation.pricingMode === 'starting_from' &&
    sizeOption.confirmedPrice !== null
  ) {
    prefixLines.push(
      `• Tarifa base: Desde ${formatCurrencyRD(
        sizeOption.confirmedPrice
      )} (req. cotización)`
    );
  } else if (
    calculation.usingEditableDraftRate &&
    selection.editableCustomRate !== null
  ) {
    prefixLines.push(
      `• Tarifa tentativa (cliente): ${formatCurrencyRD(
        selection.editableCustomRate
      )} c/u × ${qty} (sujeta a confirmación)`
    );
  }

  if (service.supportsCarpetMode) {
    const effectiveCarpetMode = selection.carpetMode ?? 'profundo_retiro';
    const carpetModeText =
      effectiveCarpetMode === 'profundo_retiro'
        ? 'Lavado profundo con retiro (7 días, sin dom/feriados/lluvia)'
        : 'Mantenimiento en sitio (queda húmeda)';
    prefixLines.push(`• Modalidad alfombra: ${carpetModeText}`);
  }

  if (service.supportsPetAddon) {
    if (selection.hasPetStainsOrOdor) {
      prefixLines.push(
        '• Mascotas/orina: Sí (productos especiales · adicional por confirmar)'
      );
    } else if (!petSelectionExplicit) {
      prefixLines.push('• Mascotas/orina: Por confirmar (sin marcar)');
    } else {
      prefixLines.push('• Mascotas/orina: No');
    }
  }

  const cleanZoneName =
    zone.id === 'zona-metropolitana' ? 'Zona Metropolitana' : zone.name;
  prefixLines.push(`• Zona: ${cleanZoneName} (${calculation.transferDisplay})`);

  if (safeSector) {
    prefixLines.push(`• Sector / Ref.: ${safeSector}`);
  }

  prefixLines.push(`• Estimado: ${calculation.estimatedDisplay}`);

  const resolvedDayLabel =
    sanitizeSingleLine(selectedDayLabel) ||
    (booking.dateIso ? formatIsoDateShort(booking.dateIso) : '');

  if (resolvedDayLabel && booking.timeLabel) {
    prefixLines.push(
      `• Fecha y hora: ${resolvedDayLabel} a las ${booking.timeLabel}`
    );
  } else if (resolvedDayLabel) {
    prefixLines.push(
      `• Fecha y hora: ${resolvedDayLabel} · horario por coordinar`
    );
  } else {
    prefixLines.push(
      '• Fecha y hora: Por coordinar (sujeto a disponibilidad)'
    );
  }

  const suffixLines = [
    '',
    'Confirmo disponibilidad de corriente eléctrica y agua en el lugar.',
  ];

  return { prefixLines, safeNotes, suffixLines };
}

function fitMessageToSafeUrlLength(
  prefixLines: string[],
  safeNotes: string,
  suffixLines: string[]
): string {
  const assemble = (notesText: string) =>
    [...prefixLines, ...formatNotesLines(notesText), ...suffixLines].join('\n');

  const fullMessage = assemble(safeNotes);
  if (!safeNotes) return fullMessage;

  const baseWaLength = `https://wa.me/${BUSINESS_INFO.whatsappInternational}?text=`.length;
  if (baseWaLength + encodeURIComponent(fullMessage).length <= MAX_SAFE_WHATSAPP_URL_LENGTH) {
    return fullMessage;
  }

  const codePoints = Array.from(safeNotes);
  let low = 0;
  let high = codePoints.length;
  let bestNotes = '';

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const candidateNotes =
      mid === 0 ? '' : `${codePoints.slice(0, mid).join('').trimEnd()}…`;
    const candidateMsg = assemble(candidateNotes);
    const totalLen = baseWaLength + encodeURIComponent(candidateMsg).length;

    if (totalLen <= MAX_SAFE_WHATSAPP_URL_LENGTH) {
      bestNotes = candidateNotes;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return assemble(bestNotes);
}

export function buildWhatsAppMessage(params: {
  selection: QuoteSelection;
  calculation: QuoteCalculation;
  booking: BookingSlotSelection;
  selectedDayLabel?: string;
  petSelectionExplicit?: boolean;
}): string {
  const { prefixLines, safeNotes, suffixLines } = buildCoreWhatsAppLines(params);
  return fitMessageToSafeUrlLength(prefixLines, safeNotes, suffixLines);
}

export function buildWhatsAppUrl(message: string): string {
  const safeMessage = stripUnpairedSurrogates(message);
  const encoded = encodeURIComponent(safeMessage);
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
