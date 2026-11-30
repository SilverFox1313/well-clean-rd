'use client';

import Image from 'next/image';
import { ArrowRight, MessageCircle, ImageIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { BUSINESS_INFO } from '@/data/wellclean-config';
import { buildWhatsAppUrl } from '@/lib/quote-logic';
import heroLivingImg from '@/src/assets/images/hero_well_clean_living_1796065407632.jpg';

export default function HeroSection() {
  const directWhatsappUrl = buildWhatsAppUrl(
    `Hola ${BUSINESS_INFO.brandName}, me interesa solicitar información sobre sus servicios de limpieza profunda.`
  );

  return (
    <section
      id="inicio"
      className="relative border-b border-white/10 bg-[#090B0E] pt-8 pb-12 sm:pt-12 sm:pb-16 lg:pt-16 lg:pb-20"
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
              {/* Espacio reservado identificado para logo definitivo */}
              <div className="mb-6 inline-flex items-center gap-3 rounded-xl border border-dashed border-white/20 bg-[#11151B] px-3.5 py-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#171C24] text-[#94A3B8]">
                  <ImageIcon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="text-left">
                  <p className="text-xs font-medium text-[#E2E6EC]">
                    {BUSINESS_INFO.logoPlaceholderText}
                  </p>
                  <p className="text-[11px] text-[#8A94A6]">
                    Formato recomendado: SVG o PNG transparente
                  </p>
                </div>
              </div>

              <p className="mb-3 text-xs sm:text-sm font-medium text-teal-400">
                Santo Domingo, RD · Limpiezas Profundas e Higienización
              </p>

              <h1
                className="font-display font-bold tracking-tight text-[#F4F4F6] text-balance"
                style={{ fontSize: 'clamp(2.1rem, 4.2vw, 3.6rem)', lineHeight: 1.08 }}
              >
                Higienización profunda para tu hogar, tapicería y espacios comerciales.
              </h1>

              <p className="mt-5 max-w-xl text-base sm:text-lg leading-relaxed text-[#B2BAC6]">
                Lavado profesional con maquinaria de alta absorción para muebles,
                colchones, alfombras, cortinas, toldos, hogares, empresas, limpieza
                post-remodelación y Airbnb.
              </p>

              {/* Acciones principales optimizadas para pulgar */}
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <a
                  href="#cotizador"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-teal-500 px-6 py-3 text-sm sm:text-base font-semibold text-[#061312] transition-colors duration-150 hover:bg-teal-400 active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
                >
                  <span>Cotizar y agendar servicio</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>

                <a
                  href={directWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#11151B] px-5 py-3 text-sm sm:text-base font-medium text-[#F4F4F6] transition-colors duration-150 hover:border-white/30 hover:bg-[#171C24] active:scale-[0.98] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
                >
                  <MessageCircle className="h-4 w-4 shrink-0 text-teal-400" aria-hidden="true" />
                  <span>WhatsApp {BUSINESS_INFO.whatsappDisplay}</span>
                </a>
              </div>
            </div>

            <p className="mt-6 text-xs text-[#8A94A6]">
              Tarifa confirmada de referencia: Lavado de muebles 2+3 = RD$3,000 · Otras categorías con cotización por confirmar.
            </p>
          </motion.div>

          {/* Imagen principal 16:9 */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="relative min-h-[260px] sm:min-h-[360px] lg:col-span-6 lg:min-h-full overflow-hidden rounded-2xl border border-white/10 bg-[#11151B]"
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
            <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#E2E6EC]">
              <span>Inyección y extracción profunda</span>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span>Secado promedio: ~5 horas</span>
            </div>
          </motion.div>
        </div>

        {/* Franja inferior de 4 datos operativos reales confirmados */}
        <div className="mt-10 grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-[#11151B] p-5">
            <p className="text-xs font-medium text-[#8A94A6]">Horario Lunes a Viernes</p>
            <p className="mt-1.5 font-mono text-base font-semibold tabular-nums text-[#F4F4F6]">
              9:00 AM – 6:00 PM
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">Sábados 9:00 AM – 1:00 PM</p>
          </div>

          <div className="bg-[#11151B] p-5">
            <p className="text-xs font-medium text-[#8A94A6]">Días no laborables</p>
            <p className="mt-1.5 font-display text-base font-semibold text-[#F4F4F6]">
              Domingos y feriados
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">Bloqueados en agenda</p>
          </div>

          <div className="bg-[#11151B] p-5">
            <p className="text-xs font-medium text-[#8A94A6]">Anticipación mínima</p>
            <p className="mt-1.5 font-mono text-base font-semibold tabular-nums text-[#F4F4F6]">
              12 horas previas
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">Sujeto a disponibilidad</p>
          </div>

          <div className="bg-[#11151B] p-5">
            <p className="text-xs font-medium text-[#8A94A6]">Duración mínima</p>
            <p className="mt-1.5 font-mono text-base font-semibold tabular-nums text-[#F4F4F6]">
              45 minutos
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">Varía según el servicio</p>
          </div>
        </div>
      </div>
    </section>
  );
}
