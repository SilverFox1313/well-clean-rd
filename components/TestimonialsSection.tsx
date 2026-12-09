'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MessageSquarePlus,
  Star,
  X,
} from 'lucide-react';
import { SERVICES_CATALOG } from '@/data/wellclean-config';
import {
  TESTIMONIALS_UPDATED_EVENT,
  getPublicApprovedTestimonials,
  submitPublicTestimonial,
} from '@/lib/testimonials-service';
import type { TestimonialRecord } from '@/types/wellclean';

const SERVICE_OPTIONS = [
  ...SERVICES_CATALOG.map((s) => s.name),
  'Otro servicio de limpieza',
];

function formatTestimonialDate(isoString: string): string {
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return '';
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Santo_Domingo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).formatToParts(dt);
    const day = parts.find((p) => p.type === 'day')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const year = parts.find((p) => p.type === 'year')?.value;
    if (!day || !month || !year) return '';
    return `${day}/${month}/${year}`;
  } catch {
    return '';
  }
}

function getStarFillWidthClass(average: number, starPosition: number): string {
  const fraction = Math.max(0, Math.min(1, average - (starPosition - 1)));
  if (fraction >= 0.85) return 'w-full';
  if (fraction >= 0.6) return 'w-3/4';
  if (fraction >= 0.35) return 'w-1/2';
  if (fraction >= 0.15) return 'w-1/4';
  return 'w-0';
}

const AVATAR_BG_PALETTE = [
  'bg-[#0E7DB0]',
  'bg-indigo-600',
  'bg-purple-600',
  'bg-fuchsia-700',
  'bg-emerald-700',
  'bg-amber-700',
  'bg-rose-600',
  'bg-teal-700',
] as const;

function getClientInitial(name: string): string {
  const firstToken = name.trim().split(/\s+/)[0] ?? '';
  const alnumMatch = firstToken.match(/[\p{L}\p{N}]/u);
  if (alnumMatch?.[0]) {
    return alnumMatch[0].toLocaleUpperCase('es-DO');
  }
  const fallbackChar = Array.from(name.trim())[0];
  return fallbackChar ? fallbackChar.toLocaleUpperCase('es-DO') : 'W';
}

function getAvatarColorClass(seed: string): string {
  const input = seed.trim().toLowerCase() || 'wellclean';
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const index = (hash >>> 0) % AVATAR_BG_PALETTE.length;
  return AVATAR_BG_PALETTE[index];
}

function TestimonialCard({ item }: { item: TestimonialRecord }) {
  const [expanded, setExpanded] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const commentRef = useRef<HTMLParagraphElement | null>(null);
  const dateText = formatTestimonialDate(item.createdAt);
  const clientInitial = getClientInitial(item.clientName);
  const avatarColorClass = getAvatarColorClass(
    `${item.id}:${item.clientName.trim().toLowerCase()}`
  );

  useEffect(() => {
    const el = commentRef.current;
    if (!el || expanded) return;

    const measure = () => {
      const nextOverflowing = el.scrollHeight > el.clientHeight + 2;
      setIsOverflowing((prev) =>
        prev === nextOverflowing ? prev : nextOverflowing
      );
    };

    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded, item.comment]);

  const showToggle = expanded || isOverflowing;

  return (
    <article className="flex w-full shrink-0 snap-start flex-col rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-[#159DD7]/55 dark:border-slate-800 dark:bg-[#0e151b] dark:hover:border-[#08AFEB]/50 sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)]">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`mt-0.5 flex h-10 w-10 shrink-0 select-none items-center justify-center rounded-full font-display text-sm font-bold text-white ring-1 ring-black/5 dark:ring-white/10 ${avatarColorClass}`}
        >
          {clientInitial}
        </span>
        <div className="flex min-w-0 flex-1 flex-col text-left">
          <p className="truncate font-display text-sm font-bold leading-snug text-slate-900 dark:text-slate-100">
            {item.clientName}
          </p>
          <p className="mt-0.5 truncate text-xs font-medium leading-snug text-[#0D77A8] dark:text-[#08AFEB]">
            {item.service}
          </p>
          {dateText && (
            <p className="mt-0.5 text-xs leading-snug tabular-nums text-slate-500 dark:text-slate-400">
              {dateText}
            </p>
          )}
        </div>
      </div>

      <p
        ref={commentRef}
        className={`mt-3.5 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700 dark:text-slate-300 ${
          expanded ? '' : 'line-clamp-4'
        }`}
      >
        {item.comment}
      </p>

      {showToggle && (
        <div>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="mt-1 inline-flex min-h-[28px] items-center rounded-md py-0.5 text-xs font-semibold text-[#0D77A8] transition-colors hover:text-[#1085BC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:text-[#08AFEB] dark:hover:text-sky-300 dark:focus-visible:ring-[#08AFEB]"
          >
            {expanded ? 'Ver menos' : 'Ver más'}
          </button>
        </div>
      )}

      <div
        className="mt-3.5 flex items-center gap-1"
        aria-label={`Calificación: ${item.rating} de 5 estrellas`}
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`h-4 w-4 ${
              star <= item.rating
                ? 'fill-amber-400 text-amber-400'
                : 'text-slate-300 dark:text-slate-700'
            }`}
            aria-hidden="true"
          />
        ))}
      </div>
    </article>
  );
}

export default function TestimonialsSection() {
  const [testimonials, setTestimonials] = useState<TestimonialRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tableUninitialized, setTableUninitialized] = useState(false);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [clientName, setClientName] = useState('');
  const [service, setService] = useState(SERVICE_OPTIONS[0]);
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [comment, setComment] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(
    null
  );

  const loadTestimonials = useCallback(async () => {
    try {
      const res = await getPublicApprovedTestimonials();
      setTestimonials(res.testimonials);
      setTableUninitialized(Boolean(res.tableUninitialized));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los testimonios.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await getPublicApprovedTestimonials();
        if (!active) return;
        setTestimonials(res.testimonials);
        setTableUninitialized(Boolean(res.tableUninitialized));
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los testimonios.'
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    const handleSync = () => {
      void loadTestimonials();
    };

    window.addEventListener(TESTIMONIALS_UPDATED_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      active = false;
      window.removeEventListener(TESTIMONIALS_UPDATED_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [loadTestimonials]);

  useEffect(() => {
    if (!isModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  const openModal = () => {
    setFormError(null);
    setConfirmationMessage(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = clientName.trim();
    const trimmedService = service.trim();
    const trimmedComment = comment.trim();

    if (Array.from(trimmedName).length < 2 || !/[\p{L}\p{N}]/u.test(trimmedName)) {
      setFormError('Por favor ingresa tu nombre (mínimo 2 caracteres).');
      return;
    }

    if (!trimmedService) {
      setFormError('Selecciona el servicio que contrataste.');
      return;
    }

    if (rating < 1 || rating > 5) {
      setFormError('Selecciona una calificación de 1 a 5 estrellas.');
      return;
    }

    if (
      Array.from(trimmedComment).length < 10 ||
      !/[\p{L}\p{N}]/u.test(trimmedComment)
    ) {
      setFormError(
        'Cuéntanos brevemente tu experiencia (mínimo 10 caracteres).'
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitPublicTestimonial({
        clientName: trimmedName,
        service: trimmedService,
        rating,
        comment: trimmedComment,
      });
      setConfirmationMessage(result.message);
      setClientName('');
      setService(SERVICE_OPTIONS[0]);
      setRating(5);
      setComment('');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al enviar tu testimonio.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const averageNumeric =
    testimonials.length > 0
      ? testimonials.reduce((acc, item) => acc + item.rating, 0) /
        testimonials.length
      : null;

  const averageRating =
    averageNumeric !== null ? averageNumeric.toFixed(1) : null;

  const updateScrollButtons = useCallback(() => {
    const el = carouselRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const nextLeft = el.scrollLeft > 4;
    const nextRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setCanScrollLeft((prev) => (prev === nextLeft ? prev : nextLeft));
    setCanScrollRight((prev) => (prev === nextRight ? prev : nextRight));
  }, []);

  useEffect(() => {
    const el = carouselRef.current;
    if (!el) return;

    const observer = new ResizeObserver(() => {
      updateScrollButtons();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [testimonials.length, loading, loadError, updateScrollButtons]);

  const scrollCarousel = (direction: -1 | 1) => {
    const el = carouselRef.current;
    if (!el) return;
    const firstCard = el.firstElementChild as HTMLElement | null;
    const step = firstCard ? firstCard.offsetWidth + 16 : 360;
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    el.scrollBy({
      left: direction * step,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  const displayedStars = hoverRating ?? rating;

  return (
    <section
      id="testimonios"
      className="border-b border-slate-200 bg-slate-50 py-12 sm:py-16 md:py-20 dark:border-slate-800/80 dark:bg-[#06090c]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs sm:text-sm font-medium text-[#0D77A8] dark:text-[#08AFEB]">
              Testimonios de Clientes
            </p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              Lo que opinan quienes ya confiaron en Well Clean RD.
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Reseñas reales de nuestros clientes en Santo Domingo. Cada comentario
              pasa por verificación antes de publicarse.
            </p>
          </div>

          {!tableUninitialized && (
            <div data-faq-avoid="true" className="shrink-0">
              <button
                type="button"
                onClick={openModal}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#159DD7] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB] whitespace-nowrap"
              >
                <MessageSquarePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Dejar un testimonio</span>
              </button>
            </div>
          )}
        </div>

        {/* Estado de carga */}
        {loading ? (
          <div className="mt-6 flex gap-4 overflow-hidden pb-2">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                aria-hidden="true"
                className="h-44 w-full shrink-0 animate-pulse rounded-2xl border border-slate-200 bg-white p-5 sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)] dark:border-slate-800 dark:bg-[#0e151b]"
              />
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="mt-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-300 bg-rose-50 p-6 sm:flex-row sm:items-center dark:border-rose-500/35 dark:bg-rose-950/30"
          >
            <p className="text-sm text-rose-800 dark:text-rose-200">
              {loadError}
            </p>
            <button
              type="button"
              onClick={() => void loadTestimonials()}
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-900 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-[#131d26] dark:text-rose-100"
            >
              Reintentar
            </button>
          </div>
        ) : testimonials.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-[#0e151b]">
            <p className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
              Aún no hay reseñas publicadas
            </p>
            {tableUninitialized ? (
              <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600 dark:text-slate-400">
                La sección de testimonios se está preparando. Vuelve pronto para
                conocer y compartir experiencias con Well Clean RD.
              </p>
            ) : (
              <>
                <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600 dark:text-slate-400">
                  ¡Sé el primero en compartir tu experiencia con Well Clean RD! Tu
                  comentario aparecerá aquí tras ser aprobado por nuestro equipo.
                </p>
                <button
                  type="button"
                  onClick={openModal}
                  className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#159DD7] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
                >
                  <MessageSquarePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Escribir el primer testimonio</span>
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {averageNumeric !== null && averageRating && (
                <div
                  className="inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2 dark:border-slate-800 dark:bg-[#0e151b]"
                  aria-label={`Calificación promedio de ${averageRating} sobre 5 basada en ${testimonials.length} ${
                    testimonials.length === 1
                      ? 'reseña verificada'
                      : 'reseñas verificadas'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-xl font-bold tabular-nums tracking-tight text-slate-900 dark:text-slate-100">
                      {averageRating}
                    </span>
                    <Star
                      className="h-4 w-4 shrink-0 fill-amber-400 text-amber-400"
                      aria-hidden="true"
                    />
                  </div>

                  <span
                    className="h-5 w-px bg-slate-200 dark:bg-slate-800"
                    aria-hidden="true"
                  />

                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <div className="flex items-center gap-0.5" aria-hidden="true">
                        {[1, 2, 3, 4, 5].map((starPos) => {
                          const widthClass = getStarFillWidthClass(
                            averageNumeric,
                            starPos
                          );
                          return (
                            <span
                              key={starPos}
                              className="relative inline-block h-3 w-3 shrink-0"
                            >
                              <Star className="h-3 w-3 text-slate-300 dark:text-slate-700" />
                              {widthClass !== 'w-0' && (
                                <span
                                  className={`absolute inset-y-0 left-0 overflow-hidden ${widthClass}`}
                                >
                                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                </span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Calificación promedio
                      </span>
                    </div>
                    <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      Basado en {testimonials.length}{' '}
                      {testimonials.length === 1
                        ? 'reseña verificada'
                        : 'reseñas verificadas'}
                    </p>
                  </div>
                </div>
              )}

              {testimonials.length > 1 && (
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => scrollCarousel(-1)}
                    disabled={!canScrollLeft}
                    aria-label="Testimonios anteriores"
                    className="inline-flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition-colors hover:border-[#159DD7] hover:text-[#0D77A8] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-[#08AFEB] dark:hover:text-[#08AFEB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
                  >
                    <ChevronLeft className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollCarousel(1)}
                    disabled={!canScrollRight}
                    aria-label="Siguientes testimonios"
                    className="inline-flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition-colors hover:border-[#159DD7] hover:text-[#0D77A8] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-[#08AFEB] dark:hover:text-[#08AFEB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
                  >
                    <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            <div
              ref={carouselRef}
              onScroll={updateScrollButtons}
              role="region"
              aria-label="Carrusel de reseñas de clientes"
              className="scrollbar-none mt-4 flex items-start gap-4 overflow-x-auto snap-x snap-mandatory pb-2 motion-safe:scroll-smooth"
            >
              {testimonials.map((item) => (
                <TestimonialCard key={item.id} item={item} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Modal para enviar testimonio */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4 dark:bg-black/75"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="testimonial-modal-title"
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6 dark:border-slate-800 dark:bg-[#0e151b]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h3
                  id="testimonial-modal-title"
                  className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
                >
                  Comparte tu experiencia
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Tu opinión ayuda a otros clientes. Quedará sujeta a aprobación del administrador.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Cerrar formulario de testimonio"
                className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:bg-slate-700/80"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {confirmationMessage ? (
              <div className="mt-5 space-y-4">
                <div
                  role="status"
                  className="flex items-start gap-3 rounded-xl border border-[#159DD7]/35 bg-sky-50 p-4 text-sm leading-relaxed text-slate-900 dark:border-[#08AFEB]/35 dark:bg-sky-950/35 dark:text-sky-100"
                >
                  <CheckCircle2
                    className="mt-0.5 h-5 w-5 shrink-0 text-[#159DD7] dark:text-[#08AFEB]"
                    aria-hidden="true"
                  />
                  <p>{confirmationMessage}</p>
                </div>

                <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setConfirmationMessage(null)}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:bg-slate-700/80"
                  >
                    Enviar otro testimonio
                  </button>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="min-h-[44px] rounded-xl bg-[#159DD7] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1]"
                  >
                    Listo
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {formError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/35 dark:bg-rose-950/40 dark:text-rose-200"
                  >
                    {formError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="testimonial-client-name"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Tu nombre *
                  </label>
                  <input
                    id="testimonial-client-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    placeholder="Ej: Laura Martínez"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#159DD7] focus:outline-none focus:ring-2 focus:ring-[#159DD7]/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#08AFEB] dark:focus:ring-[#08AFEB]/25"
                  />
                </div>

                <div>
                  <label
                    htmlFor="testimonial-service"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Servicio contratado *
                  </label>
                  <select
                    id="testimonial-service"
                    value={service}
                    onChange={(e) => setService(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#159DD7] focus:outline-none focus:ring-2 focus:ring-[#159DD7]/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:focus:border-[#08AFEB] dark:focus:ring-[#08AFEB]/25"
                  >
                    {SERVICE_OPTIONS.map((svcName) => (
                      <option key={svcName} value={svcName}>
                        {svcName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Calificación *
                  </span>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div
                      className="inline-flex items-center gap-1"
                      onMouseLeave={() => setHoverRating(null)}
                    >
                      {[1, 2, 3, 4, 5].map((starValue) => {
                        const isFilled = starValue <= displayedStars;
                        return (
                          <button
                            key={starValue}
                            type="button"
                            onMouseEnter={() => setHoverRating(starValue)}
                            onClick={() => setRating(starValue)}
                            aria-label={`${starValue} ${
                              starValue === 1 ? 'estrella' : 'estrellas'
                            }`}
                            aria-pressed={rating === starValue}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
                          >
                            <Star
                              className={`h-6 w-6 transition-colors ${
                                isFilled
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300 dark:text-slate-600'
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                    </div>
                    <span className="font-mono text-xs font-medium tabular-nums text-slate-600 dark:text-slate-400">
                      {rating} de 5
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="testimonial-comment"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Experiencia / comentario *
                    </label>
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {comment.length}/600
                    </span>
                  </div>
                  <textarea
                    id="testimonial-comment"
                    required
                    minLength={10}
                    maxLength={600}
                    rows={4}
                    placeholder="¿Qué tal quedó el servicio, la puntualidad y la atención?"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#159DD7] focus:outline-none focus:ring-2 focus:ring-[#159DD7]/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#08AFEB] dark:focus:ring-[#08AFEB]/25"
                  />
                </div>

                <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end dark:border-slate-800">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:bg-slate-700/80"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] rounded-xl bg-[#159DD7] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB] disabled:opacity-60"
                  >
                    {submitting ? 'Enviando...' : 'Enviar testimonio'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
