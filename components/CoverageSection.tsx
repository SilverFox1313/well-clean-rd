'use client';

import { useState } from 'react';
import { ArrowUpRight, MapPin } from 'lucide-react';
import { COVERAGE_ZONES } from '@/data/wellclean-config';
import type { CoverageZone } from '@/types/wellclean';

interface CoverageSectionProps {
  selectedZoneId?: string;
  onSelectZoneForQuote: (zoneId: string) => void;
}

const ISLAND_LABELS: Array<{
  zoneId: string;
  label: string;
  x: number;
  y: number;
  isCoastCallout?: boolean;
}> = [
  { zoneId: 'bani', label: 'Baní', x: 353, y: 332 },
  { zoneId: 'san-cristobal', label: 'S. Cristóbal', x: 400, y: 306 },
  {
    zoneId: 'juan-dolio',
    label: 'Juan Dolio',
    x: 548,
    y: 356,
    isCoastCallout: true,
  },
  { zoneId: 'bavaro-punta-cana', label: 'Bávaro / Punta Cana', x: 697, y: 312 },
];

const GSD_INSET_REGIONS: Array<{
  zoneId: string;
  shortLabel: string;
  x: number;
  y: number;
  w: number;
  h: number;
  isPrimary?: boolean;
}> = [
  {
    zoneId: 'pedro-brand',
    shortLabel: 'Pedro Brand',
    x: 394,
    y: 416,
    w: 84,
    h: 34,
  },
  {
    zoneId: 'santo-domingo-norte',
    shortLabel: 'SD Norte',
    x: 482,
    y: 416,
    w: 88,
    h: 34,
  },
  {
    zoneId: 'santo-domingo-este',
    shortLabel: 'SD Este',
    x: 574,
    y: 416,
    w: 88,
    h: 34,
  },
  {
    zoneId: 'boca-chica',
    shortLabel: 'Boca Chica',
    x: 666,
    y: 416,
    w: 84,
    h: 34,
  },
  {
    zoneId: 'haina',
    shortLabel: 'Haina',
    x: 394,
    y: 454,
    w: 76,
    h: 34,
  },
  {
    zoneId: 'santo-domingo-oeste',
    shortLabel: 'SD Oeste',
    x: 474,
    y: 454,
    w: 82,
    h: 34,
  },
  {
    zoneId: 'zona-metropolitana',
    shortLabel: 'Zona Metro (RD$0)',
    x: 560,
    y: 454,
    w: 108,
    h: 34,
    isPrimary: true,
  },
  {
    zoneId: 'distrito-nacional',
    shortLabel: 'Distrito Nac.',
    x: 672,
    y: 454,
    w: 78,
    h: 34,
  },
];

export default function CoverageSection({
  selectedZoneId,
  onSelectZoneForQuote,
}: CoverageSectionProps) {
  const [inspectionOverride, setInspectionOverride] = useState<{
    forSelectedZoneId: string | undefined;
    zoneId: string;
  }>({
    forSelectedZoneId: selectedZoneId,
    zoneId: selectedZoneId || 'zona-metropolitana',
  });

  const inspectedZoneId =
    inspectionOverride.forSelectedZoneId === selectedZoneId
      ? inspectionOverride.zoneId
      : selectedZoneId || 'zona-metropolitana';

  const setInspectedZoneId = (zoneId: string) => {
    setInspectionOverride({
      forSelectedZoneId: selectedZoneId,
      zoneId,
    });
  };

  const activeZone: CoverageZone =
    COVERAGE_ZONES.find((z) => z.id === inspectedZoneId) ?? COVERAGE_ZONES[0];

  const displayZoneName =
    activeZone.id === 'zona-metropolitana'
      ? 'Zona Metropolitana'
      : activeZone.name;

  const handleChooseZone = (zoneId: string) => {
    setInspectedZoneId(zoneId);
    onSelectZoneForQuote(zoneId);
    const el = document.getElementById('cotizador');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const getRegionFillClass = (zoneId: string, isPrimary = false) => {
    const isActive = activeZone.id === zoneId;
    if (isPrimary) {
      return isActive
        ? 'fill-[#1085BC] stroke-[#0C70A1] dark:fill-[#08AFEB] dark:stroke-white'
        : 'fill-[#159DD7] stroke-[#1085BC] hover:fill-[#1085BC] dark:fill-[#159DD7] dark:stroke-[#08AFEB] dark:hover:fill-[#1085BC]';
    }
    return isActive
      ? 'fill-amber-500 stroke-amber-800 dark:fill-amber-300 dark:stroke-white'
      : 'fill-amber-300 stroke-amber-600/70 hover:fill-amber-400 dark:fill-amber-400/75 dark:stroke-amber-200/70 dark:hover:fill-amber-300';
  };

  const neutralProvinceClass =
    'fill-white stroke-slate-300 dark:fill-slate-800/75 dark:stroke-slate-700';

  return (
    <section
      id="cobertura"
      className="border-b border-slate-200 bg-slate-50 py-9 md:py-20 dark:border-slate-800/80 dark:bg-[#06090c]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Encabezado alineado a la izquierda */}
        <div className="flex flex-col gap-3 md:gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs sm:text-sm font-medium text-[#0D77A8] dark:text-[#08AFEB]">
              Cobertura Geográfica
            </p>
            <h2 className="mt-1 md:mt-1.5 font-display text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              Cobertura en Santo Domingo y zonas con traslado adicional.
            </h2>
            <p className="mt-2 hidden md:block text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Haz clic o toca cualquier región iluminada del mapa para ver su
              condición de traslado y seleccionarla en el cotizador.
            </p>
          </div>

          {/* Leyenda mínima de solo 2 indicadores */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 md:gap-5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 shrink-0">
            <div className="flex items-center gap-1.5 md:gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 md:h-3 md:w-3 rounded-sm bg-[#159DD7] dark:bg-[#159DD7]"
              />
              <span>Cobertura base sin costo adicional</span>
            </div>
            <div className="flex items-center gap-1.5 md:gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 md:h-3 md:w-3 rounded-sm bg-amber-400 dark:bg-amber-300"
              />
              <span>Zonas con recargo por traslado</span>
            </div>
          </div>
        </div>

        {/* Mapa SVG interactivo + Tarjeta/Tooltip de zona seleccionada */}
        <div className="mt-4 md:mt-8 grid grid-cols-1 gap-3 md:gap-6 lg:grid-cols-12 lg:items-start">
          {/* Mapa SVG de República Dominicana */}
          <div
            data-tour="coverage-map"
            className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100/75 p-2 md:p-5 lg:col-span-8 dark:border-slate-800 dark:bg-[#0e151b]"
          >
            <svg
              viewBox="0 0 800 515"
              role="img"
              aria-label="Mapa interactivo de cobertura de Well Clean RD en República Dominicana"
              className="h-auto max-h-[240px] sm:max-h-[280px] md:max-h-none w-full select-none"
            >
              {/* Provincias fuera de cobertura (neutro discreto) */}
              <g aria-label="Provincias fuera de cobertura directa">
                {/* Noroeste: Monte Cristi / Dajabón / Valverde / Santiago Rodríguez */}
                <path
                  d="M 101 100 L 120 71 L 190 66 L 241 60 L 248 122 L 185 158 L 108 148 Z"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                  className={neutralProvinceClass}
                />
                {/* Cibao Norte y Central: Puerto Plata / Santiago / La Vega / Espaillat / Duarte */}
                <path
                  d="M 241 60 L 299 82 L 353 89 L 447 110 L 456 159 L 420 205 L 395 255 L 330 265 L 260 220 L 248 122 Z"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                  className={neutralProvinceClass}
                />
                {/* Nordeste y Samaná */}
                <path
                  d="M 447 110 L 468 145 L 493 189 L 514 170 L 587 174 L 553 192 L 503 207 L 485 215 L 445 205 L 456 159 Z"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                  className={neutralProvinceClass}
                />
                {/* Suroeste y Sur Profundo: San Juan / Azua / Barahona / Pedernales */}
                <path
                  d="M 108 148 L 185 158 L 248 122 L 260 220 L 330 265 L 335 320 L 320 349 L 292 336 L 245 362 L 222 377 L 196 432 L 151 487 L 101 408 L 82 325 L 110 251 Z"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                  className={neutralProvinceClass}
                />
                {/* Monte Plata / Interior Central */}
                <path
                  d="M 395 255 L 420 205 L 485 215 L 515 245 L 505 288 L 418 282 L 385 275 Z"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                  className={neutralProvinceClass}
                />
                {/* Hato Mayor / El Seibo / Interior Este */}
                <path
                  d="M 503 207 L 542 218 L 606 233 L 655 252 L 642 308 L 564 312 L 528 310 L 505 288 L 515 245 L 485 215 Z"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                  className={neutralProvinceClass}
                />
                {/* San Pedro interior / La Romana */}
                <path
                  d="M 564 312 L 642 308 L 682 322 L 645 345 L 620 336 L 564 336 Z"
                  strokeWidth="1.25"
                  strokeLinejoin="round"
                  className={neutralProvinceClass}
                />
              </g>

              {/* Regiones con cobertura iluminadas en la silueta de la isla */}
              <g aria-label="Zonas con cobertura en República Dominicana">
                {/* Baní (Peravia) */}
                <path
                  d="M 330 265 L 385 275 L 390 330 L 366 368 L 323 377 L 320 349 L 335 320 Z"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  tabIndex={0}
                  role="button"
                  aria-label="Baní: Recargo adicional por traslado"
                  onClick={() => setInspectedZoneId('bani')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInspectedZoneId('bani');
                    }
                  }}
                  className={`cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 ${getRegionFillClass(
                    'bani'
                  )}`}
                />

                {/* San Cristóbal */}
                <path
                  d="M 385 275 L 418 282 L 422 338 L 400 371 L 366 368 L 390 330 Z"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  tabIndex={0}
                  role="button"
                  aria-label="San Cristóbal: Recargo adicional por traslado"
                  onClick={() => setInspectedZoneId('san-cristobal')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInspectedZoneId('san-cristobal');
                    }
                  }}
                  className={`cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 ${getRegionFillClass(
                    'san-cristobal'
                  )}`}
                />

                {/* Gran Santo Domingo exterior en isla (Pedro Brand, SD Norte, SD Oeste, SD Este, Haina, Distrito Nacional) */}
                <path
                  d="M 418 282 L 505 288 L 498 308 L 501 333 L 450 327 L 422 338 Z"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  tabIndex={0}
                  role="button"
                  aria-label="Gran Santo Domingo (zonas con recargo por traslado)"
                  onClick={() => setInspectedZoneId('distrito-nacional')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInspectedZoneId('distrito-nacional');
                    }
                  }}
                  className={`cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 ${getRegionFillClass(
                    'distrito-nacional'
                  )}`}
                />

                {/* Zona Metropolitana (núcleo primario en isla) */}
                <circle
                  cx="453"
                  cy="310"
                  r="13"
                  strokeWidth="2"
                  tabIndex={0}
                  role="button"
                  aria-label="Zona Metropolitana: Cobertura base sin costo adicional"
                  onClick={() => setInspectedZoneId('zona-metropolitana')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInspectedZoneId('zona-metropolitana');
                    }
                  }}
                  className={`cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 ${getRegionFillClass(
                    'zona-metropolitana',
                    true
                  )}`}
                />

                {/* Boca Chica */}
                <path
                  d="M 498 308 L 528 310 L 528 335 L 501 333 Z"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  tabIndex={0}
                  role="button"
                  aria-label="Boca Chica: Recargo adicional por traslado"
                  onClick={() => setInspectedZoneId('boca-chica')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInspectedZoneId('boca-chica');
                    }
                  }}
                  className={`cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 ${getRegionFillClass(
                    'boca-chica'
                  )}`}
                />

                {/* Juan Dolio */}
                <path
                  d="M 528 310 L 564 312 L 564 336 L 536 336 L 528 335 Z"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  tabIndex={0}
                  role="button"
                  aria-label="Juan Dolio: Recargo adicional por traslado"
                  onClick={() => setInspectedZoneId('juan-dolio')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInspectedZoneId('juan-dolio');
                    }
                  }}
                  className={`cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 ${getRegionFillClass(
                    'juan-dolio'
                  )}`}
                />

                {/* Bávaro / Punta Cana */}
                <path
                  d="M 642 308 L 655 252 L 699 270 L 742 303 L 731 334 L 686 373 L 645 345 L 682 322 Z"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  tabIndex={0}
                  role="button"
                  aria-label="Bávaro / Punta Cana: Recargo adicional por traslado"
                  onClick={() => setInspectedZoneId('bavaro-punta-cana')}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setInspectedZoneId('bavaro-punta-cana');
                    }
                  }}
                  className={`cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 ${getRegionFillClass(
                    'bavaro-punta-cana'
                  )}`}
                />
              </g>

              {/* Etiquetas geográficas discretas en la isla */}
              <g className="pointer-events-none">
                <text
                  x="318"
                  y="156"
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[12px] font-medium"
                >
                  Cibao / Norte
                </text>
                <text
                  x="196"
                  y="328"
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500 text-[12px] font-medium"
                >
                  Sur
                </text>
                {ISLAND_LABELS.map((item) => (
                  <text
                    key={item.zoneId}
                    x={item.x}
                    y={item.y}
                    textAnchor="middle"
                    className={
                      item.isCoastCallout
                        ? 'fill-slate-700 dark:fill-slate-200 text-[10px] font-semibold'
                        : 'fill-slate-900 dark:fill-slate-950 text-[10px] font-semibold'
                    }
                  >
                    {item.label}
                  </text>
                ))}
              </g>

              {/* Líneas guía hacia el recuadro ampliado de Gran Santo Domingo */}
              <line
                x1="444"
                y1="327"
                x2="386"
                y2="390"
                strokeDasharray="4 4"
                className="stroke-cyan-700/45 dark:stroke-cyan-400/45"
                strokeWidth="1.25"
              />
              <line
                x1="505"
                y1="333"
                x2="758"
                y2="390"
                strokeDasharray="4 4"
                className="stroke-cyan-700/45 dark:stroke-cyan-400/45"
                strokeWidth="1.25"
              />

              {/* Recuadro de detalle cartográfico para Gran Santo Domingo y Boca Chica */}
              <g aria-label="Detalle interactivo de Gran Santo Domingo">
                <rect
                  x="386"
                  y="390"
                  width="372"
                  height="110"
                  rx="14"
                  className="fill-white/95 stroke-slate-300 dark:fill-[#091016]/95 dark:stroke-slate-700"
                  strokeWidth="1.25"
                />
                <text
                  x="400"
                  y="408"
                  className="fill-slate-600 dark:fill-slate-400 text-[11px] font-semibold"
                >
                  Detalle Gran Santo Domingo y costa este cercana
                </text>

                {GSD_INSET_REGIONS.map((item) => {
                  const isActive = activeZone.id === item.zoneId;
                  return (
                    <g
                      key={item.zoneId}
                      tabIndex={0}
                      role="button"
                      aria-label={`${item.shortLabel}: ${
                        item.isPrimary
                          ? 'Sin costo adicional por traslado'
                          : 'Recargo adicional por traslado'
                      }`}
                      onClick={() => setInspectedZoneId(item.zoneId)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setInspectedZoneId(item.zoneId);
                        }
                      }}
                      className="cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500"
                    >
                      <rect
                        x={item.x}
                        y={item.y}
                        width={item.w}
                        height={item.h}
                        rx="8"
                        strokeWidth={isActive ? '2' : '1.25'}
                        className={`transition-colors duration-150 ${getRegionFillClass(
                          item.zoneId,
                          item.isPrimary
                        )}`}
                      />
                      <text
                        x={item.x + item.w / 2}
                        y={item.y + item.h / 2 + 4}
                        textAnchor="middle"
                        className={`pointer-events-none text-[10.5px] font-semibold ${
                          item.isPrimary
                            ? 'fill-white'
                            : 'fill-slate-900 dark:fill-slate-950'
                        }`}
                      >
                        {item.shortLabel}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          {/* Barra compacta de zona seleccionada (vista móvil) */}
          <div className="block md:hidden rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-[#0e151b]">
            <div data-faq-avoid="true" className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-1.5">
                  <MapPin
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      activeZone.hasExtraTransferFee
                        ? 'text-amber-600 dark:text-amber-300'
                        : 'text-[#0D77A8] dark:text-[#08AFEB]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="break-words font-display text-sm font-bold leading-snug text-slate-900 dark:text-slate-100">
                    {displayZoneName}
                  </span>
                </div>
                <p
                  className={`mt-0.5 pl-5 text-xs font-medium leading-snug ${
                    activeZone.hasExtraTransferFee
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-[#0D77A8] dark:text-[#08AFEB]'
                  }`}
                >
                  {activeZone.hasExtraTransferFee
                    ? 'Recargo adicional por traslado'
                    : 'RD$0 incluido'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleChooseZone(activeZone.id)}
                className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#159DD7] px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
              >
                <span>Cotizar</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Tarjeta / Tooltip limpia de la zona activa (vista escritorio) */}
          <aside className="hidden md:block lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0e151b]">
            <div className="flex items-center gap-2 text-xs font-medium">
              <MapPin
                className={`h-4 w-4 shrink-0 ${
                  activeZone.hasExtraTransferFee
                    ? 'text-amber-600 dark:text-amber-300'
                    : 'text-[#0D77A8] dark:text-[#08AFEB]'
                }`}
                aria-hidden="true"
              />
              <span
                className={
                  activeZone.hasExtraTransferFee
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-[#0D77A8] dark:text-[#08AFEB]'
                }
              >
                {activeZone.hasExtraTransferFee
                  ? 'Zona con recargo por traslado'
                  : 'Cobertura base · Sin costo adicional'}
              </span>
            </div>

            <h3 className="mt-3 break-words font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              {displayZoneName}
            </h3>

            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {activeZone.hasExtraTransferFee
                ? 'Esta zona cuenta con recargo adicional por traslado. El monto final se confirma por WhatsApp según la dirección exacta.'
                : 'Traslado incluido sin costo adicional (RD$0) dentro de nuestra cobertura metropolitana principal.'}
            </p>

            <div className="mt-5 border-t border-slate-200 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <p className="font-medium text-slate-800 dark:text-slate-200">
                Condición de traslado:{' '}
                <span className="font-mono">
                  {activeZone.hasExtraTransferFee
                    ? 'Recargo adicional por confirmar'
                    : 'RD$0 (Incluido)'}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleChooseZone(activeZone.id)}
              className="mt-6 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#159DD7] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
            >
              <span>Seleccionar en el cotizador</span>
              <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
          </aside>
        </div>
      </div>
    </section>
  );
}
