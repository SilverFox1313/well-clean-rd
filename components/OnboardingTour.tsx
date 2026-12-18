'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Compass, X } from 'lucide-react';

export const ONBOARDING_STORAGE_KEY = 'wellclean_onboarding_completed_v1';

interface TourStep {
  id: string;
  targetId: string | null;
  title: string;
  description: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    targetId: null,
    title: 'Bienvenido a Well Clean RD',
    description:
      'Te mostramos en menos de 1 minuto cómo ver resultados reales, elegir tu zona y cotizar o apartar tu servicio en línea.',
  },
  {
    id: 'before-after',
    targetId: 'before-after',
    title: 'Compara resultados y preselecciona',
    description:
      'Alterna entre «Ver Antes» y «Ver Después», ajusta tamaño o cantidad en cualquier tarjeta y toca «Cotizar / Agendar» para llevar el servicio al cotizador.',
  },
  {
    id: 'coverage-map',
    targetId: 'coverage-map',
    title: 'Selecciona tu zona en el mapa',
    description:
      'Toca cualquier región iluminada (azul sin costo adicional o ámbar con traslado por confirmar) y presiona el botón para aplicarla a tu estimado.',
  },
  {
    id: 'quote-booking',
    targetId: 'quote-booking',
    title: 'Revisa tu estimado y registra tu solicitud',
    description:
      'Elige fecha y horario disponible, verifica tu estimado aquí y presiona «Registrar solicitud». Al finalizar podrás enviarnos el resumen por WhatsApp de forma opcional.',
  },
  {
    id: 'faq-chatbot',
    targetId: 'faq-chatbot',
    title: 'Resuelve dudas en el asistente rápido',
    description:
      '¿Preguntas sobre tiempos de secado, alfombras o mascotas? Toca una consulta rápida aquí o abre el botón «FAQ Rápido» cuando navegues por la página.',
  },
];

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface ViewportSize {
  width: number;
  height: number;
}

interface OnboardingTourProps {
  isOpen: boolean;
  onRequestAutoOpen: () => void;
  onClose: () => void;
}

function markOnboardingCompleted() {
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
  } catch {
    // Ignorar errores en modo privado / restricciones de almacenamiento
  }
}

function OnboardingTourOverlay({ onClose }: { onClose: () => void }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState<ViewportSize>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const totalSteps = TOUR_STEPS.length;
  const currentStep = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === totalSteps - 1;

  const finishTour = useCallback(() => {
    markOnboardingCompleted();
    onClose();
  }, [onClose]);

  // Cierre con Escape
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        finishTour();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [finishTour]);

  const hasTarget = Boolean(currentStep.targetId);

  // Desplazamiento al objetivo y seguimiento fluido a 60fps durante el scroll
  useEffect(() => {
    const targetId = currentStep.targetId;
    let rafId = 0;
    let scrollFollowRaf = 0;
    let cancelled = false;

    const measure = () => {
      if (cancelled) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ width: vw, height: vh });

      if (!targetId) {
        setTargetRect(null);
        return;
      }

      const el = document.querySelector<HTMLElement>(
        `[data-tour="${targetId}"]`
      );
      if (!el) {
        setTargetRect(null);
        return;
      }

      const rect = el.getBoundingClientRect();
      setTargetRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      });
    };

    const startTime = performance.now();
    const followSmoothScroll = () => {
      if (cancelled) return;
      measure();
      if (performance.now() - startTime < 900) {
        scrollFollowRaf = window.requestAnimationFrame(followSmoothScroll);
      }
    };

    rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      if (targetId) {
        const targetEl = document.querySelector<HTMLElement>(
          `[data-tour="${targetId}"]`
        );
        if (targetEl) {
          const prefersReduced =
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          targetEl.scrollIntoView({
            behavior: prefersReduced ? 'auto' : 'smooth',
            block: 'center',
          });
        }
      }
      followSmoothScroll();
    });

    const handleReposition = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(measure);
    };

    window.addEventListener('scroll', handleReposition, { passive: true });
    window.addEventListener('resize', handleReposition, { passive: true });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.cancelAnimationFrame(scrollFollowRaf);
      window.removeEventListener('scroll', handleReposition);
      window.removeEventListener('resize', handleReposition);
    };
  }, [currentStep.targetId]);

  const handleNext = () => {
    if (isLastStep) {
      finishTour();
    } else {
      setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
    }
  };

  const handlePrev = () => {
    setStepIndex((prev) => Math.max(0, prev - 1));
  };

  const isMobile = viewport.width < 640;
  const pad = isMobile ? 6 : 8;
  const isSpotlightInViewport =
    Boolean(targetRect) &&
    targetRect !== null &&
    targetRect.top + targetRect.height > 24 &&
    targetRect.top < viewport.height - 24;

  const progressPercent = ((stepIndex + 1) / totalSteps) * 100;

  const cardBody = (
    <div
      data-faq-avoid="true"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
      aria-describedby="onboarding-tour-desc"
      className="relative z-[60] w-full max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-sky-400/40 bg-slate-900 p-5 shadow-2xl shadow-slate-950/60 ring-1 ring-white/10 dark:border-sky-400/60 dark:bg-slate-50 dark:shadow-black/70 dark:ring-slate-900/10"
    >
      {/* Cabecera con indicador de progreso y cierre */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-400/35 bg-sky-950/80 text-[#08AFEB] dark:border-[#159DD7]/30 dark:bg-sky-50 dark:text-[#0D77A8]">
            <Compass className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold tabular-nums text-[#08AFEB] dark:text-[#0D77A8]">
            Paso {stepIndex + 1} de {totalSteps}
          </span>
        </div>

        <button
          type="button"
          onClick={finishTour}
          aria-label="Cerrar guía rápida"
          className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#08AFEB] dark:border-slate-300 dark:bg-white dark:text-slate-700 dark:hover:border-slate-400 dark:hover:bg-slate-100 dark:hover:text-slate-900 dark:focus-visible:ring-[#159DD7]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Barra de progreso */}
      <div
        aria-hidden="true"
        className="mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-800 dark:bg-slate-200"
      >
        <div
          style={{ width: `${progressPercent}%` }}
          className="h-full rounded-full bg-[#08AFEB] transition-all duration-200 dark:bg-[#159DD7]"
        />
      </div>

      <h3
        id="onboarding-tour-title"
        className="mt-3.5 font-display text-base sm:text-lg font-bold leading-snug text-white dark:text-slate-900"
      >
        {currentStep.title}
      </h3>
      <p
        id="onboarding-tour-desc"
        className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-200 dark:text-slate-600"
      >
        {currentStep.description}
      </p>

      {/* Controles de navegación */}
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-800 pt-3.5 dark:border-slate-200">
        <button
          type="button"
          onClick={finishTour}
          className="inline-flex min-h-[40px] items-center justify-center rounded-lg px-2.5 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#08AFEB] dark:text-slate-500 dark:hover:bg-slate-200/70 dark:hover:text-slate-900 dark:focus-visible:ring-[#159DD7] whitespace-nowrap"
        >
          Omitir
        </button>

        <div className="flex items-center gap-2">
          {!isFirstStep && (
            <button
              type="button"
              onClick={handlePrev}
              className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-600 bg-slate-800/60 px-3 py-2 text-xs sm:text-sm font-medium text-slate-100 transition-colors hover:border-slate-500 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#08AFEB] dark:border-slate-300 dark:bg-white dark:text-slate-700 dark:hover:border-slate-400 dark:hover:bg-slate-100 dark:focus-visible:ring-[#159DD7] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Anterior</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#159DD7] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#08AFEB] dark:focus-visible:ring-[#159DD7] whitespace-nowrap"
          >
            <span>
              {isLastStep
                ? 'Finalizar'
                : isFirstStep
                ? 'Empezar guía'
                : 'Siguiente'}
            </span>
            {isLastStep ? (
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50">
      {/* Capa de clic fuera del diálogo para cerrar/omitir y respaldo oscuro cuando el spotlight aún entra al viewport */}
      <div
        aria-hidden="true"
        onClick={finishTour}
        className={`fixed inset-0 transition-opacity duration-200 ${
          !hasTarget
            ? 'bg-slate-900/55 backdrop-blur-xs opacity-100 dark:bg-black/75'
            : isSpotlightInViewport
            ? 'bg-slate-950/65 opacity-0'
            : 'bg-slate-950/65 opacity-100'
        }`}
      />

      {/* Resaltado tipo spotlight sobre el bloque objetivo */}
      {hasTarget && targetRect && (
        <div
          aria-hidden="true"
          style={{
            top: `${targetRect.top - pad}px`,
            left: `${targetRect.left - pad}px`,
            width: `${targetRect.width + pad * 2}px`,
            height: `${targetRect.height + pad * 2}px`,
            boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.66)',
          }}
          className={`pointer-events-none fixed z-[55] rounded-2xl border-2 border-[#159DD7] transition-opacity duration-200 dark:border-[#08AFEB] ${
            isSpotlightInViewport ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* Paso 1 centrado; Pasos 2–5 fijos en la parte inferior sin saltos */}
      {!hasTarget ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-md">{cardBody}</div>
        </div>
      ) : (
        <div className="fixed bottom-4 left-4 right-4 z-[60] mx-auto w-auto max-w-lg pointer-events-none">
          <div className="pointer-events-auto w-full">{cardBody}</div>
        </div>
      )}
    </div>
  );
}

export default function OnboardingTour({
  isOpen,
  onRequestAutoOpen,
  onClose,
}: OnboardingTourProps) {
  useEffect(() => {
    try {
      const completed = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
      if (completed) return;
    } catch {
      return;
    }

    const timer = window.setTimeout(() => {
      onRequestAutoOpen();
    }, 800);

    return () => window.clearTimeout(timer);
  }, [onRequestAutoOpen]);

  if (!isOpen) return null;

  return <OnboardingTourOverlay onClose={onClose} />;
}
