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
      className="border-b border-white/10 bg-[#090B0E] py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs sm:text-sm font-medium text-teal-400">
              Catálogo de Servicios
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F4F6] text-balance">
              Limpiezas profundas adaptadas a cada superficie y propiedad.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#A1A8B3]">
              Selecciona cualquier servicio para pre-cargarlo en el cotizador. Solo el lavado
              de muebles 2+3 cuenta con tarifa fija confirmada hasta el momento; los demás
              servicios se cotizan por confirmar según tamaño y condición.
            </p>
          </div>

          {/* Filtro interactivo por categoría */}
          <div
            role="tablist"
            aria-label="Filtrar servicios por categoría"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#11151B] p-1 self-start"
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
                  className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                    isActive
                      ? 'bg-teal-500 text-[#061312]'
                      : 'text-[#A1A8B3] hover:text-[#F4F4F6]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Lista / Grid de servicios sin anidamientos pesados ni píldoras decorativas */}
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredServices.map((service) => {
            const isSelected = service.id === selectedServiceId;
            return (
              <article
                key={service.id}
                className={`flex flex-col justify-between rounded-2xl border bg-[#11151B] p-6 transition-colors duration-150 ${
                  isSelected
                    ? 'border-teal-400/70'
                    : 'border-white/10 hover:border-white/25'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-[#8A94A6]">
                    <span>
                      {service.number}. {service.category}
                    </span>
                    <span className="font-mono tabular-nums">
                      Mín. {service.minDurationMinutes} min
                    </span>
                  </div>

                  <h3 className="mt-3 font-display text-lg sm:text-xl font-semibold text-[#F4F4F6]">
                    {service.name}
                  </h3>

                  <p className="mt-2 text-sm leading-relaxed text-[#A1A8B3]">
                    {service.shortDescription}
                  </p>

                  {service.operationalNote && (
                    <p className="mt-3 text-xs leading-relaxed text-[#94A3B8] border-t border-white/10 pt-3">
                      {service.operationalNote}
                    </p>
                  )}
                </div>

                <div className="mt-6 flex items-center justify-between gap-4 border-t border-white/10 pt-4">
                  <div>
                    <p className="text-[11px] text-[#8A94A6]">Tarifa base</p>
                    {service.confirmedPrice !== null ? (
                      <p className="font-mono text-sm sm:text-base font-semibold tabular-nums text-teal-300">
                        2+3: {formatCurrencyRD(service.confirmedPrice)}
                      </p>
                    ) : (
                      <p className="text-sm font-medium text-[#E2E6EC]">
                        Cotización por confirmar
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleChooseService(service.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#171C24] px-4 py-2 text-xs sm:text-sm font-medium text-[#F4F4F6] transition-colors duration-150 hover:border-teal-400/60 hover:text-teal-300 active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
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
