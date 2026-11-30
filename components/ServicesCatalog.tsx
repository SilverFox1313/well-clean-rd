'use client';

import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { SERVICES_CATALOG } from '@/data/wellclean-config';
import { formatCurrencyRD } from '@/lib/quote-logic';
import type { ServiceCategory } from '@/types/wellclean';

interface ServicesCatalogProps {
  selectedServiceId: string;
  onSelectServiceForQuote: (serviceId: string) => void;
}

const CATEGORY_FILTERS: Array<'Todos' | ServiceCategory> = [
  'Todos',
  'Tapicería y Textiles',
  'Espacios y Propiedades',
];

export default function ServicesCatalog({
  selectedServiceId,
  onSelectServiceForQuote,
}: ServicesCatalogProps) {
  const [activeCategory, setActiveCategory] = useState<'Todos' | ServiceCategory>('Todos');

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
      className="border-b border-slate-200 bg-slate-50 py-14 sm:py-20 dark:border-white/10 dark:bg-[#090B0E]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs sm:text-sm font-medium text-cyan-700 dark:text-teal-400">
              Catálogo de Servicios
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-[#F4F4F6] text-balance">
              Limpiezas profundas adaptadas a cada superficie y propiedad.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-[#A1A8B3]">
              Selecciona cualquier servicio para pre-cargarlo en el cotizador. Solo el lavado
              de muebles 2+3 cuenta con tarifa fija confirmada hasta el momento; los demás
              servicios se cotizan por confirmar según tamaño y condición.
            </p>
          </div>

          {/* Filtro interactivo por categoría */}
          <div
            role="tablist"
            aria-label="Filtrar servicios por categoría"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 self-start dark:border-white/10 dark:bg-[#11151B]"
          >
            {CATEGORY_FILTERS.map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveCategory(cat)}
                  className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-teal-400 ${
                    isActive
                      ? 'bg-cyan-700 text-white dark:bg-teal-500 dark:text-[#061312]'
                      : 'text-slate-600 hover:text-slate-950 dark:text-[#A1A8B3] dark:hover:text-[#F4F4F6]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lista / Grid de servicios */}
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredServices.map((service) => {
            const isSelected = service.id === selectedServiceId;
            return (
              <article
                key={service.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-6 transition-colors duration-150 dark:bg-[#11151B] ${
                  isSelected
                    ? 'border-cyan-600 ring-1 ring-cyan-600/20 dark:border-teal-400/70 dark:ring-0'
                    : 'border-slate-200 hover:border-slate-300 dark:border-white/10 dark:hover:border-white/25'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-[#8A94A6]">
                    <span>
                      {service.number}. {service.category}
                    </span>
                    <span className="font-mono tabular-nums">
                      Mín. {service.minDurationMinutes} min
                    </span>
                  </div>

                  <h3 className="mt-3 font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-[#F4F4F6]">
                    {service.name}
                  </h3>

                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#A1A8B3]">
                    {service.shortDescription}
                  </p>

                  {service.operationalNote && (
                    <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600 dark:border-white/10 dark:text-[#94A3B8]">
                      {service.operationalNote}
                    </p>
                  )}
                </div>

                <div className="mt-6 flex items-center justify-between gap-4 border-t border-slate-100 pt-4 dark:border-white/10">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-[#8A94A6]">
                      Tarifa base
                    </p>
                    {service.confirmedPrice !== null ? (
                      <p className="font-mono text-sm sm:text-base font-semibold tabular-nums text-cyan-700 dark:text-teal-300">
                        2+3: {formatCurrencyRD(service.confirmedPrice)}
                      </p>
                    ) : (
                      <p className="text-sm font-medium text-slate-800 dark:text-[#E2E6EC]">
                        Cotización por confirmar
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleChooseService(service.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs sm:text-sm font-medium text-slate-900 transition-colors duration-150 hover:border-cyan-600 hover:bg-cyan-50 hover:text-cyan-800 dark:border-white/15 dark:bg-[#171C24] dark:text-[#F4F4F6] dark:hover:border-teal-400/60 dark:hover:bg-[#171C24] dark:hover:text-teal-300 active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-teal-400"
                  >
                    <span>Cotizar</span>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
