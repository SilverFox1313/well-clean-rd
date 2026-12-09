'use client';

import Image from 'next/image';
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Instagram,
  MessageCircle,
  Timer,
} from 'lucide-react';
import { motion } from 'motion/react';
import { BUSINESS_INFO, INSTAGRAM_URL } from '@/data/wellclean-config';
import { buildWhatsAppUrl } from '@/lib/quote-logic';
import heroLivingImg from '@/src/assets/images/hero_well_clean_living_1796065407632.jpg';

export default function HeroSection() {
  const directWhatsappUrl = buildWhatsAppUrl(
    `Hola ${BUSINESS_INFO.brandName}, me interesa solicitar información sobre sus servicios de limpieza profunda.`
  );

  return (
    <section
      id="inicio"
      className="relative border-b border-slate-200 bg-slate-50 pt-8 pb-12 sm:pt-12 sm:pb-16 lg:pt-16 lg:pb-20 dark:border-slate-800/80 dark:bg-[#06090c]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Bloque superior: Propuesta de valor + Fotografía principal */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-10">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col justify-between lg:col-span-6"
          >
            <div>
              <p className="mb-3 text-xs sm:text-sm font-medium text-[#0D77A8] dark:text-[#08AFEB]">
                Santo Domingo, RD · Limpiezas Profundas e Higienización
              </p>

              <h1
                className="font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance"
                style={{ fontSize: 'clamp(2.1rem, 4.2vw, 3.6rem)', lineHeight: 1.08 }}
              >
                Higienización profunda para tu hogar, tapicería y espacios comerciales.
              </h1>

              <p className="mt-5 max-w-xl text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-400">
                Lavado profesional con maquinaria de alta absorción para muebles,
                colchones, alfombras, cortinas, toldos, hogares, empresas, limpieza
                post-remodelación y Airbnb.
              </p>

              {/* Acciones principales en una sola fila en escritorio */}
              <div
                data-faq-avoid="true"
                className="mt-7 flex flex-wrap items-center gap-2.5 sm:gap-3"
              >
                <a
                  href="#cotizador"
                  className="inline-flex min-h-[46px] sm:min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#159DD7] px-4 sm:px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
                >
                  <span>Cotizar servicio</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>

                <a
                  href={directWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] sm:min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 sm:px-4.5 py-2.5 text-sm font-medium text-slate-900 transition-colors duration-150 hover:border-slate-400 hover:bg-slate-100 active:scale-[0.98] dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-[#08AFEB]/55 dark:hover:bg-slate-700/80 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
                >
                  <MessageCircle
                    className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-[#25D366]"
                    aria-hidden="true"
                  />
                  <span>WhatsApp</span>
                </a>

                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] sm:min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 sm:px-4.5 py-2.5 text-sm font-medium text-slate-900 transition-colors duration-150 hover:border-pink-500/40 hover:bg-pink-50/50 hover:text-pink-700 active:scale-[0.98] dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-pink-400/50 dark:hover:bg-slate-700/80 dark:hover:text-pink-300 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
                >
                  <Instagram
                    className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-[#E4405F]"
                    aria-hidden="true"
                  />
                  <span>Instagram</span>
                </a>
              </div>
            </div>

            <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">
              Tarifas oficiales: Sillas desde RD$300 · Muebles desde RD$650/puesto · Colchones desde RD$2,000.
            </p>
          </motion.div>

          {/* Imagen principal 16:9 */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="relative min-h-[260px] sm:min-h-[360px] lg:col-span-6 lg:min-h-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-[#0e151b]"
          >
            <Image
              src={heroLivingImg}
              alt="Sala residencial en Santo Domingo con sofá de lino limpio tras higienización profunda"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090B0E]/85 via-[#090B0E]/20 to-transparent" />
            <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#F4F4F6]">
              <span>Inyección y extracción profunda</span>
              <span aria-hidden="true" className="text-white/40">·</span>
              <span>Secado promedio: ~5 horas</span>
            </div>
          </motion.div>
        </div>

        {/* Franja inferior compacta de 3 columnas (vista móvil) */}
        <div className="mt-10 grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 md:hidden">
          <div className="flex flex-col items-center justify-center bg-white px-2 py-3.5 text-center sm:items-start sm:p-5 sm:text-left dark:bg-[#0e151b]">
            <CalendarDays
              className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-[#0D77A8] dark:text-[#08AFEB]"
              aria-hidden="true"
            />
            <p className="mt-2 text-xs sm:text-sm font-semibold leading-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              Lun - Vie
            </p>
            <p className="mt-0.5 font-mono text-[11px] sm:text-sm font-medium tabular-nums leading-tight text-slate-600 dark:text-slate-400 whitespace-nowrap">
              9am - 6pm
            </p>
          </div>

          <div className="flex flex-col items-center justify-center bg-white px-2 py-3.5 text-center sm:items-start sm:p-5 sm:text-left dark:bg-[#0e151b]">
            <Clock
              className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-[#0D77A8] dark:text-[#08AFEB]"
              aria-hidden="true"
            />
            <p className="mt-2 text-xs sm:text-sm font-semibold leading-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              Sábados
            </p>
            <p className="mt-0.5 font-mono text-[11px] sm:text-sm font-medium tabular-nums leading-tight text-slate-600 dark:text-slate-400 whitespace-nowrap">
              9am - 1pm
            </p>
          </div>

          <div className="flex flex-col items-center justify-center bg-white px-2 py-3.5 text-center sm:items-start sm:p-5 sm:text-left dark:bg-[#0e151b]">
            <Timer
              className="h-4 w-4 sm:h-5 sm:w-5 shrink-0 text-[#0D77A8] dark:text-[#08AFEB]"
              aria-hidden="true"
            />
            <p className="mt-2 text-xs sm:text-sm font-semibold leading-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              Mínimo
            </p>
            <p className="mt-0.5 font-mono text-[11px] sm:text-sm font-medium tabular-nums leading-tight text-slate-600 dark:text-slate-400 whitespace-nowrap">
              45 min
            </p>
          </div>
        </div>

        {/* Franja inferior detallada de 4 columnas (vista escritorio) */}
        <div className="mt-10 hidden gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 md:grid md:grid-cols-4">
          <div className="bg-white p-5 dark:bg-[#0e151b]">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Horario Lunes a Viernes
            </p>
            <p className="mt-1.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              9:00 AM - 6:00 PM
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Sábados 9:00 AM - 1:00 PM
            </p>
          </div>

          <div className="bg-white p-5 dark:bg-[#0e151b]">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Días no laborables
            </p>
            <p className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Domingos y feriados
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Bloqueados en agenda
            </p>
          </div>

          <div className="bg-white p-5 dark:bg-[#0e151b]">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Anticipación mínima
            </p>
            <p className="mt-1.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              12 horas previas
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Sujeto a disponibilidad
            </p>
          </div>

          <div className="bg-white p-5 dark:bg-[#0e151b]">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Duración mínima
            </p>
            <p className="mt-1.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              45 minutos
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Varía según el servicio
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
