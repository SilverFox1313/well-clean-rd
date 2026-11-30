'use client';

import { useState } from 'react';
import { Camera, Film, SlidersHorizontal } from 'lucide-react';
import { BEFORE_AFTER_PLACEHOLDERS } from '@/data/wellclean-config';

type MediaFilter = 'all' | 'photo' | 'video';

export default function BeforeAfterGallery() {
  const [filter, setFilter] = useState<MediaFilter>('all');
  // Estado por tarjeta para alternar vista previa "Antes" / "Después" en los placeholders fotográficos
  const [previewPhaseById, setPreviewPhaseById] = useState<
    Record<string, 'before' | 'after'>
  >({});

  const items =
    filter === 'all'
      ? BEFORE_AFTER_PLACEHOLDERS
      : BEFORE_AFTER_PLACEHOLDERS.filter((item) => item.mediaType === filter);

  const togglePhase = (id: string, phase: 'before' | 'after') => {
    setPreviewPhaseById((prev) => ({ ...prev, [id]: phase }));
  };

  return (
    <section
      id="antes-despues"
      className="border-b border-white/10 bg-[#090B0E] py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs sm:text-sm font-medium text-teal-400">
              Galería de Resultados · Espacios Multimedia Listos
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F4F6] text-balance">
              Antes y Después preparados para fotos y videos reales.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#A1A8B3]">
              Espacios identificados y estructurados para insertar tus fotografías
              comparativas y videos reales de extracción e higienización sin modificar el
              diseño.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filtrar galería por tipo de medio"
            className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#11151B] p-1 self-start"
          >
            {[
              { id: 'all' as const, label: 'Todos' },
              { id: 'photo' as const, label: 'Fotos' },
              { id: 'video' as const, label: 'Videos' },
            ].map((tab) => {
              const isActive = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[40px] rounded-lg px-4 py-2 text-xs sm:text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                    isActive
                      ? 'bg-teal-500 text-[#061312]'
                      : 'text-[#A1A8B3] hover:text-[#F4F4F6]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const activePhase = previewPhaseById[item.id] ?? 'after';

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#11151B]"
              >
                {/* Marco multimedia placeholder identificado */}
                <div className="relative aspect-[4/3] w-full border-b border-white/10 bg-[#0D1117] p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#8A94A6]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#E2E6EC]">
                      {item.mediaType === 'photo' ? (
                        <Camera className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                      ) : (
                        <Film className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                      )}
                      <span>
                        {item.mediaType === 'photo'
                          ? 'Espacio para Foto Antes / Después'
                          : 'Espacio para Video Real'}
                      </span>
                    </span>
                    <span>{item.serviceType}</span>
                  </div>

                  {/* Visualización interactiva del placeholder */}
                  <div className="my-auto flex flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-[#131922] px-4 py-6 text-center">
                    {item.mediaType === 'photo' ? (
                      <>
                        <SlidersHorizontal
                          className="h-5 w-5 text-teal-400/80 mb-2"
                          aria-hidden="true"
                        />
                        <p className="text-xs font-semibold text-teal-300">
                          {activePhase === 'before' ? 'VISTA ANTES' : 'VISTA DESPUÉS'}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#B2BAC6]">
                          {activePhase === 'before'
                            ? item.beforePlaceholderLabel
                            : item.afterPlaceholderLabel}
                        </p>
                      </>
                    ) : (
                      <>
                        <Film
                          className="h-5 w-5 text-teal-400/80 mb-2"
                          aria-hidden="true"
                        />
                        <p className="text-xs font-semibold text-teal-300">
                          REPRODUCTOR DE VIDEO PENDIENTE
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#B2BAC6]">
                          {item.videoPlaceholderLabel}
                        </p>
                      </>
                    )}
                  </div>

                  {/* Controles interactivos para alternar Antes / Después en placeholders de foto */}
                  {item.mediaType === 'photo' ? (
                    <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#090B0E] p-1">
                      <button
                        type="button"
                        onClick={() => togglePhase(item.id, 'before')}
                        className={`min-h-[36px] rounded-md text-xs font-medium transition-colors ${
                          activePhase === 'before'
                            ? 'bg-white/15 text-[#F4F4F6]'
                            : 'text-[#8A94A6] hover:text-[#E2E6EC]'
                        }`}
                      >
                        Antes
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePhase(item.id, 'after')}
                        className={`min-h-[36px] rounded-md text-xs font-medium transition-colors ${
                          activePhase === 'after'
                            ? 'bg-teal-500 text-[#061312]'
                            : 'text-[#8A94A6] hover:text-[#E2E6EC]'
                        }`}
                      >
                        Después
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-[11px] text-[#8A94A6]">
                      <span>{item.beforePlaceholderLabel}</span>
                      <span aria-hidden="true">→</span>
                      <span>{item.afterPlaceholderLabel}</span>
                    </div>
                  )}
                </div>

                <div className="p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#8A94A6]">
                    <span>{item.locationLabel}</span>
                    <span className="font-mono tabular-nums">
                      {item.durationOrTurnaround}
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-base sm:text-lg font-semibold text-[#F4F4F6]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                    {item.notes}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
