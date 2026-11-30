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

const CATEGORY_TABS: Array<{ id: CategoryTab; label: string }> = [
  { id: 'Tapicería y Textiles', label: 'Tapicería y Textiles' },
  { id: 'Espacios y Propiedades', label: 'Espacios y Propiedades' },
  { id: 'Todos', label: 'Ver todos' },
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
      className="border-b border-slate-200 bg-slate-50 py-12 sm:py-16 dark:border-white/10 dark:bg-[#090B0E]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2">
          <p className="text-xs sm:text-sm font-medium text-cyan-700 dark:text-teal-400">
            Catálogo de Servicios
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-[#F4F4F6]">
            Nuestros servicios
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-[#A1A8B3]">
            Elige un servicio para calcular tu estimado y agendar al instante.
          </p>
        </div>

        {/* Pestañas alineadas a la izquierda */}
        <div
          role="tablist"
          aria-label="Categorías de servicios"
          className="mt-6 flex w-full flex-col items-stretch justify-start gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 sm:inline-flex sm:w-auto sm:flex-row sm:items-center dark:border-white/10 dark:bg-[#11151B]"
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
                className={`flex min-h-[44px] items-center justify-start gap-2 rounded-xl px-4 py-2 text-left text-sm font-semibold transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-teal-400 ${
                  isActive
                    ? 'bg-cyan-700 text-white shadow-xs dark:bg-teal-500 dark:text-[#061312] dark:shadow-none'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950 dark:text-[#A1A8B3] dark:hover:bg-white/5 dark:hover:text-[#F4F4F6]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive
                      ? 'text-cyan-100 dark:text-[#061312]/75'
                      : 'text-slate-400 dark:text-[#64748B]'
                  }`}
                >
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Lista limpia de servicios alineada al margen izquierdo del contenedor */}
        <div className="mt-6 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white divide-y divide-slate-200/80 dark:border-white/10 dark:bg-[#11151B] dark:divide-white/10">
          {filteredServices.map((service) => {
            const isSelected = service.id === selectedServiceId;

            return (
              <button
                key={service.id}
                type="button"
                onClick={() => handleChooseService(service.id)}
                aria-pressed={isSelected}
                className={`group flex w-full flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6 sm:py-4.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-600 dark:focus-visible:ring-teal-400 ${
                  isSelected
                    ? 'bg-cyan-50/80 dark:bg-teal-500/10'
                    : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-[#F4F4F6] group-hover:text-cyan-800 dark:group-hover:text-teal-300 transition-colors">
                      {service.name}
                    </span>

                    {activeCategory === 'Todos' && (
                      <span className="text-xs text-slate-500 dark:text-[#8A94A6]">
                        · {service.category}
                      </span>
                    )}

                    {isSelected && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 dark:text-teal-300">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Seleccionado</span>
                      </span>
                    )}
                  </div>

                  <p className="mt-1 text-sm leading-snug text-slate-600 dark:text-[#A1A8B3]">
                    {service.shortDescription}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0 pt-1 sm:pt-0">
                  {service.confirmedPrice !== null ? (
                    <span className="font-mono text-sm font-semibold tabular-nums text-cyan-700 dark:text-teal-300 whitespace-nowrap">
                      Muebles 2+3: {formatCurrencyRD(service.confirmedPrice)}
                    </span>
                  ) : (
                    <span className="text-xs sm:text-sm font-medium text-slate-600 dark:text-[#94A3B8] whitespace-nowrap">
                      Cotización rápida
                    </span>
                  )}

                  <ChevronRight
                    className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${
                      isSelected
                        ? 'text-cyan-700 dark:text-teal-300'
                        : 'text-slate-400 group-hover:text-cyan-700 dark:text-[#64748B] dark:group-hover:text-teal-300'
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
