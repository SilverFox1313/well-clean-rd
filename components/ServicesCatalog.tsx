'use client';

import { useState } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { SERVICES_CATALOG } from '@/data/wellclean-config';
import { formatCurrencyRD } from '@/lib/quote-logic';
import type { ServiceCategory } from '@/types/wellclean';

interface ServicesCatalogProps {
  selectedServiceId: string;
  onSelectServiceForQuote: (serviceId: string) => void;
}

type CategoryTab = ServiceCategory | 'Todos';

const CATEGORY_TABS: Array<{
  id: CategoryTab;
  label: string;
  mobileLabel: string;
}> = [
  {
    id: 'Tapicería y Textiles',
    label: 'Tapicería y Textiles',
    mobileLabel: 'Tapicería',
  },
  {
    id: 'Espacios y Propiedades',
    label: 'Espacios y Propiedades',
    mobileLabel: 'Espacios',
  },
  {
    id: 'Todos',
    label: 'Ver todos',
    mobileLabel: 'Todos',
  },
];

export default function ServicesCatalog({
  selectedServiceId,
  onSelectServiceForQuote,
}: ServicesCatalogProps) {
  const [activeCategory, setActiveCategory] = useState<CategoryTab>(
    'Tapicería y Textiles'
  );

  const filteredServices =
    activeCategory === 'Todos'
      ? SERVICES_CATALOG
      : SERVICES_CATALOG.filter((item) => item.category === activeCategory);

  const handleChooseService = (serviceId: string) => {
    onSelectServiceForQuote(serviceId);
    const el = document.getElementById('cotizador');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      id="servicios"
      className="border-b border-slate-200 bg-slate-50 py-9 sm:py-16 dark:border-slate-800/80 dark:bg-[#06090c]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-1.5 sm:gap-2">
          <p className="text-xs sm:text-sm font-medium text-cyan-700 dark:text-cyan-400">
            Catálogo de Servicios
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Nuestros servicios
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Elige un servicio para calcular tu estimado y agendar al instante.
          </p>
        </div>

        {/* Pestañas: 3 columnas completas en móvil y barra izquierda compacta en escritorio */}
        <div
          role="tablist"
          aria-label="Categorías de servicios"
          className="mt-5 sm:mt-6 grid w-full grid-cols-3 gap-1 rounded-xl sm:rounded-2xl border border-slate-200 bg-white p-1 sm:inline-flex sm:w-auto sm:flex-row sm:items-center sm:justify-start sm:p-1.5 dark:border-slate-800 dark:bg-[#0e151b]"
        >
          {CATEGORY_TABS.map((tab) => {
            const isActive = activeCategory === tab.id;
            const count =
              tab.id === 'Todos'
                ? SERVICES_CATALOG.length
                : SERVICES_CATALOG.filter((s) => s.category === tab.id).length;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(tab.id)}
                className={`flex min-h-[38px] sm:min-h-[44px] items-center justify-center sm:justify-start gap-1 sm:gap-2 rounded-lg sm:rounded-xl px-2 sm:px-4 py-2 text-center sm:text-left text-xs sm:text-sm font-semibold transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-cyan-400 ${
                  isActive
                    ? 'bg-cyan-700 text-white shadow-xs dark:bg-teal-500 dark:text-[#061312] dark:shadow-none'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#131d26] dark:hover:text-slate-100'
                }`}
              >
                <span className="sm:hidden">{tab.mobileLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
                <span
                  className={`font-mono text-[11px] sm:text-xs tabular-nums ${
                    isActive
                      ? 'text-cyan-100 dark:text-[#061312]/80'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Lista limpia de servicios alineada al margen izquierdo del contenedor */}
        <div className="mt-4 sm:mt-6 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white divide-y divide-slate-200/80 dark:border-slate-800 dark:bg-[#0e151b] dark:divide-slate-800">
          {filteredServices.map((service) => {
            const isSelected = service.id === selectedServiceId;
            const hasConfirmedPrice = service.confirmedPrice !== null;

            return (
              <button
                key={service.id}
                type="button"
                onClick={() => handleChooseService(service.id)}
                aria-pressed={isSelected}
                className={`group flex w-full px-4 py-3 sm:px-6 sm:py-4.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-600 dark:focus-visible:ring-cyan-400 ${
                  hasConfirmedPrice
                    ? 'flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6'
                    : 'flex-row items-center justify-between gap-3 sm:gap-6'
                } ${
                  isSelected
                    ? 'bg-cyan-50/80 dark:bg-cyan-500/10'
                    : 'hover:bg-slate-50 dark:hover:bg-[#131d26]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-display text-[15px] sm:text-lg font-semibold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-cyan-800 dark:group-hover:text-cyan-300 transition-colors">
                      {service.name}
                    </span>

                    {activeCategory === 'Todos' && (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        · {service.category}
                      </span>
                    )}

                    {isSelected && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Seleccionado</span>
                      </span>
                    )}
                  </div>

                  <p className="mt-0.5 sm:mt-1 text-xs sm:text-sm leading-snug text-slate-600 dark:text-slate-400">
                    {service.shortDescription}
                  </p>
                </div>

                <div
                  className={`flex items-center gap-2 sm:gap-3 shrink-0 ${
                    hasConfirmedPrice ? 'justify-end pt-0.5 sm:pt-0' : 'justify-end'
                  }`}
                >
                  {service.confirmedPrice !== null && (
                    <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-cyan-700 dark:text-cyan-300 whitespace-nowrap">
                      Muebles 2+3: {formatCurrencyRD(service.confirmedPrice)}
                    </span>
                  )}

                  <ChevronRight
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${
                      isSelected
                        ? 'text-cyan-700 dark:text-cyan-400'
                        : 'text-slate-400 group-hover:text-cyan-700 dark:text-slate-500 dark:group-hover:text-cyan-400'
                    }`}
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
