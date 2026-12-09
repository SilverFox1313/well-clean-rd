'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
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
    return new Intl.DateTimeFormat('es-DO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(dt);
  } catch {
    return '';
  }
}

export default function TestimonialsSection() {
  const [testimonials, setTestimonials] = useState<TestimonialRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tableUninitialized, setTableUninitialized] = useState(false);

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

  const averageRating =
    testimonials.length > 0
      ? (
          testimonials.reduce((acc, item) => acc + item.rating, 0) /
          testimonials.length
        ).toFixed(1)
      : null;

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
            {averageRating && (
              <p className="mt-2.5 flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
                <Star
                  className="h-4 w-4 shrink-0 fill-amber-400 text-amber-400"
                  aria-hidden="true"
                />
                <span className="font-mono tabular-nums font-semibold">
                  {averageRating} / 5.0
                </span>
                <span aria-hidden="true" className="text-slate-400">
                  ·
                </span>
                <span className="tabular-nums">
                  {testimonials.length}{' '}
                  {testimonials.length === 1
                    ? 'testimonio aprobado'
                    : 'testimonios aprobados'}
                </span>
              </p>
            )}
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
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                aria-hidden="true"
                className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0e151b]"
              />
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-300 bg-rose-50 p-6 sm:flex-row sm:items-center dark:border-rose-500/35 dark:bg-rose-950/30"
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
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-[#0e151b]">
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
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {testimonials.map((item) => {
              const dateText = formatTestimonialDate(item.createdAt);
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#0e151b]"
                >
                  <div>
                    <div
                      className="flex items-center justify-between gap-2"
                      aria-label={`Calificación: ${item.rating} de 5 estrellas`}
                    >
                      <div className="flex items-center gap-1">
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
                      <span className="font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                        {item.rating}.0
                      </span>
                    </div>

                    <p className="mt-4 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      &ldquo;{item.comment}&rdquo;
                    </p>
                  </div>

                  <div className="mt-5 border-t border-slate-200/80 pt-3.5 dark:border-slate-800">
                    <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                      {item.clientName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>{item.service}</span>
                      {dateText && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{dateText}</span>
                        </>
                      )}
                    </p>
                  </div>
                </article>
              );
            })}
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
