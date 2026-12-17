'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  BUSINESS_INFO,
  COVERAGE_ZONES,
  SERVICES_CATALOG,
} from '@/data/wellclean-config';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  calculateQuote,
  formatCurrencyRD,
  formatSizeOptionPriceSuffix,
} from '@/lib/quote-logic';
import type { BookingSlotSelection, QuoteSelection } from '@/types/wellclean';

interface BeforeAfterItem {
  id: string;
  title: string;
  serviceId: string;
  defaultSizeOptionId: string;
  description: string;
  beforeImg: string;
  afterImg: string;
  highlights: string[];
}

const TRANSFORMATIONS: BeforeAfterItem[] = [
  {
    id: 'sofa-modular',
    title: 'Lavado Profundo de Sofá Modular / Tipo L',
    serviceId: 'muebles',
    defaultSizeOptionId: 'muebles-tipo-l-4p',
    description:
      'Remoción completa de polvo incrustado, manchas de uso diario y devolución del tono original de la tela sin dañar las fibras.',
    beforeImg: '/assets/aistudio/IMG-20261202-WA0004_b51edd93.jpg',
    afterImg: '/assets/aistudio/IMG-20261202-WA0002_47a74103.jpg',
    highlights: [
      'Inyección y extracción profunda',
      'Sin residuos de jabón ni humedad retenida',
      'Secado promedio en ~5 horas',
    ],
  },
  {
    id: 'colchom-desinfeccion',
    title: 'Higienización y Desinfección de Colchón',
    serviceId: 'colchones',
    defaultSizeOptionId: 'colchon-full-queen-1-lado',
    description:
      'Extracción profunda de ácaros, alérgenos y manchas acumuladas, garantizando un descanso fresco y totalmente higienizado.',
    beforeImg: '/before-after/colchon-antes.jpg',
    afterImg: '/before-after/colchon-despues.jpg',
    highlights: [
      'Eliminación de ácaros y alérgenos',
      'Tratamiento especializado para manchas',
      'Desinfección de alta efectividad',
    ],
  },
  {
    id: 'sofa-cama',
    title: 'Restauración y Limpieza de Sofá Cama',
    serviceId: 'muebles',
    defaultSizeOptionId: 'muebles-sofa-cama-sencillo',
    description:
      'Limpieza profunda en tapicería abatible expuesta a alto tráfico y manchas persistentes.',
    beforeImg: '/assets/aistudio/IMG-20261202-WA0006_bc407368.jpg',
    afterImg: '/assets/aistudio/IMG-20261202-WA0001_60694376.jpg',
    highlights: [
      'Recuperación de textiles castigados',
      'Neutralización de olores',
      'Acabado impecable',
    ],
  },
  {
    id: 'butaca-tapiceria',
    title: 'Limpieza de Butaca / Sillón Individual',
    serviceId: 'sillas-sillones',
    defaultSizeOptionId: 'silla-butaca',
    description:
      'Higienización delicada respetando la textura y color original de butacas decorativas, sillas y sillones.',
    beforeImg: '/before-after/butaca-antes.jpg',
    afterImg: '/before-after/butaca-despues.jpg',
    highlights: [
      'Cuidado especial de telas finas',
      'Aspirado y lavado de doble acción',
      'Brillo y suavidad restaurados',
    ],
  },
];

const SHOWCASED_SERVICE_IDS = new Set(TRANSFORMATIONS.map((t) => t.serviceId));
const ADDITIONAL_SERVICES = SERVICES_CATALOG.filter(
  (service) => !SHOWCASED_SERVICE_IDS.has(service.id)
);

export interface QuickQuotePayload {
  serviceId: string;
  sizeOptionId: string;
  quantity: number;
}

interface BeforeAfterBookingDraft extends BookingSlotSelection {
  dayLabel?: string;
}

interface BeforeAfterSectionProps {
  selectedZoneId: string;
  quoteSelection?: QuoteSelection;
  userBookingDraft?: BeforeAfterBookingDraft;
  onApplyQuickQuote: (payload: QuickQuotePayload) => void;
}

export default function BeforeAfterSection({
  selectedZoneId,
  quoteSelection,
  userBookingDraft,
  onApplyQuickQuote,
}: BeforeAfterSectionProps) {
  const [activeTab, setActiveTab] = useState<Record<string, 'before' | 'after'>>({
    'sofa-modular': 'after',
    'colchom-desinfeccion': 'after',
    'sofa-cama': 'after',
    'butaca-tapiceria': 'after',
  });

  const [cardConfigs, setCardConfigs] = useState<
    Record<string, { sizeOptionId: string; quantity: number }>
  >(() =>
    Object.fromEntries(
      TRANSFORMATIONS.map((item) => [
        item.id,
        { sizeOptionId: item.defaultSizeOptionId, quantity: 1 },
      ])
    )
  );

  const toggleState = (id: string, state: 'before' | 'after') => {
    setActiveTab((prev) => ({ ...prev, [id]: state }));
  };

  const updateCardSize = (cardId: string, sizeOptionId: string) => {
    setCardConfigs((prev) => ({
      ...prev,
      [cardId]: {
        sizeOptionId,
        quantity: prev[cardId]?.quantity ?? 1,
      },
    }));
  };

  const updateCardQuantity = (cardId: string, delta: number, maxQty = 20) => {
    setCardConfigs((prev) => {
      const current = prev[cardId];
      const nextQty = Math.max(
        1,
        Math.min(maxQty, (current?.quantity ?? 1) + delta)
      );
      return {
        ...prev,
        [cardId]: {
          sizeOptionId: current?.sizeOptionId ?? '',
          quantity: nextQty,
        },
      };
    });
  };

  const handleQuoteAndSchedule = (payload: QuickQuotePayload) => {
    onApplyQuickQuote(payload);
    const el = document.getElementById('cotizador');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const effectiveZoneId =
    COVERAGE_ZONES.find((z) => z.id === selectedZoneId)?.id ??
    COVERAGE_ZONES[0].id;

  return (
    <section
      id="transformaciones"
      className="border-b border-slate-200 bg-slate-50 py-12 pb-16 sm:py-16 md:py-24 dark:border-slate-800/80 dark:bg-[#06090c]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2 max-w-2xl">
          <p className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#0D77A8] dark:text-[#08AFEB]">
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Resultados Reales · Antes y Después</span>
          </p>
          <h2 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Transformaciones que hablan por sí solas.
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Compara resultados reales, calcula un estimado al instante según tamaño y cantidad, y agenda tu servicio en segundos.
          </p>
        </div>

        <div className="mt-8 sm:mt-12 grid grid-cols-1 gap-6 md:gap-8 lg:grid-cols-2">
          {TRANSFORMATIONS.map((item, itemIndex) => {
            const currentMode = activeTab[item.id] ?? 'after';
            const serviceItem =
              SERVICES_CATALOG.find((s) => s.id === item.serviceId) ??
              SERVICES_CATALOG[0];
            const cardCfg = cardConfigs[item.id] ?? {
              sizeOptionId: item.defaultSizeOptionId,
              quantity: 1,
            };

            const hasExplicitPetSelection = Boolean(
              serviceItem.supportsPetAddon && quoteSelection?.hasPetStainsOrOdor
            );

            const cardSelection: QuoteSelection = {
              serviceId: serviceItem.id,
              sizeOptionId: cardCfg.sizeOptionId,
              quantity: cardCfg.quantity,
              carpetMode: serviceItem.supportsCarpetMode
                ? 'profundo_retiro'
                : undefined,
              hasPetStainsOrOdor: hasExplicitPetSelection,
              zoneId: effectiveZoneId,
              specificSectorOrAddress:
                quoteSelection?.specificSectorOrAddress ?? '',
              editableCustomRate: null,
              clientNotes: quoteSelection?.clientNotes ?? '',
              clientName: quoteSelection?.clientName,
              clientPhone: quoteSelection?.clientPhone,
            };

            const cardCalculation = calculateQuote(cardSelection);
            const whatsappMessage = buildWhatsAppMessage({
              selection: cardSelection,
              calculation: cardCalculation,
              booking: {
                dateIso: userBookingDraft?.dateIso ?? '',
                timeSlotId: userBookingDraft?.timeSlotId ?? null,
                timeLabel: userBookingDraft?.timeLabel ?? null,
              },
              selectedDayLabel: userBookingDraft?.dayLabel,
              petSelectionExplicit: hasExplicitPetSelection,
            });
            const whatsappUrl = buildWhatsAppUrl(whatsappMessage);

            return (
              <article
                key={item.id}
                data-tour={itemIndex === 0 ? 'before-after' : undefined}
                className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0e151b] shadow-xs"
              >
                {/* Contenedor de Imagen con toggle interactivo Antes / Después */}
                <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-[#080d12] overflow-hidden">
                  <Image
                    src={currentMode === 'after' ? item.afterImg : item.beforeImg}
                    alt={`${item.title} — ${
                      currentMode === 'after'
                        ? 'Después del servicio'
                        : 'Estado inicial (Antes)'
                    }`}
                    fill
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className={`object-cover transition-all duration-300 ${
                      item.id === 'butaca-tapiceria'
                        ? 'object-[50%_52%]'
                        : item.id === 'colchom-desinfeccion'
                        ? 'object-[50%_62%]'
                        : 'object-center'
                    }`}
                    referrerPolicy="no-referrer"
                  />

                  {/* Badge de Estado flotante */}
                  <div className="absolute top-3 left-3 z-10">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold shadow-md backdrop-blur-md ${
                        currentMode === 'after'
                          ? 'bg-[#159DD7] text-white dark:bg-[#159DD7] dark:text-white'
                          : 'bg-amber-500 text-slate-950 dark:bg-amber-400 dark:text-slate-950'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          currentMode === 'after'
                            ? 'bg-white'
                            : 'bg-slate-950'
                        }`}
                      />
                      <span>
                        {currentMode === 'after'
                          ? 'Después (Resultado)'
                          : 'Antes (Inicial)'}
                      </span>
                    </span>
                  </div>

                  {/* Toggle flotante inferior de comparación */}
                  <div
                    data-faq-avoid="true"
                    className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 rounded-xl bg-slate-900/85 p-1 backdrop-blur-md dark:bg-black/85 border border-white/10"
                  >
                    <button
                      type="button"
                      onClick={() => toggleState(item.id, 'before')}
                      className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                        currentMode === 'before'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-white/85 hover:text-white'
                      }`}
                    >
                      Ver Antes
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleState(item.id, 'after')}
                      className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                        currentMode === 'after'
                          ? 'bg-[#159DD7] text-white dark:bg-[#159DD7] dark:text-white'
                          : 'text-white/85 hover:text-white'
                      }`}
                    >
                      Ver Después
                    </button>
                  </div>
                </div>

                {/* Contenido de la tarjeta */}
                <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#0D77A8] dark:text-[#08AFEB]">
                        {serviceItem.name}
                      </span>
                      {serviceItem.confirmedPrice !== null && (
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                          {serviceItem.confirmedLabel ??
                            `Desde ${formatCurrencyRD(serviceItem.confirmedPrice)}`}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-1 font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </h3>

                    <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.description}
                    </p>

                    <ul className="mt-3.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      {item.highlights.map((hl) => (
                        <li key={hl} className="flex items-center gap-2">
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-[#159DD7] dark:text-[#08AFEB]"
                            aria-hidden="true"
                          />
                          <span>{hl}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Cotizador rápido integrado conectado a lib/quote-logic.ts */}
                  <div className="mt-5 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <div
                      data-faq-avoid="true"
                      className="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 dark:border-slate-800 dark:bg-[#080d12]"
                    >
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                        <div className="min-w-0 sm:col-span-8">
                          <label
                            htmlFor={`card-size-${item.id}`}
                            className="block text-[11px] font-medium text-slate-600 dark:text-slate-400"
                          >
                            Opción / Tamaño
                          </label>
                          <select
                            id={`card-size-${item.id}`}
                            value={cardCalculation.sizeOption.id}
                            onChange={(e) =>
                              updateCardSize(item.id, e.target.value)
                            }
                            className="mt-1 min-h-[38px] w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-[#159DD7] focus:outline-none focus:ring-2 focus:ring-[#159DD7]/20 dark:border-slate-700 dark:bg-[#0e151b] dark:text-slate-100 dark:focus:border-[#08AFEB] dark:focus:ring-[#08AFEB]/25"
                          >
                            {serviceItem.sizeOptions.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                                {formatSizeOptionPriceSuffix(opt)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="min-w-0 sm:col-span-4">
                          <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                            Cantidad ({serviceItem.unitLabel})
                          </span>
                          <div className="mt-1 flex min-h-[38px] items-center justify-between rounded-lg border border-slate-300 bg-white px-1 dark:border-slate-700 dark:bg-[#0e151b]">
                            <button
                              type="button"
                              aria-label={`Disminuir cantidad para ${item.title}`}
                              onClick={() =>
                                updateCardQuantity(
                                  item.id,
                                  -1,
                                  cardCalculation.maxQuantity
                                )
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#131d26]"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {cardCfg.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Aumentar cantidad para ${item.title}`}
                              onClick={() =>
                                updateCardQuantity(
                                  item.id,
                                  1,
                                  cardCalculation.maxQuantity
                                )
                              }
                              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#131d26]"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Precio estimado calculado */}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                        <div>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            Estimado referencial
                          </span>
                          {cardCalculation.zone.hasExtraTransferFee && (
                            <span className="block text-[10px] text-amber-700 dark:text-amber-300">
                              Zona: {cardCalculation.zone.name}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-sm sm:text-base font-bold tabular-nums text-[#0D77A8] dark:text-[#08AFEB]">
                          {cardCalculation.estimatedDisplay}
                        </span>
                      </div>
                    </div>

                    {/* Acciones de la tarjeta */}
                    <div
                      data-faq-avoid="true"
                      className="flex flex-col sm:flex-row items-center gap-2.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          handleQuoteAndSchedule({
                            serviceId: serviceItem.id,
                            sizeOptionId: cardCalculation.sizeOption.id,
                            quantity: cardCfg.quantity,
                          })
                        }
                        className="inline-flex min-h-[44px] w-full sm:w-1/2 items-center justify-center gap-1.5 rounded-xl bg-[#159DD7] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB] whitespace-nowrap"
                      >
                        <span>Cotizar / Agendar</span>
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </button>

                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] w-full sm:w-1/2 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-800 transition-colors hover:border-[#159DD7] dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-[#08AFEB]/60 whitespace-nowrap"
                      >
                        <MessageCircle
                          className="h-4 w-4 shrink-0 text-[#25D366]"
                          aria-hidden="true"
                        />
                        <span>Consultar WhatsApp</span>
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Acceso directo a los demás servicios del catálogo para que ninguno quede inaccesible */}
        <div
          data-faq-avoid="true"
          className="mt-8 sm:mt-10 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#0e151b]"
        >
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                Otros servicios disponibles en el cotizador
              </h3>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Selecciona cualquier servicio adicional de Tapicería o Espacios para cotizarlo y agendar al instante.
              </p>
            </div>
            <a
              href="#cotizador"
              className="mt-2 sm:mt-0 inline-flex items-center gap-1 text-xs font-semibold text-[#0D77A8] hover:underline dark:text-[#08AFEB] whitespace-nowrap"
            >
              <span>Ver los {SERVICES_CATALOG.length} servicios en el cotizador</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {ADDITIONAL_SERVICES.map((service) => (
              <button
                key={service.id}
                type="button"
                onClick={() =>
                  handleQuoteAndSchedule({
                    serviceId: service.id,
                    sizeOptionId: service.sizeOptions[0].id,
                    quantity: 1,
                  })
                }
                className="group flex min-h-[58px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left transition-colors hover:border-[#159DD7] hover:bg-sky-50/70 dark:border-slate-800 dark:bg-[#080d12] dark:hover:border-[#08AFEB]/50 dark:hover:bg-[#131d26]"
              >
                <div className="min-w-0">
                  <p className="truncate font-display text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-[#0D77A8] dark:text-slate-100 dark:group-hover:text-[#08AFEB]">
                    {service.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {service.confirmedLabel ?? service.category}
                  </p>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#0D77A8] dark:text-slate-500 dark:group-hover:text-[#08AFEB]"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
