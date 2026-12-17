'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Info,
  Lock,
  MessageCircle,
  X,
} from 'lucide-react';
import {
  BUSINESS_INFO,
  COVERAGE_ZONES,
  SERVICES_CATALOG,
} from '@/data/wellclean-config';
import {
  AVAILABILITY_UPDATED_EVENT,
  AvailabilityConflictError,
  localAvailabilityService,
} from '@/lib/availability-service';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  calculateQuote,
  formatCurrencyRD,
  formatIsoDateShort,
  formatQuantityWithUnit,
  formatSizeOptionPriceSuffix,
  generateSlotsForDay,
  generateUpcomingDays,
} from '@/lib/quote-logic';
import type {
  BookingSlotSelection,
  CarpetWashMode,
  QuoteSelection,
} from '@/types/wellclean';

interface QuoteBookingDraft extends BookingSlotSelection {
  dayLabel?: string;
}

interface QuoteAndBookingSectionProps {
  selection: QuoteSelection;
  onChangeSelection: (updater: (prev: QuoteSelection) => QuoteSelection) => void;
  onUserBookingChange?: (draft: QuoteBookingDraft) => void;
}

const PHONE_CHARS_RE = /^[+\d\s().-]{7,30}$/;
const MAX_EDITABLE_CUSTOM_RATE = 10_000_000;

function buildDefaultQuoteSelection(): QuoteSelection {
  const defaultService = SERVICES_CATALOG[0];
  const defaultZone = COVERAGE_ZONES[0];
  return {
    serviceId: defaultService.id,
    sizeOptionId: defaultService.sizeOptions[0].id,
    quantity: 1,
    carpetMode: defaultService.supportsCarpetMode
      ? 'profundo_retiro'
      : undefined,
    hasPetStainsOrOdor: false,
    zoneId: defaultZone.id,
    specificSectorOrAddress: '',
    editableCustomRate: null,
    clientNotes: '',
    clientName: '',
    clientPhone: '',
  };
}

interface BookingConfirmationSnapshot {
  clientName: string;
  clientPhone: string;
  serviceDisplay: string;
  zoneDisplay: string;
  dateDisplay: string;
  timeDisplay: string;
  estimatedDisplay: string;
  hasSelectedSlot: boolean;
  whatsappUrl: string;
}

export default function QuoteAndBookingSection({
  selection,
  onChangeSelection,
  onUserBookingChange,
}: QuoteAndBookingSectionProps) {
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [blockedSlotIds, setBlockedSlotIds] = useState<string[]>([]);
  const [holidayIsos, setHolidayIsos] = useState<string[]>([]);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingErrorState, setBookingErrorState] = useState<{
    fingerprint: string;
    message: string;
  } | null>(null);
  const [confirmationModal, setConfirmationModal] =
    useState<BookingConfirmationSnapshot | null>(null);

  const [selectedDateIso, setSelectedDateIso] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<{
    id: string;
    label: string;
  } | null>(null);

  const copyTimerRef = useRef<number | null>(null);
  const lastFocusSyncRef = useRef<number>(0);

  const selectionFingerprint = `${selection.serviceId}|${selection.sizeOptionId}|${selection.quantity}|${selection.carpetMode ?? ''}|${selection.hasPetStainsOrOdor}|${selection.zoneId}|${selection.specificSectorOrAddress}|${selection.editableCustomRate ?? ''}|${selection.clientNotes}|${selection.clientName ?? ''}|${selection.clientPhone ?? ''}`;

  const bookingError =
    bookingErrorState && bookingErrorState.fingerprint === selectionFingerprint
      ? bookingErrorState.message
      : null;

  const isConfirmationModalOpen = confirmationModal !== null;

  useEffect(() => {
    if (!isConfirmationModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setConfirmationModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isConfirmationModalOpen]);

  useEffect(() => {
    let active = true;
    const syncAvailability = async () => {
      try {
        const snapshot = await localAvailabilityService.getSnapshot();
        if (!active) return;
        setBlockedSlotIds(snapshot.blockedSlots);
        setHolidayIsos(snapshot.blockedDays);
      } catch {
        // Mantiene disponibilidad base si falla la red
      } finally {
        if (active) {
          setNowMs(Date.now());
        }
      }
    };

    void syncAvailability();

    const handleExternalUpdate = () => {
      void syncAvailability();
    };

    const handleFocusRefresh = () => {
      const now = Date.now();
      if (now - lastFocusSyncRef.current < 4000) return;
      lastFocusSyncRef.current = now;
      void syncAvailability();
    };

    window.addEventListener(AVAILABILITY_UPDATED_EVENT, handleExternalUpdate);
    window.addEventListener('storage', handleExternalUpdate);
    window.addEventListener('focus', handleFocusRefresh);
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);

    return () => {
      active = false;
      window.removeEventListener(
        AVAILABILITY_UPDATED_EVENT,
        handleExternalUpdate
      );
      window.removeEventListener('storage', handleExternalUpdate);
      window.removeEventListener('focus', handleFocusRefresh);
      window.clearInterval(timer);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const upcomingDays = useMemo(() => {
    if (nowMs === null) return [];
    return generateUpcomingDays(new Date(nowMs), 14, holidayIsos);
  }, [nowMs, holidayIsos]);

  const activeDay = useMemo(() => {
    if (nowMs === null || upcomingDays.length === 0) return undefined;
    const chosen = upcomingDays.find(
      (d) => d.dateIso === selectedDateIso && !d.isClosedDay
    );
    if (chosen) return chosen;

    const firstOpenWithSlot = upcomingDays.find((day) => {
      if (day.isClosedDay) return false;
      const slots = generateSlotsForDay(day, new Date(nowMs), blockedSlotIds);
      return slots.some((s) => s.isAvailable);
    });

    return (
      firstOpenWithSlot ??
      upcomingDays.find((d) => !d.isClosedDay) ??
      upcomingDays[0]
    );
  }, [upcomingDays, selectedDateIso, nowMs, blockedSlotIds]);

  const activeDayDateIso = activeDay?.dateIso ?? '';

  useEffect(() => {
    if (!activeDayDateIso) return;
    let active = true;

    const syncDateAvailability = async () => {
      try {
        const availability =
          await localAvailabilityService.getAvailabilityForDate(
            activeDayDateIso
          );
        if (!active) return;
        setHolidayIsos(availability.blockedDays);
        setBlockedSlotIds((prev) => {
          const otherDays = prev.filter(
            (id) => !id.startsWith(activeDayDateIso)
          );
          return Array.from(
            new Set([...otherDays, ...availability.blockedSlots])
          );
        });
      } catch {
        // Mantiene disponibilidad actual si falla la red
      }
    };

    void syncDateAvailability();

    return () => {
      active = false;
    };
  }, [activeDayDateIso]);

  const daySlots = useMemo(() => {
    if (!activeDay || nowMs === null) return [];
    return generateSlotsForDay(activeDay, new Date(nowMs), blockedSlotIds);
  }, [activeDay, nowMs, blockedSlotIds]);

  const booking: BookingSlotSelection = useMemo(() => {
    if (!activeDay || !selectedSlot) {
      return {
        dateIso: activeDay?.dateIso ?? '',
        timeSlotId: null,
        timeLabel: null,
      };
    }
    const validSlot = daySlots.find(
      (s) => s.id === selectedSlot.id && s.isAvailable
    );
    return {
      dateIso: activeDay.dateIso,
      timeSlotId: validSlot ? validSlot.id : null,
      timeLabel: validSlot ? validSlot.timeLabel : null,
    };
  }, [activeDay, daySlots, selectedSlot]);

  const calculation = useMemo(() => calculateQuote(selection), [selection]);
  const currentService = calculation.service;

  const whatsappMessage = useMemo(
    () =>
      buildWhatsAppMessage({
        selection,
        calculation,
        booking,
        selectedDayLabel: activeDay?.fullDateLabel,
      }),
    [selection, calculation, booking, activeDay]
  );

  const whatsappUrl = useMemo(
    () => buildWhatsAppUrl(whatsappMessage),
    [whatsappMessage]
  );

  const handleServiceChange = (serviceId: string) => {
    const nextService =
      SERVICES_CATALOG.find((s) => s.id === serviceId) ?? SERVICES_CATALOG[0];
    const nextMaxQty =
      nextService.sizeOptions[0].maxQuantity ?? nextService.maxQuantity ?? 20;
    onChangeSelection((prev) => ({
      ...prev,
      serviceId: nextService.id,
      sizeOptionId: nextService.sizeOptions[0].id,
      quantity: Math.max(1, Math.min(nextMaxQty, prev.quantity)),
      carpetMode: nextService.supportsCarpetMode
        ? prev.carpetMode ?? 'profundo_retiro'
        : undefined,
      hasPetStainsOrOdor: nextService.supportsPetAddon
        ? prev.hasPetStainsOrOdor
        : false,
      editableCustomRate: null,
    }));
  };

  const handleRegisterBooking = async () => {
    if (!activeDay || bookingSubmitting) return;
    if (activeDay.isClosedDay) {
      setBookingErrorState({
        fingerprint: selectionFingerprint,
        message: 'No hay un día laboral disponible seleccionado. Elige otra fecha.',
      });
      return;
    }

    const trimmedName = (selection.clientName ?? '').trim();
    const trimmedPhone = (selection.clientPhone ?? '').trim();

    if (booking.timeSlotId) {
      if (
        Array.from(trimmedName).length < 2 ||
        !/[\p{L}\p{N}]/u.test(trimmedName)
      ) {
        setBookingErrorState({
          fingerprint: selectionFingerprint,
          message:
            'Ingresa tu nombre (mínimo 2 caracteres) para apartar un bloque horario.',
        });
        return;
      }

      const digits = trimmedPhone.replace(/\D/g, '');
      if (
        !trimmedPhone ||
        !PHONE_CHARS_RE.test(trimmedPhone) ||
        digits.length < 7 ||
        digits.length > 15
      ) {
        setBookingErrorState({
          fingerprint: selectionFingerprint,
          message:
            'Ingresa un número de WhatsApp o teléfono válido (mín. 7 dígitos) para apartar un bloque horario.',
        });
        return;
      }
    } else if (trimmedPhone) {
      const digits = trimmedPhone.replace(/\D/g, '');
      if (
        !PHONE_CHARS_RE.test(trimmedPhone) ||
        digits.length < 7 ||
        digits.length > 15
      ) {
        setBookingErrorState({
          fingerprint: selectionFingerprint,
          message:
            'El número de WhatsApp o teléfono ingresado no parece válido (usa solo números, espacios o guiones, mín. 7 dígitos).',
        });
        return;
      }
    }

    setBookingErrorState(null);
    setConfirmationModal(null);
    setBookingSubmitting(true);

    const submitFingerprint = selectionFingerprint;
    const reservedWhatsappUrl = whatsappUrl;
    const reservedDayLabel = activeDay.fullDateLabel;
    const reservedSlotId = booking.timeSlotId;
    const reservedTimeLabel = booking.timeLabel;
    const safeQuantity = Math.max(
      1,
      Math.min(
        calculation.maxQuantity,
        Math.floor(Number(selection.quantity) || 1)
      )
    );
    const effectiveCarpetMode = selection.carpetMode ?? 'profundo_retiro';
    const registeredSizeLabel = calculation.service.supportsCarpetMode
      ? `${calculation.sizeOption.label} (${
          effectiveCarpetMode === 'profundo_retiro'
            ? 'Profundo con retiro'
            : 'Mantenimiento en sitio'
        })`
      : calculation.sizeOption.label;
    const registeredQtyText =
      calculation.pricingMode === 'unit_estimate'
        ? formatQuantityWithUnit(
            safeQuantity,
            calculation.service,
            calculation.sizeOption
          )
        : safeQuantity > 1
        ? `×${safeQuantity}`
        : '';

    try {
      const createdAppointment = await localAvailabilityService.createAppointment({
        clientName: selection.clientName?.trim() || 'Cliente Web',
        clientPhone: trimmedPhone,
        serviceId: calculation.service.id,
        serviceName: calculation.service.name,
        sizeOptionId: calculation.sizeOption.id,
        sizeLabel: registeredSizeLabel,
        quantity: safeQuantity,
        carpetMode: calculation.service.supportsCarpetMode
          ? effectiveCarpetMode
          : undefined,
        editableCustomRate: calculation.usingEditableDraftRate
          ? selection.editableCustomRate
          : null,
        zoneId: calculation.zone.id,
        zoneName: calculation.zone.name,
        sectorOrAddress: selection.specificSectorOrAddress.trim(),
        estimatedDisplay: calculation.estimatedDisplay,
        hasPetAddon:
          calculation.service.supportsPetAddon &&
          Boolean(selection.hasPetStainsOrOdor),
        dateIso: activeDay.dateIso,
        timeSlotId: reservedSlotId,
        timeLabel: reservedTimeLabel,
        status: 'pendiente',
        source: 'web',
        notes: selection.clientNotes.trim(),
      });

      if (reservedSlotId) {
        setBlockedSlotIds((prev) =>
          Array.from(new Set([...prev, reservedSlotId]))
        );
      }

      const resolvedServiceDisplay = registeredQtyText
        ? `${createdAppointment.serviceName} · ${createdAppointment.sizeLabel} (${registeredQtyText})`
        : `${createdAppointment.serviceName} · ${createdAppointment.sizeLabel}`;

      const cleanCreatedZone =
        createdAppointment.zoneId === 'zona-metropolitana'
          ? 'Zona Metropolitana'
          : createdAppointment.zoneName;
      const resolvedZoneDisplay = createdAppointment.sectorOrAddress
        ? `${cleanCreatedZone} · ${createdAppointment.sectorOrAddress}`
        : cleanCreatedZone;

      const resolvedDateDisplay =
        createdAppointment.dateIso === activeDay.dateIso
          ? reservedDayLabel
          : formatIsoDateShort(createdAppointment.dateIso);

      const snapshotForModal: BookingConfirmationSnapshot = {
        clientName: createdAppointment.clientName,
        clientPhone: createdAppointment.clientPhone,
        serviceDisplay: resolvedServiceDisplay,
        zoneDisplay: resolvedZoneDisplay,
        dateDisplay: resolvedDateDisplay,
        timeDisplay: createdAppointment.timeLabel ?? 'Por coordinar',
        estimatedDisplay: createdAppointment.estimatedDisplay,
        hasSelectedSlot: Boolean(createdAppointment.timeLabel),
        whatsappUrl: reservedWhatsappUrl,
      };

      // 1) Guardar snapshot independiente para el modal antes de limpiar el formulario
      setConfirmationModal(snapshotForModal);

      // 2) Limpiar errores, estado de copiado, día/horario y parámetros del cotizador/contacto
      setBookingErrorState(null);
      setCopiedMessage(false);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      setSelectedDateIso('');
      setSelectedSlot(null);
      onChangeSelection(() => buildDefaultQuoteSelection());
      onUserBookingChange?.({
        dateIso: '',
        dayLabel: undefined,
        timeSlotId: null,
        timeLabel: null,
      });
    } catch (err) {
      const msg =
        err instanceof AvailabilityConflictError
          ? err.message
          : 'No se pudo registrar la reserva. Intenta nuevamente o escríbenos por WhatsApp.';
      setBookingErrorState({
        fingerprint: submitFingerprint,
        message: msg,
      });
      setSelectedSlot(null);
      onUserBookingChange?.({
        dateIso: selectedDateIso ? activeDay.dateIso : '',
        dayLabel: selectedDateIso ? activeDay.fullDateLabel : undefined,
        timeSlotId: null,
        timeLabel: null,
      });
      try {
        const snapshot = await localAvailabilityService.getSnapshot();
        setBlockedSlotIds(snapshot.blockedSlots);
        setHolidayIsos(snapshot.blockedDays);
      } catch {
        // Mantiene estado actual si falla la recarga de disponibilidad
      }
    } finally {
      setBookingSubmitting(false);
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopiedMessage(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedMessage(false);
        copyTimerRef.current = null;
      }, 2200);
    } catch {
      // Fallback silencioso si el navegador restringe clipboard
    }
  };

  const cleanZoneName =
    calculation.zone.id === 'zona-metropolitana'
      ? 'Zona Metropolitana'
      : calculation.zone.name;

  return (
    <section
      id="cotizador"
      className="border-b border-slate-200 bg-slate-50 py-9 pb-16 md:py-20 dark:border-slate-800/80 dark:bg-[#06090c]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs sm:text-sm font-medium text-[#0D77A8] dark:text-[#08AFEB]">
            Cotizador y Agenda
          </p>
          <h2 className="mt-1 md:mt-2 font-display text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Calcula tu estimado, elige fecha y envía tu solicitud a WhatsApp.
          </h2>
          <p className="mt-1.5 md:mt-3 text-xs sm:text-sm md:text-base text-slate-600 dark:text-slate-400">
            Horarios sujetos a jornada laboral, domingos cerrados y mín. 12h de anticipación.
          </p>
        </div>

        <div className="mt-5 md:mt-10 grid grid-cols-1 gap-4 md:gap-8 lg:grid-cols-12 lg:items-start">
          {/* Columna izquierda: Configuración de cotización y agenda */}
          <div className="space-y-4 md:space-y-8 lg:col-span-7">
            {/* BLOQUE 1: Servicio y detalles */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-7 dark:border-slate-800 dark:bg-[#0e151b]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 md:pb-4 dark:border-slate-800">
                <h3 className="font-display text-base md:text-lg font-semibold text-slate-900 dark:text-slate-100">
                  1. Servicio, tamaño y extras
                </h3>
                <span className="font-mono text-[11px] md:text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                  Mín. {currentService.minDurationMinutes} min
                </span>
              </div>

              <div className="mt-3.5 md:mt-5 space-y-3 md:space-y-5">
                {/* Selector de servicio */}
                <div className="min-w-0">
                  <label
                    htmlFor="quote-service"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Tipo de servicio
                  </label>
                  <select
                    id="quote-service"
                    value={selection.serviceId}
                    onChange={(e) => handleServiceChange(e.target.value)}
                    className="mt-1 md:mt-2 min-h-[40px] md:min-h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 md:px-3.5 py-2 md:py-2.5 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/25"
                  >
                    {SERVICES_CATALOG.map((service) => (
                      <option key={service.id} value={service.id}>
                        {service.name}
                        {service.confirmedLabel
                          ? ` (${service.confirmedLabel})`
                          : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tamaño / configuración y cantidad */}
                <div className="grid grid-cols-1 gap-3 md:gap-4 sm:grid-cols-12">
                  <div className="min-w-0 sm:col-span-8">
                    <label
                      htmlFor="quote-size"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Tamaño / Modalidad
                    </label>
                    <select
                      id="quote-size"
                      value={selection.sizeOptionId}
                      onChange={(e) =>
                        onChangeSelection((prev) => ({
                          ...prev,
                          sizeOptionId: e.target.value,
                          editableCustomRate: null,
                        }))
                      }
                      className="mt-1 md:mt-2 min-h-[40px] md:min-h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 md:px-3.5 py-2 md:py-2.5 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/25"
                    >
                      {currentService.sizeOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                          {formatSizeOptionPriceSuffix(opt)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0 sm:col-span-4">
                    <label
                      htmlFor="quote-qty"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Cantidad ({currentService.unitLabel})
                    </label>
                    <div className="mt-1 md:mt-2 flex min-h-[40px] md:min-h-[46px] items-center justify-between rounded-xl border border-slate-300 bg-white px-1.5 md:px-2 dark:border-slate-700/80 dark:bg-[#080d12]">
                      <button
                        type="button"
                        aria-label="Disminuir cantidad"
                        onClick={() =>
                          onChangeSelection((prev) => ({
                            ...prev,
                            quantity: Math.max(1, prev.quantity - 1),
                          }))
                        }
                        className="flex h-8 w-8 md:h-10 md:w-10 shrink-0 items-center justify-center rounded-lg text-base md:text-lg font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#131d26]"
                      >
                        -
                      </button>
                      <input
                        id="quote-qty"
                        type="number"
                        min={1}
                        max={calculation.maxQuantity}
                        value={selection.quantity}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          if (!Number.isFinite(raw)) return;
                          const clamped = Math.max(
                            1,
                            Math.min(calculation.maxQuantity, Math.floor(raw))
                          );
                          onChangeSelection((prev) => ({
                            ...prev,
                            quantity: clamped,
                          }));
                        }}
                        className="w-12 bg-transparent text-center font-mono text-sm font-semibold tabular-nums text-slate-900 focus:outline-none dark:text-slate-100 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        aria-label="Aumentar cantidad"
                        onClick={() =>
                          onChangeSelection((prev) => ({
                            ...prev,
                            quantity: Math.min(
                              calculation.maxQuantity,
                              prev.quantity + 1
                            ),
                          }))
                        }
                        className="flex h-8 w-8 md:h-10 md:w-10 shrink-0 items-center justify-center rounded-lg text-base md:text-lg font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#131d26]"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* Modalidad específica para alfombras */}
                {currentService.supportsCarpetMode && (
                  <div>
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Modalidad de lavado de alfombra
                    </p>
                    <div className="mt-1.5 md:mt-2 grid grid-cols-1 gap-2 md:gap-2.5 sm:grid-cols-2">
                      {(
                        [
                          {
                            id: 'profundo_retiro' as CarpetWashMode,
                            title: 'Lavado profundo con retiro',
                            desc: 'Entrega lavada y seca (7 días sin dom/feriados/lluvia).',
                          },
                          {
                            id: 'mantenimiento_en_sitio' as CarpetWashMode,
                            title: 'Mantenimiento en el lugar',
                            desc: 'Se realiza en sitio y queda húmeda (~5h secado prom.).',
                          },
                        ] as const
                      ).map((mode) => {
                        const active =
                          (selection.carpetMode ?? 'profundo_retiro') === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() =>
                              onChangeSelection((prev) => ({
                                ...prev,
                                carpetMode: mode.id,
                              }))
                            }
                            className={`flex min-h-[42px] md:min-h-[48px] flex-col items-start rounded-xl border p-2.5 md:p-3.5 text-left transition-colors ${
                              active
                                ? 'border-cyan-700 bg-cyan-50 text-slate-900 dark:border-cyan-400/70 dark:bg-cyan-500/15 dark:text-slate-100'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-200 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80'
                            }`}
                          >
                            <span className="text-xs md:text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {mode.title}
                            </span>
                            <span className="mt-0.5 md:mt-1 text-[11px] md:text-xs leading-snug text-slate-600 dark:text-slate-400">
                              {mode.desc}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Campo editable opcional cuando el servicio/opción aún no tiene tarifa confirmada */}
                {calculation.sizeOption.confirmedPrice === null && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 md:p-4 dark:border-slate-700 dark:bg-[#091016]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="editable-rate"
                        className="text-xs font-medium text-slate-800 dark:text-slate-200"
                      >
                        <span className="md:hidden">Tarifa referencial (opcional)</span>
                        <span className="hidden md:inline">
                          Tarifa de referencia editable (opcional / pendiente de confirmación)
                        </span>
                      </label>
                      <span className="hidden md:inline text-[11px] text-slate-500 dark:text-slate-400">
                        Uso opcional
                      </span>
                    </div>
                    <p className="mt-1 hidden md:block text-xs text-slate-600 dark:text-slate-400">
                      Este servicio aún figura como &ldquo;Cotización por confirmar&rdquo;. Si ya
                      recibiste un monto por WhatsApp o deseas probar una tarifa de
                      referencia en RD$, ingrésala aquí:
                    </p>
                    <div className="mt-1.5 md:mt-2.5 flex items-center gap-2">
                      <span className="font-mono text-xs md:text-sm text-slate-600 dark:text-slate-400">
                        RD$
                      </span>
                      <input
                        id="editable-rate"
                        type="number"
                        min={0}
                        max={MAX_EDITABLE_CUSTOM_RATE}
                        step={100}
                        placeholder="Monto por confirmar"
                        value={
                          selection.editableCustomRate !== null
                            ? selection.editableCustomRate
                            : ''
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '') {
                            onChangeSelection((prev) => ({
                              ...prev,
                              editableCustomRate: null,
                            }));
                            return;
                          }
                          const parsed = Number(val);
                          if (
                            !Number.isFinite(parsed) ||
                            parsed < 0 ||
                            parsed > MAX_EDITABLE_CUSTOM_RATE
                          ) {
                            return;
                          }
                          onChangeSelection((prev) => ({
                            ...prev,
                            editableCustomRate: parsed,
                          }));
                        }}
                        className="min-h-[38px] md:min-h-[44px] w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 md:py-2 font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
                      />
                    </div>
                  </div>
                )}

                {/* Extra por orina y pelos de mascotas */}
                {currentService.supportsPetAddon && (
                  <label className="flex min-h-[42px] md:min-h-[48px] cursor-pointer items-center md:items-start gap-2.5 md:gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 md:p-3.5 transition-colors hover:border-slate-300 dark:border-slate-700 dark:bg-[#131d26] dark:hover:border-cyan-400/50">
                    <input
                      type="checkbox"
                      checked={selection.hasPetStainsOrOdor}
                      onChange={(e) =>
                        onChangeSelection((prev) => ({
                          ...prev,
                          hasPetStainsOrOdor: e.target.checked,
                        }))
                      }
                      className="md:mt-0.5 h-4 w-4 md:h-5 md:w-5 shrink-0 rounded border-slate-300 bg-white accent-cyan-700 dark:border-slate-600 dark:bg-[#080d12] dark:accent-cyan-400"
                    />
                    <span className="min-w-0 text-xs md:text-sm text-slate-800 dark:text-slate-100">
                      <span className="font-medium block">
                        ¿Presenta orina o pelos de mascotas?
                      </span>
                      <span className="mt-0.5 block text-[11px] md:text-xs text-slate-600 dark:text-slate-400">
                        <span className="md:hidden">Costo adicional por confirmar.</span>
                        <span className="hidden md:inline">
                          Requiere productos especiales y tiene un costo adicional por
                          confirmar.
                        </span>
                      </span>
                    </span>
                  </label>
                )}

                {/* Zona de cobertura */}
                <div className="min-w-0">
                  <label
                    htmlFor="quote-zone"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Zona o provincia
                  </label>
                  <select
                    id="quote-zone"
                    value={selection.zoneId}
                    onChange={(e) =>
                      onChangeSelection((prev) => ({
                        ...prev,
                        zoneId: e.target.value,
                      }))
                    }
                    className="mt-1 md:mt-2 min-h-[40px] md:min-h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 md:px-3.5 py-2 md:py-2.5 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/25"
                  >
                    {COVERAGE_ZONES.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.id === 'zona-metropolitana'
                          ? 'Zona Metropolitana (RD$0)'
                          : `${z.name} (+ Traslado)`}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Bloque para datos de contacto y ubicación */}
                <div className="space-y-2.5 md:space-y-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 md:rounded-none md:border-0 md:bg-transparent md:p-0 dark:border-slate-800 dark:bg-[#091016] md:dark:bg-transparent">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 md:hidden">
                    {booking.timeSlotId
                      ? 'Datos obligatorios para apartar horario'
                      : 'Datos opcionales de contacto y ubicación'}
                  </p>

                  <div className="grid grid-cols-2 gap-2.5 md:gap-4">
                    <div className="min-w-0">
                      <label
                        htmlFor="quote-client-name"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        <span className="md:hidden">
                          {booking.timeSlotId ? 'Nombre *' : 'Nombre'}
                        </span>
                        <span className="hidden md:inline">
                          {booking.timeSlotId
                            ? 'Tu nombre * (obligatorio para apartar)'
                            : 'Tu nombre (recomendado)'}
                        </span>
                      </label>
                      <input
                        id="quote-client-name"
                        type="text"
                        required={Boolean(booking.timeSlotId)}
                        maxLength={100}
                        placeholder="Ej: Laura M."
                        value={selection.clientName ?? ''}
                        onChange={(e) =>
                          onChangeSelection((prev) => ({
                            ...prev,
                            clientName: e.target.value,
                          }))
                        }
                        className="mt-1 md:mt-2 min-h-[38px] md:min-h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2.5 md:px-3.5 py-1.5 md:py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/25"
                      />
                    </div>

                    <div className="min-w-0">
                      <label
                        htmlFor="quote-client-phone"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        <span className="md:hidden">
                          {booking.timeSlotId ? 'WhatsApp *' : 'WhatsApp'}
                        </span>
                        <span className="hidden md:inline">
                          {booking.timeSlotId
                            ? 'Tu WhatsApp o teléfono * (obligatorio)'
                            : 'Tu WhatsApp o teléfono (recomendado)'}
                        </span>
                      </label>
                      <input
                        id="quote-client-phone"
                        type="tel"
                        required={Boolean(booking.timeSlotId)}
                        maxLength={30}
                        placeholder="809-555-1234"
                        value={selection.clientPhone ?? ''}
                        onChange={(e) =>
                          onChangeSelection((prev) => ({
                            ...prev,
                            clientPhone: e.target.value,
                          }))
                        }
                        className="mt-1 md:mt-2 min-h-[38px] md:min-h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2.5 md:px-3.5 py-1.5 md:py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/25"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-4">
                    <div className="min-w-0">
                      <label
                        htmlFor="quote-sector"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        <span className="md:hidden">Sector o referencia</span>
                        <span className="hidden md:inline">
                          Sector o dirección de referencia (opcional)
                        </span>
                      </label>
                      <input
                        id="quote-sector"
                        type="text"
                        maxLength={160}
                        placeholder="Ej: Piantini, Alma Rosa..."
                        value={selection.specificSectorOrAddress}
                        onChange={(e) =>
                          onChangeSelection((prev) => ({
                            ...prev,
                            specificSectorOrAddress: e.target.value,
                          }))
                        }
                        className="mt-1 md:mt-2 min-h-[38px] md:min-h-[46px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 md:px-3.5 py-1.5 md:py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/25"
                      />
                    </div>

                    <div className="min-w-0">
                      <label
                        htmlFor="quote-notes"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        <span className="md:hidden">Detalles o manchas</span>
                        <span className="hidden md:inline">
                          Detalles de condición o manchas (opcional)
                        </span>
                      </label>
                      <textarea
                        id="quote-notes"
                        rows={2}
                        maxLength={500}
                        placeholder="Ej: Tela lino, manchas puntuales, piso 4..."
                        value={selection.clientNotes}
                        onChange={(e) =>
                          onChangeSelection((prev) => ({
                            ...prev,
                            clientNotes: e.target.value,
                          }))
                        }
                        className="mt-1 md:mt-2 h-[38px] md:h-auto w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 md:px-3.5 py-1.5 md:py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/25"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* BLOQUE 2: Selector de fecha y horario */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 md:p-7 dark:border-slate-800 dark:bg-[#0e151b]">
              <div className="border-b border-slate-200 pb-3 md:pb-4 dark:border-slate-800">
                <h3 className="font-display text-base md:text-lg font-semibold text-slate-900 dark:text-slate-100">
                  2. Fecha y horario preferido
                </h3>
                <p className="mt-1 text-[11px] md:text-xs text-slate-600 dark:text-slate-400">
                  L–V 9am–6pm · Sáb 9am–1pm · Mín. 12h previas · Domingos cerrados
                </p>
              </div>

              {/* Selector horizontal de días (optimizado para pulgar) */}
              <div className="mt-3.5 md:mt-5">
                <p className="mb-2 md:mb-2.5 flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <CalendarDays
                    className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400"
                    aria-hidden="true"
                  />
                  <span>Selecciona un día (próximos 14 días)</span>
                </p>

                <div className="flex gap-1.5 md:gap-2 overflow-x-auto pb-1.5 md:pb-2">
                  {upcomingDays.length === 0
                    ? Array.from({ length: 7 }).map((_, idx) => (
                        <div
                          key={idx}
                          aria-hidden="true"
                          className="h-[58px] min-w-[62px] md:h-[72px] md:min-w-[76px] shrink-0 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-[#080d12]"
                        />
                      ))
                    : upcomingDays.map((day) => {
                        const isSelected = activeDay?.dateIso === day.dateIso;
                        return (
                          <button
                            key={day.dateIso}
                            type="button"
                            disabled={day.isClosedDay}
                            onClick={() => {
                              setSelectedDateIso(day.dateIso);
                              setSelectedSlot(null);
                              setBookingErrorState(null);
                              onUserBookingChange?.({
                                dateIso: day.dateIso,
                                dayLabel: day.fullDateLabel,
                                timeSlotId: null,
                                timeLabel: null,
                              });
                            }}
                            className={`flex min-h-[58px] min-w-[62px] md:min-h-[72px] md:min-w-[76px] shrink-0 flex-col items-center justify-center rounded-xl border px-2 py-1.5 md:px-3 md:py-2 text-center transition-colors ${
                              day.isClosedDay
                                ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-[#080d12] dark:text-slate-600'
                                : isSelected
                                ? 'border-[#159DD7] bg-[#159DD7] text-white shadow-sm dark:border-[#08AFEB] dark:bg-[#159DD7] dark:text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-[#159DD7] dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-[#08AFEB]/60 dark:hover:bg-slate-700/80'
                            }`}
                          >
                            <span
                              className={`text-[10px] md:text-[11px] font-medium ${
                                day.isClosedDay
                                  ? 'text-slate-400 dark:text-slate-600'
                                  : isSelected
                                  ? 'text-white/90'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {day.dayNameShort}
                            </span>
                            <span className="mt-0.5 font-mono text-base md:text-lg font-bold tabular-nums leading-none">
                              {day.dayNumber}
                            </span>
                            <span
                              className={`mt-0.5 text-[9px] md:text-[10px] ${
                                day.isClosedDay
                                  ? 'text-slate-400 dark:text-slate-600'
                                  : isSelected
                                  ? 'text-white/85'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {day.isSunday
                                ? 'Cerrado'
                                : day.isHoliday
                                ? 'Feriado'
                                : day.monthShort}
                            </span>
                          </button>
                        );
                      })}
                </div>
              </div>

              {/* Bloques horarios del día seleccionado */}
              {activeDay && (
                <div className="mt-3.5 md:mt-5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] md:text-xs text-slate-600 dark:text-slate-400">
                    <span className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
                      <Clock
                        className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {activeDay.fullDateLabel} ({activeDay.scheduleWindowLabel})
                      </span>
                    </span>
                    <span className="hidden md:inline">
                      Inicio mín. 45 min antes del cierre
                    </span>
                  </div>

                  {activeDay.isClosedDay ? (
                    <div className="mt-2.5 md:mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:p-4 text-xs md:text-sm text-slate-600 dark:border-slate-800 dark:bg-[#091016] dark:text-slate-400">
                      {activeDay.closedReason}. Por favor selecciona un día entre lunes y
                      sábado.
                    </div>
                  ) : (
                    <div className="mt-2.5 md:mt-3 grid grid-cols-3 gap-2 md:gap-2.5">
                      {daySlots.map((slot) => {
                        const isSelected = booking.timeSlotId === slot.id;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            disabled={!slot.isAvailable}
                            onClick={() => {
                              setSelectedSlot({
                                id: slot.id,
                                label: slot.timeLabel,
                              });
                              setBookingErrorState(null);
                              onUserBookingChange?.({
                                dateIso: activeDay.dateIso,
                                dayLabel: activeDay.fullDateLabel,
                                timeSlotId: slot.id,
                                timeLabel: slot.timeLabel,
                              });
                            }}
                            title={slot.unavailableReason}
                            className={`flex min-h-[40px] md:min-h-[52px] flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 md:px-3 md:py-2 text-center transition-colors ${
                              !slot.isAvailable
                                ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-[#080d12] dark:text-slate-600'
                                : isSelected
                                ? 'border-[#159DD7] bg-[#159DD7] text-white shadow-sm dark:border-[#08AFEB] dark:bg-[#159DD7] dark:text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-[#159DD7] dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-[#08AFEB]/60 dark:hover:bg-slate-700/80'
                            }`}
                          >
                            <span className="font-mono text-xs md:text-sm font-semibold tabular-nums whitespace-nowrap">
                              {slot.timeLabel}
                            </span>
                            {!slot.isAvailable && (
                              <span className="mt-0.5 inline-flex items-center gap-0.5 md:gap-1 text-[9px] md:text-[10px] text-slate-500 dark:text-slate-500">
                                <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {slot.isPastMinAdvance ? 'Mín. 12h' : 'Ocupado'}
                                </span>
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Columna derecha: Resumen de cotización y envío a WhatsApp */}
          <aside className="lg:col-span-5">
            <div
              data-tour="quote-booking"
              className="rounded-2xl border border-[#159DD7]/35 bg-white p-4 md:p-7 shadow-sm dark:shadow-none dark:border-[#08AFEB]/30 dark:bg-[#0e151b]"
            >
              <div className="border-b border-slate-200 pb-3 md:pb-4 dark:border-slate-800">
                <p className="text-xs font-medium text-[#0D77A8] dark:text-[#08AFEB]">
                  Resumen de Solicitud
                </p>
                <h3 className="mt-1 font-display text-lg md:text-xl font-bold text-slate-900 dark:text-slate-100">
                  {calculation.service.name}
                </h3>
                <p className="mt-0.5 md:mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {calculation.sizeOption.label} ·{' '}
                  {calculation.pricingMode === 'unit_estimate'
                    ? formatQuantityWithUnit(
                        selection.quantity,
                        calculation.service,
                        calculation.sizeOption
                      )
                    : `Cantidad: ${selection.quantity}`}
                </p>
              </div>

              <dl className="mt-3.5 md:mt-5 space-y-2 md:space-y-3 text-xs md:text-sm">
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400">
                    {calculation.pricingMode === 'starting_from'
                      ? 'Tarifa base (desde)'
                      : calculation.pricingMode === 'unit_estimate'
                      ? 'Cálculo por medida'
                      : calculation.usingEditableDraftRate
                      ? 'Tarifa tentativa'
                      : 'Tarifa base'}
                  </dt>
                  <dd className="text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {calculation.confirmedBaseTotal !== null
                      ? calculation.pricingMode === 'starting_from'
                        ? `Desde ${formatCurrencyRD(calculation.confirmedBaseTotal)}`
                        : calculation.pricingMode === 'unit_estimate' ||
                          calculation.usingEditableDraftRate
                        ? `~${formatCurrencyRD(calculation.confirmedBaseTotal)}`
                        : formatCurrencyRD(calculation.confirmedBaseTotal)
                      : 'Por confirmar'}
                  </dd>
                </div>

                {calculation.service.supportsPetAddon && (
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-slate-600 dark:text-slate-400">
                      Mascotas / Orina
                    </dt>
                    <dd className="text-right text-xs md:text-sm text-slate-800 dark:text-slate-200">
                      {selection.hasPetStainsOrOdor
                        ? 'Especial (por confirmar)'
                        : 'No incluido'}
                    </dd>
                  </div>
                )}

                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400 shrink-0">
                    Traslado:
                  </dt>
                  <dd className="min-w-0 text-right text-xs md:text-sm text-slate-800 dark:text-slate-200">
                    {calculation.zone.id === 'zona-metropolitana'
                      ? 'Zona Metropolitana (RD$0)'
                      : `${cleanZoneName} (Por confirmar)`}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-600 dark:text-slate-400">Fecha y hora</dt>
                  <dd className="text-right font-mono text-xs md:text-sm tabular-nums text-slate-800 dark:text-slate-200">
                    {booking.timeLabel && activeDay
                      ? `${activeDay.dayNameShort} ${activeDay.dayNumber} ${activeDay.monthShort} · ${booking.timeLabel}`
                      : 'Por coordinar'}
                  </dd>
                </div>

                <div className="border-t border-slate-200 pt-3 md:pt-4 dark:border-slate-800">
                  <dt className="text-xs text-slate-600 dark:text-slate-400">
                    Estimado referencial
                  </dt>
                  <dd className="mt-0.5 md:mt-1 font-display text-xl md:text-2xl font-bold text-[#0D77A8] dark:text-[#08AFEB]">
                    {calculation.estimatedDisplay}
                  </dd>
                </div>
              </dl>

              {/* Aviso condensado en móvil */}
              <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-snug text-slate-600 dark:border-slate-800 dark:bg-[#091016] dark:text-slate-400 md:hidden">
                <Info
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-700 dark:text-cyan-400"
                  aria-hidden="true"
                />
                <p>
                  Estimado referencial sujeto a confirmación por WhatsApp. Requiere agua y corriente eléctrica en el lugar.
                </p>
              </div>

              {/* Aviso transparente obligatorio (escritorio) */}
              <div className="mt-5 hidden md:flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-[#091016] dark:text-slate-300">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-400"
                  aria-hidden="true"
                />
                <div>
                  <p>{BUSINESS_INFO.quoteDisclaimer}</p>
                  {calculation.pendingReasons.length > 0 && (
                    <ul className="mt-2 list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                      {calculation.pendingReasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Recordatorio de requisitos en el lugar (escritorio) */}
              <div className="mt-4 hidden md:block rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#091016] dark:text-slate-400">
                <p className="font-medium text-slate-900 dark:text-slate-200">
                  Requisitos confirmados en el lugar:
                </p>
                <ul className="mt-1.5 space-y-1">
                  {BUSINESS_INFO.siteRequirements.map((req) => (
                    <li key={req}>· {req}</li>
                  ))}
                </ul>
              </div>

              {/* Vista previa del mensaje WhatsApp */}
              <div className="mt-3.5 md:mt-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Mensaje para WhatsApp ({BUSINESS_INFO.whatsappDisplay})
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex min-h-[34px] md:min-h-[36px] items-center gap-1 rounded-lg border border-transparent px-2.5 py-1 text-xs font-medium text-cyan-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80"
                  >
                    {copiedMessage ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-400" aria-hidden="true" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>

                <pre className="mt-1.5 md:mt-2 max-h-28 md:max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-2.5 md:p-3 font-sans text-[11px] md:text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-[#080d12] dark:text-slate-300">
                  {whatsappMessage}
                </pre>
              </div>

              {bookingError && (
                <div
                  role="alert"
                  className="mt-3 md:mt-4 rounded-xl border border-rose-300 bg-rose-50 p-3 md:p-3.5 text-xs leading-relaxed text-rose-800 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-200"
                >
                  {bookingError}
                </div>
              )}

              {/* Paso 1: Registrar solicitud y apartar horario en Supabase / proveedor */}
              <div id="cotizador-actions" className="mt-4 md:mt-5">
                <button
                  type="button"
                  disabled={bookingSubmitting}
                  onClick={() => {
                    void handleRegisterBooking();
                  }}
                  className="inline-flex min-h-[48px] md:min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#159DD7] px-4 md:px-5 py-2.5 md:py-3 text-sm md:text-base font-semibold text-white transition-colors duration-150 hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] disabled:opacity-60 dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
                >
                  <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="text-center leading-snug">
                    {bookingSubmitting
                      ? 'Verificando disponibilidad...'
                      : 'Registrar solicitud'}
                  </span>
                </button>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex min-h-[42px] md:min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 md:py-2.5 text-xs sm:text-sm font-medium text-slate-800 transition-colors hover:border-[#159DD7] hover:text-[#0D77A8] dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-[#08AFEB]/55 dark:hover:bg-slate-700/80"
                >
                  <MessageCircle className="h-4 w-4 shrink-0 text-[#25D366]" aria-hidden="true" />
                  <span className="text-center leading-snug">Solo consultar por WhatsApp (sin apartar horario)</span>
                </a>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Modal de confirmación tras registrar la solicitud */}
      {confirmationModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4 dark:bg-black/75"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setConfirmationModal(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="booking-confirmation-title"
            aria-describedby="booking-confirmation-desc"
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white/95 p-5 shadow-2xl backdrop-blur-md sm:rounded-2xl sm:p-6 dark:border-slate-800 dark:bg-[#0e151b]/95"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#159DD7]/25 bg-sky-50 text-[#159DD7] dark:border-[#08AFEB]/30 dark:bg-sky-950/50 dark:text-[#08AFEB]">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3
                    id="booking-confirmation-title"
                    className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
                  >
                    ¡Solicitud registrada!
                  </h3>
                  <p
                    id="booking-confirmation-desc"
                    className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300"
                  >
                    {confirmationModal.hasSelectedSlot
                      ? 'Registramos tu solicitud con el horario apartado y nuestro equipo la revisará pronto para confirmarte.'
                      : 'Registramos tu solicitud y nuestro equipo la revisará pronto para coordinar detalles contigo.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmationModal(null)}
                aria-label="Cerrar confirmación de solicitud"
                className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:bg-slate-700/80 dark:focus-visible:ring-[#08AFEB]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <dl className="mt-4 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/90 p-4 text-xs sm:text-sm dark:border-slate-800 dark:bg-[#080d12]/90">
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">
                  Nombre
                </dt>
                <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                  {confirmationModal.clientName}
                </dd>
              </div>
              {confirmationModal.clientPhone && (
                <div className="flex items-start justify-between gap-4">
                  <dt className="shrink-0 text-slate-500 dark:text-slate-400">
                    Teléfono
                  </dt>
                  <dd className="text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {confirmationModal.clientPhone}
                  </dd>
                </div>
              )}
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">
                  Servicio
                </dt>
                <dd className="text-right font-medium text-slate-900 dark:text-slate-100">
                  {confirmationModal.serviceDisplay}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">
                  Zona
                </dt>
                <dd className="text-right text-slate-900 dark:text-slate-100">
                  {confirmationModal.zoneDisplay}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">
                  Fecha
                </dt>
                <dd className="text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {confirmationModal.dateDisplay}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-slate-500 dark:text-slate-400">
                  Horario
                </dt>
                <dd className="text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {confirmationModal.timeDisplay}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                <dt className="shrink-0 font-medium text-slate-600 dark:text-slate-300">
                  Estimado
                </dt>
                <dd className="text-right font-display font-bold text-[#0D77A8] dark:text-[#08AFEB]">
                  {confirmationModal.estimatedDisplay}
                </dd>
              </div>
            </dl>

            <p className="mt-4 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              ¿Quieres agilizar tu atención o hacernos alguna consulta? Puedes enviarnos el resumen por WhatsApp.
            </p>

            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmationModal(null)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:bg-slate-700/80 dark:focus-visible:ring-[#08AFEB]"
              >
                Listo, cerrar
              </button>
              <a
                href={confirmationModal.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#159DD7] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] dark:focus-visible:ring-[#08AFEB]"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-[#25D366]" aria-hidden="true" />
                <span>Enviar también por WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
