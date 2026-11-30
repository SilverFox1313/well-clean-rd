'use client';

import { MapPin, ArrowUpRight } from 'lucide-react';
import { COVERAGE_ZONES } from '@/data/wellclean-config';

interface CoverageSectionProps {
  onSelectZoneForQuote: (zoneId: string) => void;
}

export default function CoverageSection({
  onSelectZoneForQuote,
}: CoverageSectionProps) {
  const metroZone = COVERAGE_ZONES.find((z) => !z.hasExtraTransferFee);
  const extraFeeZones = COVERAGE_ZONES.filter((z) => z.hasExtraTransferFee);

  const handleChooseZone = (zoneId: string) => {
    onSelectZoneForQuote(zoneId);
    const el = document.getElementById('cotizador');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      id="cobertura"
      className="border-b border-slate-200 bg-slate-50 py-14 sm:py-20 dark:border-white/10 dark:bg-[#090B0E]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs sm:text-sm font-medium text-cyan-700 dark:text-teal-400">
            Cobertura Geográfica
          </p>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-[#F4F4F6] text-balance">
            Cobertura en Santo Domingo y zonas con traslado adicional.
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-[#A1A8B3]">
            La zona metropolitana no tiene costo adicional por traslado. Las demás zonas y
            provincias listadas cuentan con recargo adicional por traslado cuyo monto se
            confirma al momento de cotizar según la dirección exacta.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Bloque 1: Zona Metropolitana sin costo adicional */}
          <div className="flex flex-col justify-between rounded-2xl border border-cyan-600/40 bg-white p-6 sm:p-8 dark:border-teal-400/35 dark:bg-[#11151B] lg:col-span-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-cyan-700 dark:text-teal-300">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Cobertura base · Sin costo adicional</span>
              </div>

              <h3 className="mt-3 font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-[#F4F4F6]">
                Zona Metropolitana
              </h3>

              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-[#B2BAC6]">
                Traslado incluido sin cargo extra dentro de nuestra cobertura metropolitana
                principal. Selecciona esta opción en el cotizador si tu servicio está dentro
                de la zona metropolitana sin recargo.
              </p>

              <div className="mt-6 border-t border-slate-100 pt-4 text-sm text-slate-800 dark:border-white/10 dark:text-[#E2E6EC]">
                <p className="font-medium">Costo por traslado: RD$0 (Incluido)</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#8A94A6]">
                  Sujeto a confirmación de sector específico vía WhatsApp.
                </p>
              </div>
            </div>

            {metroZone && (
              <button
                type="button"
                onClick={() => handleChooseZone(metroZone.id)}
                className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-cyan-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-cyan-800 dark:bg-teal-500 dark:text-[#061312] dark:hover:bg-teal-400 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-teal-300"
              >
                <span>Cotizar en Zona Metropolitana</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Bloque 2: Otras zonas y provincias con recargo adicional por traslado */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-white/10 dark:bg-[#11151B] lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500 dark:text-[#8A94A6]">
                Zonas y provincias reportadas · Recargo adicional por traslado
              </p>
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                Recargo por confirmar
              </span>
            </div>

            <h3 className="mt-2 font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-[#F4F4F6]">
              Otras zonas y provincias atendidas
            </h3>

            <p className="mt-2 text-sm text-slate-600 dark:text-[#A1A8B3]">
              Toca una zona para seleccionarla directamente en el cotizador:
            </p>

            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {extraFeeZones.map((zone) => (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => handleChooseZone(zone.id)}
                  className="group flex min-h-[46px] items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-left transition-colors duration-150 hover:border-cyan-600 hover:bg-cyan-50/70 dark:border-white/10 dark:bg-[#161B22] dark:hover:border-teal-400/50 dark:hover:bg-[#1A2029] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-teal-400"
                >
                  <span className="text-sm font-medium text-slate-800 group-hover:text-cyan-800 dark:text-[#E2E6EC] dark:group-hover:text-teal-300">
                    {zone.name}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-[#8A94A6] whitespace-nowrap shrink-0">
                    + Traslado
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
