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

  // Desplazamiento al objetivo y seguimiento continuo del rectángulo
  useEffect(() => {
    const targetId = currentStep.targetId;

    const measure = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      });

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

    let rafId = window.requestAnimationFrame(measure);
    let syncTicks = 0;
    const syncInterval = window.setInterval(() => {
      syncTicks += 1;
      measure();
      if (syncTicks >= 16) {
        window.clearInterval(syncInterval);
      }
    }, 50);

    const handleReposition = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(measure);
    };

    window.addEventListener('scroll', handleReposition, { passive: true });
    window.addEventListener('resize', handleReposition, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(syncInterval);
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

  // Cálculo de posición para la tarjeta flotante en pasos con targetRect
  const getFloatingCardStyle = (): React.CSSProperties => {
    if (!targetRect) return {};

    if (isMobile) {
      const targetCenterY = targetRect.top + targetRect.height / 2;
      const placeAtTop = targetCenterY > viewport.height * 0.56;
      return placeAtTop
        ? {
            position: 'fixed',
            top: '12px',
            left: '12px',
            right: '12px',
            maxHeight: 'calc(100vh - 24px)',
          }
        : {
            position: 'fixed',
            bottom: '12px',
            left: '12px',
            right: '12px',
            maxHeight: 'calc(100vh - 24px)',
          };
    }

    const margin = 16;
    const gap = 14;
    const cardWidth = Math.min(400, viewport.width - margin * 2);
    const estimatedCardHeight = 250;

    const clampedLeft = Math.max(
      margin,
      Math.min(targetRect.left, viewport.width - cardWidth - margin)
    );

    const spaceBelow = viewport.height - (targetRect.top + targetRect.height) - margin;
    const spaceAbove = targetRect.top - margin;

    if (spaceBelow >= estimatedCardHeight) {
      return {
        position: 'fixed',
        top: `${Math.max(margin, targetRect.top + targetRect.height + gap)}px`,
        left: `${clampedLeft}px`,
        width: `${cardWidth}px`,
        maxHeight: 'calc(100vh - 32px)',
      };
    }

    if (spaceAbove >= estimatedCardHeight) {
      return {
        position: 'fixed',
        bottom: `${Math.max(margin, viewport.height - targetRect.top + gap)}px`,
        left: `${clampedLeft}px`,
        width: `${cardWidth}px`,
        maxHeight: 'calc(100vh - 32px)',
      };
    }

    // Si el bloque destacado ocupa casi toda la altura visible, anclar abajo sin cubrirlo del todo
    return {
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      width: `${cardWidth}px`,
      maxHeight: 'calc(100vh - 40px)',
    };
  };

  const progressPercent = ((stepIndex + 1) / totalSteps) * 100;

  const cardBody = (
    <div
      data-faq-avoid="true"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
      aria-describedby="onboarding-tour-desc"
      style={targetRect ? getFloatingCardStyle() : undefined}
      className={`${
        targetRect ? 'z-[60]' : 'relative z-[60] w-full max-w-md'
      } overflow-y-auto rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-2xl backdrop-blur-md dark:border-slate-700/80 dark:bg-[#0e151b]/95`}
    >
      {/* Cabecera con indicador de progreso y cierre */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#159DD7]/25 bg-sky-50 text-[#159DD7] dark:border-[#08AFEB]/30 dark:bg-sky-950/50 dark:text-[#08AFEB]">
            <Compass className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold tabular-nums text-[#0D77A8] dark:text-[#08AFEB]">
            Paso {stepIndex + 1} de {totalSteps}
          </span>
        </div>

        <button
          type="button"
          onClick={finishTour}
          aria-label="Cerrar guía rápida"
          className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:bg-slate-700/80 dark:focus-visible:ring-[#08AFEB]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Barra de progreso */}
      <div
        aria-hidden="true"
        className="mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
      >
        <div
          style={{ width: `${progressPercent}%` }}
          className="h-full rounded-full bg-[#159DD7] transition-all duration-200 dark:bg-[#08AFEB]"
        />
      </div>

      <h3
        id="onboarding-tour-title"
        className="mt-3.5 font-display text-base sm:text-lg font-bold leading-snug text-slate-900 dark:text-slate-100"
      >
        {currentStep.title}
      </h3>
      <p
        id="onboarding-tour-desc"
        className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300"
      >
        {currentStep.description}
      </p>

      {/* Controles de navegación */}
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-200 pt-3.5 dark:border-slate-800">
        <button
          type="button"
          onClick={finishTour}
          className="inline-flex min-h-[40px] items-center justify-center rounded-lg px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 dark:focus-visible:ring-[#08AFEB] whitespace-nowrap"
        >
          Omitir
        </button>

        <div className="flex items-center gap-2">
          {!isFirstStep && (
            <button
              type="button"
              onClick={handlePrev}
              className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:bg-slate-700/80 dark:focus-visible:ring-[#08AFEB] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Anterior</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#159DD7] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] dark:focus-visible:ring-[#08AFEB] whitespace-nowrap"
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
      {/* Capa de clic fuera del diálogo para cerrar/omitir */}
      <div
        aria-hidden="true"
        onClick={finishTour}
        className={`fixed inset-0 transition-colors duration-200 ${
          targetRect
            ? 'bg-transparent'
            : 'bg-slate-900/55 backdrop-blur-xs dark:bg-black/75'
        }`}
      />

      {/* Resaltado tipo spotlight sobre el bloque objetivo */}
      {targetRect && (
        <div
          aria-hidden="true"
          style={{
            top: `${targetRect.top - pad}px`,
            left: `${targetRect.left - pad}px`,
            width: `${targetRect.width + pad * 2}px`,
            height: `${targetRect.height + pad * 2}px`,
            boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.66)',
          }}
          className="pointer-events-none fixed z-[55] rounded-2xl border-2 border-[#159DD7] transition-all duration-200 dark:border-[#08AFEB]"
        />
      )}

      {/* Tarjeta flotante o modal centrado */}
      {targetRect ? (
        cardBody
      ) : (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 pointer-events-none">
          <div className="pointer-events-auto w-full max-w-md">{cardBody}</div>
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
