'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Compass, HelpCircle, MessageCircle, Send, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BUSINESS_INFO, CONFIRMED_FAQS } from '@/data/wellclean-config';
import { buildWhatsAppUrl } from '@/lib/quote-logic';
import type { FaqItem } from '@/types/wellclean';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  suggestWhatsapp?: boolean;
}

function findMatchingFaq(query: string): FaqItem | null {
  const normalized = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  let bestMatch: FaqItem | null = null;
  let bestScore = 0;

  for (const faq of CONFIRMED_FAQS) {
    let score = 0;
    for (const kw of faq.keywords) {
      const normKw = kw
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (normalized.includes(normKw)) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestMatch = faq;
    }
  }

  return bestScore > 0 ? bestMatch : null;
}

function ChatbotConversationPanel({
  messages,
  inputText,
  onInputChange,
  onSelectFaq,
  onSubmitQuery,
  whatsappSupportUrl,
}: {
  messages: ChatMessage[];
  inputText: string;
  onInputChange: (val: string) => void;
  onSelectFaq: (faq: FaqItem) => void;
  onSubmitQuery: (e: React.FormEvent) => void;
  whatsappSupportUrl: string;
}) {
  return (
    <div className="flex flex-col">
      {/* Botones rápidos de las 6 preguntas confirmadas */}
      <div className="border-b border-slate-200 pb-3 md:pb-4 dark:border-slate-800">
        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
          Preguntas frecuentes confirmadas (toca una para respuesta inmediata):
        </p>
        <div className="mt-2 md:mt-2.5 flex flex-wrap gap-1.5 md:gap-2">
          {CONFIRMED_FAQS.map((faq) => (
            <button
              key={faq.id}
              type="button"
              onClick={() => onSelectFaq(faq)}
              className="min-h-[34px] md:min-h-[40px] rounded-lg md:rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 md:px-3.5 md:py-2 text-left text-xs sm:text-sm font-medium text-slate-800 transition-colors hover:border-cyan-600 hover:bg-cyan-50 hover:text-cyan-800 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80 dark:hover:text-cyan-300 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-cyan-400"
            >
              {faq.shortButtonLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Historial de mensajes */}
      <div
        aria-live="polite"
        className="mt-3 md:mt-4 max-h-64 md:max-h-80 space-y-2.5 md:space-y-3 overflow-y-auto pr-1"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${
              msg.sender === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[92%] sm:max-w-[90%] rounded-2xl px-3.5 py-2.5 md:px-4 md:py-3 text-xs sm:text-sm leading-relaxed ${
                msg.sender === 'user'
                  ? 'bg-[#159DD7] text-white font-medium dark:bg-[#159DD7] dark:text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-[#091016] dark:text-slate-200'
              }`}
            >
              <p>{msg.text}</p>
              {msg.suggestWhatsapp && (
                <a
                  href={whatsappSupportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex min-h-[38px] md:min-h-[40px] items-center gap-2 rounded-lg bg-[#159DD7] px-3 py-1.5 md:px-3.5 md:py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Abrir WhatsApp ({BUSINESS_INFO.whatsappDisplay})</span>
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Buscador de duda + acceso directo a WhatsApp */}
      <form
        onSubmit={onSubmitQuery}
        className="mt-3 md:mt-4 flex flex-col gap-2 md:gap-2.5 border-t border-slate-200 pt-3 md:pt-4 dark:border-slate-800 sm:flex-row"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => onInputChange(e.target.value)}
          placeholder="Escribe tu duda (secado, alfombras, mascotas)..."
          aria-label="Escribe una pregunta frecuente"
          className="min-h-[42px] md:min-h-[46px] flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 md:py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/20 dark:border-slate-700/80 dark:bg-[#080d12] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400 dark:focus:ring-cyan-400/25"
        />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button
            type="submit"
            className="inline-flex min-h-[42px] md:min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#159DD7] px-2.5 sm:px-4 py-2 md:py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB] whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
            <span>Consultar</span>
          </button>

          <a
            href={whatsappSupportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[42px] md:min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2 sm:px-4 py-2 md:py-2.5 text-xs sm:text-sm font-medium text-slate-900 transition-colors hover:border-[#159DD7] hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-[#08AFEB]/55 dark:hover:bg-slate-700/80 whitespace-nowrap"
          >
            <MessageCircle
              className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-[#0D77A8] dark:text-[#08AFEB]"
              aria-hidden="true"
            />
            <span>Atención directa</span>
          </a>
        </div>
      </form>
    </div>
  );
}

interface FaqChatbotProps {
  onOpenTour?: () => void;
  isTourOpen?: boolean;
}

const emptySubscribe = () => () => {};

function supportsFineHover(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

type GuidePhase = 'idle' | 'shake' | 'pause' | 'expanded';

function FloatingQuickActions({
  onOpenTour,
  onOpenFaq,
}: {
  onOpenTour?: () => void;
  onOpenFaq: () => void;
}) {
  const [phase, setPhase] = useState<GuidePhase>('idle');
  const [isHovered, setIsHovered] = useState(false);
  const [isKeyboardFocused, setIsKeyboardFocused] = useState(false);
  const guideButtonRef = useRef<HTMLButtonElement | null>(null);
  const faqButtonRef = useRef<HTMLButtonElement | null>(null);
  const lastPointerAtRef = useRef<number>(0);

  useEffect(() => {
    const guideBtn = guideButtonRef.current;
    const faqBtn = faqButtonRef.current;

    const resetTransientStates = () => {
      setIsHovered(false);
      setIsKeyboardFocused(false);
      setPhase('idle');
    };

    window.addEventListener('blur', resetTransientStates);
    document.addEventListener('visibilitychange', resetTransientStates);

    return () => {
      window.removeEventListener('blur', resetTransientStates);
      document.removeEventListener('visibilitychange', resetTransientStates);
      guideBtn?.blur();
      faqBtn?.blur();
    };
  }, []);

  useEffect(() => {
    if (!onOpenTour || isHovered || isKeyboardFocused) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let timeoutId = 0;
    let cancelled = false;

    const scheduleNext = (nextPhase: GuidePhase, delayMs: number) => {
      timeoutId = window.setTimeout(() => {
        if (cancelled) return;
        setPhase(nextPhase);
        if (nextPhase === 'shake') {
          scheduleNext('pause', 400);
        } else if (nextPhase === 'pause') {
          scheduleNext('expanded', 400);
        } else if (nextPhase === 'expanded') {
          scheduleNext('idle', 2500);
        } else {
          scheduleNext('shake', 3000);
        }
      }, delayMs);
    };

    scheduleNext('shake', 900);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [onOpenTour, isHovered, isKeyboardFocused]);

  const isGuideExpanded = isHovered || isKeyboardFocused || phase === 'expanded';
  const isGuideShaking = !isHovered && !isKeyboardFocused && phase === 'shake';

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2.5">
      {onOpenTour && (
        <button
          ref={guideButtonRef}
          type="button"
          onPointerDown={() => {
            lastPointerAtRef.current = Date.now();
          }}
          onClick={(e) => {
            e.currentTarget.blur();
            setIsHovered(false);
            setIsKeyboardFocused(false);
            setPhase('idle');
            onOpenTour();
          }}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse' && supportsFineHover()) {
              setIsHovered(true);
            }
          }}
          onPointerLeave={() => {
            setIsHovered(false);
            setPhase('idle');
          }}
          onPointerCancel={() => {
            setIsHovered(false);
            setPhase('idle');
          }}
          onMouseLeave={() => {
            setIsHovered(false);
            setPhase('idle');
          }}
          onFocus={(e) => {
            const isRecentPointer = Date.now() - lastPointerAtRef.current < 400;
            if (!isRecentPointer && e.currentTarget.matches(':focus-visible')) {
              setIsKeyboardFocused(true);
            }
          }}
          onBlur={() => setIsKeyboardFocused(false)}
          aria-label="Abrir guía interactiva: ¿Cómo cotizar?"
          title="Guía · ¿Cómo cotizar?"
          className={`floating-pill-hover relative inline-flex h-11 sm:h-12 items-center gap-2 overflow-hidden rounded-full border px-3.5 sm:px-4 text-xs sm:text-sm font-semibold text-slate-900 backdrop-blur-md transition-all duration-500 ease-in-out motion-reduce:transition-none motion-reduce:animate-none dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB] whitespace-nowrap ${
            isGuideExpanded
              ? 'border-[#08AFEB]/80 bg-white shadow-lg shadow-sky-500/20 dark:border-[#08AFEB]/75 dark:bg-[#10202b] dark:shadow-[#08AFEB]/15'
              : 'border-[#159DD7]/45 bg-white/95 shadow-lg shadow-slate-900/10 dark:border-[#08AFEB]/35 dark:bg-[#131d26]/95 dark:shadow-black/50'
          } ${isGuideShaking ? 'guide-phase-shake' : ''}`}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 bg-gradient-to-r from-[#159DD7]/12 via-sky-400/15 to-[#08AFEB]/20 transition-opacity duration-500 ease-in-out motion-reduce:transition-none dark:from-[#159DD7]/25 dark:via-[#08AFEB]/20 dark:to-cyan-400/25 ${
              isGuideExpanded ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <Compass
            className={`relative z-10 h-4 w-4 shrink-0 transition-colors duration-500 ease-in-out motion-reduce:transition-none ${
              isGuideExpanded
                ? 'text-[#159DD7] dark:text-[#38bdf8]'
                : 'text-[#0D77A8] dark:text-[#08AFEB]'
            }`}
            aria-hidden="true"
          />
          <span className="relative z-10 inline-flex items-center">
            <span>Guía</span>
            <span
              className={`inline-block overflow-hidden whitespace-nowrap transition-all duration-500 ease-in-out motion-reduce:transition-none ${
                isGuideExpanded
                  ? 'max-w-[160px] pl-1.5 opacity-100'
                  : 'max-w-0 pl-0 opacity-0'
              }`}
            >
              <span className="text-[#0D77A8] dark:text-[#08AFEB]">
                · ¿Cómo cotizar?
              </span>
            </span>
          </span>
        </button>
      )}

      <button
        ref={faqButtonRef}
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          setIsHovered(false);
          setIsKeyboardFocused(false);
          onOpenFaq();
        }}
        aria-expanded={false}
        aria-label="Abrir asistente de preguntas frecuentes"
        className="floating-pill-hover inline-flex h-11 sm:h-12 items-center gap-2 rounded-full border border-[#159DD7]/40 bg-white/95 px-3.5 sm:px-4 text-xs sm:text-sm font-semibold text-slate-900 shadow-lg shadow-slate-900/10 backdrop-blur-md transition-colors dark:border-[#08AFEB]/35 dark:bg-[#131d26]/95 dark:text-slate-100 dark:shadow-black/50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB] whitespace-nowrap"
      >
        <HelpCircle
          className="h-4 w-4 text-[#0D77A8] dark:text-[#08AFEB]"
          aria-hidden="true"
        />
        <span>FAQ Rápido</span>
      </button>
    </div>
  );
}

export default function FaqChatbot({
  onOpenTour,
  isTourOpen = false,
}: FaqChatbotProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: 'Hola, soy el asistente de preguntas frecuentes de Well Clean RD. Selecciona cualquiera de las 6 consultas confirmadas o escribe tu duda para darte la respuesta exacta al instante.',
    },
  ]);

  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const whatsappSupportUrl = buildWhatsAppUrl(
    `Hola ${BUSINESS_INFO.brandName}, tengo una consulta directa sobre el servicio.`
  );

  const handleSelectFaq = (faq: FaqItem) => {
    const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) => [
      ...prev,
      { id: `u_${uid}`, sender: 'user', text: faq.question },
      { id: `b_${uid}`, sender: 'bot', text: faq.answer },
    ]);
  };

  const handleSubmitQuery = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;

    const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const matched = findMatchingFaq(trimmed);

    if (matched) {
      setMessages((prev) => [
        ...prev,
        { id: `u_${uid}`, sender: 'user', text: trimmed },
        {
          id: `b_${uid}`,
          sender: 'bot',
          text: `${matched.question} — ${matched.answer}`,
        },
      ]);
    } else {
      setMessages((prev) => [
        ...prev,
        { id: `u_${uid}`, sender: 'user', text: trimmed },
        {
          id: `b_${uid}`,
          sender: 'bot',
          text: `Para darte información exacta sin inventar condiciones ni tarifas, un asesor de ${BUSINESS_INFO.brandName} puede atender esa consulta directamente por WhatsApp.`,
          suggestWhatsapp: true,
        },
      ]);
    }
    setInputText('');
  };

  return (
    <>
      {/* Sección FAQ integrada en la página */}
      <section
        id="faq"
        className="border-b border-slate-200 bg-slate-50 py-10 sm:py-16 md:py-20 dark:border-slate-800/80 dark:bg-[#06090c]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-5 md:gap-8 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <p className="text-xs sm:text-sm font-medium text-[#0D77A8] dark:text-[#08AFEB]">
                Preguntas Frecuentes · Respuesta Instantánea
              </p>
              <h2 className="mt-1.5 md:mt-2 font-display text-xl sm:text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                Resuelve tus dudas antes de agendar.
              </h2>
              <p className="mt-2 md:mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400">
                Consulta al instante los 6 puntos confirmados sobre tiempos de secado,
                prevención de olores, lavado de alfombras, requisitos en el lugar y manejo
                de mascotas.
              </p>

              {/* Texto de apoyo limpio invitando a interactuar */}
              <div className="mt-4 md:mt-6 border-t border-slate-200 pt-3.5 md:pt-5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <p className="leading-relaxed">
                  Toca cualquiera de las preguntas rápidas para ver la respuesta al instante o escribe tu consulta.
                </p>
              </div>
            </div>

            <div
              data-tour="faq-chatbot"
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 md:p-7 dark:border-slate-800 dark:bg-[#0e151b] lg:col-span-7"
            >
              <ChatbotConversationPanel
                messages={messages}
                inputText={inputText}
                onInputChange={setInputText}
                onSelectFaq={handleSelectFaq}
                onSubmitQuery={handleSubmitQuery}
                whatsappSupportUrl={whatsappSupportUrl}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Botones flotantes apilados: Guía encima de FAQ Rápido (portal a document.body para visibilidad constante) */}
      {isClient &&
        !drawerOpen &&
        !isTourOpen &&
        createPortal(
          <FloatingQuickActions
            onOpenTour={onOpenTour}
            onOpenFaq={() => setDrawerOpen(true)}
          />,
          document.body
        )}

      {/* Panel / Bottom-sheet flotante */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-end bg-slate-900/40 p-0 sm:p-6 dark:bg-black/70 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              role="dialog"
              aria-modal="true"
              aria-label="Asistente de Preguntas Frecuentes Well Clean RD"
              className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-[#0e151b]"
            >
              <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
                <div>
                  <p className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    FAQ · {BUSINESS_INFO.brandName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Respuestas confirmadas al instante
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Cerrar asistente FAQ"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:bg-slate-700/80"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <ChatbotConversationPanel
                messages={messages}
                inputText={inputText}
                onInputChange={setInputText}
                onSelectFaq={handleSelectFaq}
                onSubmitQuery={handleSubmitQuery}
                whatsappSupportUrl={whatsappSupportUrl}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
