'use client';

import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { COVERAGE_ZONES, SERVICES_CATALOG } from '@/data/wellclean-config';
import {
  calculateQuote,
  formatCurrencyRD,
  formatSizeOptionPriceSuffix,
  generateAdminSlotsForDay,
  generateWeekDays,
} from '@/lib/quote-logic';
import type {
  AppointmentSource,
  AppointmentStatus,
  CarpetWashMode,
  CreateAppointmentInput,
} from '@/types/wellclean';

interface ManualAppointmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  blockedDays: string[];
  blockedSlots: string[];
  onCreate: (input: CreateAppointmentInput) => Promise<void>;
}

const PHONE_CHARS_RE = /^[+\d\s().-]{7,30}$/;

function ManualAppointmentModalForm({
  onClose,
  blockedDays,
  blockedSlots,
  onCreate,
}: Omit<ManualAppointmentModalProps, 'isOpen'>) {
  const availableDays = useMemo(() => {
    const now = new Date();
    const collected = [];
    for (let w = 0; w <= 4; w++) {
      const { days } = generateWeekDays(now, w, blockedDays);
      collected.push(...days);
    }
    return collected;
  }, [blockedDays]);

  const firstOpenDay = availableDays.find((d) => !d.isClosedDay);

  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [source, setSource] = useState<AppointmentSource>('whatsapp');
  const [serviceId, setServiceId] = useState(SERVICES_CATALOG[0].id);
  const [sizeOptionId, setSizeOptionId] = useState(
    SERVICES_CATALOG[0].sizeOptions[0].id
  );
  const [carpetMode, setCarpetMode] =
    useState<CarpetWashMode>('profundo_retiro');
  const [quantity, setQuantity] = useState(1);
  const [zoneId, setZoneId] = useState(COVERAGE_ZONES[0].id);
  const [sectorOrAddress, setSectorOrAddress] = useState('');
  const [hasPetAddon, setHasPetAddon] = useState(false);
  const [customEstimate, setCustomEstimate] = useState('');
  const [dateIso, setDateIso] = useState(firstOpenDay?.dateIso ?? '');
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [status, setStatus] = useState<AppointmentStatus>('confirmada');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedService =
    SERVICES_CATALOG.find((s) => s.id === serviceId) ?? SERVICES_CATALOG[0];
  const selectedSize =
    selectedService.sizeOptions.find((o) => o.id === sizeOptionId) ??
    selectedService.sizeOptions[0];
  const selectedZone =
    COVERAGE_ZONES.find((z) => z.id === zoneId) ?? COVERAGE_ZONES[0];

  const activeDayObj = useMemo(() => {
    const matched = availableDays.find(
      (d) => d.dateIso === dateIso && !d.isClosedDay
    );
    return matched ?? firstOpenDay ?? availableDays[0];
  }, [availableDays, dateIso, firstOpenDay]);

  const daySlots = useMemo(() => {
    if (!activeDayObj) return [];
    return generateAdminSlotsForDay(activeDayObj, blockedSlots);
  }, [activeDayObj, blockedSlots]);

  const handleServiceChange = (nextId: string) => {
    const svc = SERVICES_CATALOG.find((s) => s.id === nextId) ?? SERVICES_CATALOG[0];
    setServiceId(svc.id);
    setSizeOptionId(svc.sizeOptions[0].id);
    setCarpetMode('profundo_retiro');
    if (!svc.supportsPetAddon) {
      setHasPetAddon(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) {
      setErrorMsg('Ingresa el nombre del cliente.');
      return;
    }

    const trimmedPhone = clientPhone.trim();
    if (trimmedPhone) {
      const digits = trimmedPhone.replace(/\D/g, '');
      if (
        !PHONE_CHARS_RE.test(trimmedPhone) ||
        digits.length < 7 ||
        digits.length > 15
      ) {
        setErrorMsg('El teléfono ingresado no tiene un formato válido.');
        return;
      }
    }

    if (!activeDayObj || activeDayObj.isClosedDay) {
      setErrorMsg(
        'No hay un día laboral disponible seleccionado. Desbloquea un día primero.'
      );
      return;
    }

    const chosenSlot =
      daySlots.find((s) => s.id === selectedSlotId && s.isAvailable) ?? null;

    const maxQty = selectedSize.maxQuantity ?? selectedService.maxQuantity ?? 20;
    const safeQty = Math.min(maxQty, Math.max(1, Math.floor(Number(quantity) || 1)));

    const effectiveCarpetMode = selectedService.supportsCarpetMode
      ? carpetMode
      : undefined;

    const quoteCalc = calculateQuote({
      serviceId: selectedService.id,
      sizeOptionId: selectedSize.id,
      quantity: safeQty,
      carpetMode: effectiveCarpetMode,
      hasPetStainsOrOdor: selectedService.supportsPetAddon ? hasPetAddon : false,
      zoneId: selectedZone.id,
      specificSectorOrAddress: sectorOrAddress.trim(),
      editableCustomRate: null,
      clientNotes: notes.trim(),
    });

    let estimatedDisplay = quoteCalc.estimatedDisplay;
    if (customEstimate.trim()) {
      const numeric = Number(customEstimate);
      estimatedDisplay =
        !Number.isNaN(numeric) && numeric > 0
          ? formatCurrencyRD(numeric)
          : customEstimate.trim();
    }

    const registeredSizeLabel = selectedService.supportsCarpetMode
      ? `${selectedSize.label} (${
          carpetMode === 'profundo_retiro'
            ? 'Profundo con retiro'
            : 'Mantenimiento en sitio'
        })`
      : selectedSize.label;

    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onCreate({
        clientName: clientName.trim(),
        clientPhone: trimmedPhone,
        serviceId: selectedService.id,
        serviceName: selectedService.name,
        sizeOptionId: selectedSize.id,
        sizeLabel: registeredSizeLabel,
        quantity: safeQty,
        carpetMode: effectiveCarpetMode,
        zoneId: selectedZone.id,
        zoneName: selectedZone.name,
        sectorOrAddress: sectorOrAddress.trim(),
        estimatedDisplay,
        hasPetAddon: selectedService.supportsPetAddon ? hasPetAddon : false,
        dateIso: activeDayObj.dateIso,
        timeSlotId: chosenSlot ? chosenSlot.id : null,
        timeLabel: chosenSlot ? chosenSlot.timeLabel : null,
        status,
        source,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar la cita manual.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 dark:bg-black/70 p-0 sm:items-center sm:p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Registrar cita manual"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0e151b] p-5 sm:p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Registrar cita manual
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Para reservas recibidas por WhatsApp o Instagram. Bloquea el horario al
              instante.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:bg-slate-700/80"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-200"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="manual-client-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Nombre del cliente *
              </label>
              <input
                id="manual-client-name"
                type="text"
                required
                maxLength={100}
                placeholder="Ej: Carlos Pérez"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
              />
            </div>

            <div>
              <label
                htmlFor="manual-client-phone"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Teléfono / WhatsApp
              </label>
              <input
                id="manual-client-phone"
                type="tel"
                maxLength={30}
                placeholder="Ej: 829-555-0101"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="manual-source"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Canal de origen
              </label>
              <select
                id="manual-source"
                value={source}
                onChange={(e) => setSource(e.target.value as AppointmentSource)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="instagram">Instagram</option>
                <option value="otro">Llamada / Otro</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="manual-status"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Estado inicial
              </label>
              <select
                id="manual-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400"
              >
                <option value="confirmada">Confirmada</option>
                <option value="pendiente">Pendiente</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="manual-qty"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cantidad
              </label>
              <input
                id="manual-qty"
                type="number"
                min={1}
                max={selectedSize.maxQuantity ?? selectedService.maxQuantity ?? 20}
                value={quantity}
                onChange={(e) => {
                  const maxQty =
                    selectedSize.maxQuantity ?? selectedService.maxQuantity ?? 20;
                  setQuantity(
                    Math.min(
                      maxQty,
                      Math.max(1, Math.floor(Number(e.target.value) || 1))
                    )
                  );
                }}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="manual-service"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Servicio
              </label>
              <select
                id="manual-service"
                value={serviceId}
                onChange={(e) => handleServiceChange(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400"
              >
                {SERVICES_CATALOG.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.number}. {svc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="manual-size"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Tamaño / Modalidad
              </label>
              <select
                id="manual-size"
                value={sizeOptionId}
                onChange={(e) => setSizeOptionId(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400"
              >
                {selectedService.sizeOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                    {formatSizeOptionPriceSuffix(opt)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedService.supportsCarpetMode && (
            <div>
              <label
                htmlFor="manual-carpet-mode"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Modalidad de lavado de alfombra
              </label>
              <select
                id="manual-carpet-mode"
                value={carpetMode}
                onChange={(e) =>
                  setCarpetMode(e.target.value as CarpetWashMode)
                }
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400"
              >
                <option value="profundo_retiro">
                  Lavado profundo con retiro
                </option>
                <option value="mantenimiento_en_sitio">
                  Mantenimiento en sitio
                </option>
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="manual-zone"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Zona de cobertura
              </label>
              <select
                id="manual-zone"
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400"
              >
                {COVERAGE_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="manual-sector"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Sector / Dirección
              </label>
              <input
                id="manual-sector"
                type="text"
                maxLength={160}
                placeholder="Ej: Naco, Calle Fantino Falco..."
                value={sectorOrAddress}
                onChange={(e) => setSectorOrAddress(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="manual-date"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Fecha (Lun–Sáb, próximas 5 semanas)
              </label>
              <select
                id="manual-date"
                value={activeDayObj?.dateIso ?? ''}
                onChange={(e) => {
                  setDateIso(e.target.value);
                  setSelectedSlotId('');
                }}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400"
              >
                {availableDays.map((d) => (
                  <option key={d.dateIso} value={d.dateIso} disabled={d.isClosedDay}>
                    {d.fullDateLabel} {d.isClosedDay ? '(Día bloqueado)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="manual-slot"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Horario a reservar y bloquear
              </label>
              <select
                id="manual-slot"
                value={selectedSlotId}
                onChange={(e) => setSelectedSlotId(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-cyan-400"
              >
                <option value="">Por definir (sin bloquear slot)</option>
                {daySlots.map((slot) => (
                  <option
                    key={slot.id}
                    value={slot.id}
                    disabled={!slot.isAvailable}
                  >
                    {slot.timeLabel} {!slot.isAvailable ? '(Ocupado/Bloqueado)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="manual-estimate"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Tarifa acordada RD$ (opcional)
              </label>
              <input
                id="manual-estimate"
                type="text"
                maxLength={120}
                placeholder={
                  selectedSize.confirmedPrice
                    ? `Por defecto ${formatCurrencyRD(selectedSize.confirmedPrice)}`
                    : 'Por confirmar'
                }
                value={customEstimate}
                onChange={(e) => setCustomEstimate(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
              />
            </div>

            {selectedService.supportsPetAddon ? (
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 self-end rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100">
                <input
                  type="checkbox"
                  checked={hasPetAddon}
                  onChange={(e) => setHasPetAddon(e.target.checked)}
                  className="h-4 w-4 accent-cyan-700 dark:accent-cyan-400"
                />
                <span>Incluye extra mascotas / orina</span>
              </label>
            ) : (
              <div className="flex min-h-[44px] items-center self-end rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-500 dark:border-slate-800 dark:bg-[#080d12] dark:text-slate-400">
                Extra mascotas no aplica para este servicio
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="manual-notes"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Notas internas
            </label>
            <textarea
              id="manual-notes"
              rows={2}
              maxLength={500}
              placeholder="Detalles de acceso, confirmación de agua/electricidad..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 dark:border-slate-800 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || !activeDayObj || activeDayObj.isClosedDay}
              className="min-h-[44px] rounded-xl bg-[#159DD7] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB] disabled:opacity-60"
            >
              {submitting ? 'Guardando...' : 'Guardar cita y bloquear horario'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function ManualAppointmentModal({
  isOpen,
  onClose,
  blockedDays,
  blockedSlots,
  onCreate,
}: ManualAppointmentModalProps) {
  if (!isOpen) return null;

  return (
    <ManualAppointmentModalForm
      onClose={onClose}
      blockedDays={blockedDays}
      blockedSlots={blockedSlots}
      onCreate={onCreate}
    />
  );
}
