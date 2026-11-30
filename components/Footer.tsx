import Link from 'next/link';
import { Instagram } from 'lucide-react';
import { BUSINESS_INFO } from '@/data/wellclean-config';
import { buildWhatsAppUrl } from '@/lib/quote-logic';

export default function Footer() {
  const whatsappUrl = buildWhatsAppUrl(
    `Hola ${BUSINESS_INFO.brandName}, me gustaría solicitar información.`
  );

  return (
    <footer className="bg-slate-100 py-12 pb-20 sm:pb-12 dark:bg-[#090B0E]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 border-b border-slate-200 pb-10 dark:border-white/10 md:grid-cols-3">
          <div>
            <p className="font-display text-lg font-bold text-slate-900 dark:text-[#F4F4F6]">
              {BUSINESS_INFO.brandName}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
              Limpiezas profundas e higienización en {BUSINESS_INFO.city}.
            </p>
            <p className="mt-3 text-xs text-slate-500 dark:text-[#64748B]">
              {BUSINESS_INFO.logoPlaceholderText}
            </p>

            <div className="mt-4">
              <a
                href={BUSINESS_INFO.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors duration-150 hover:border-pink-500/40 hover:bg-pink-50/50 hover:text-pink-600 dark:border-white/10 dark:bg-[#11151B] dark:text-[#E2E6EC] dark:hover:border-pink-500/50 dark:hover:text-pink-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-teal-400"
              >
                <Instagram className="h-4 w-4 shrink-0 text-pink-600 dark:text-pink-400" aria-hidden="true" />
                <span>Ver trabajos reales en Instagram ({BUSINESS_INFO.instagramHandle})</span>
              </a>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-[#E2E6EC]">
              Horario de atención
            </p>
            <ul className="mt-2.5 space-y-1.5 text-sm text-slate-600 dark:text-[#94A3B8]">
              <li>{BUSINESS_INFO.schedule.weekdaysLabel}</li>
              <li>{BUSINESS_INFO.schedule.saturdayLabel}</li>
              <li>{BUSINESS_INFO.schedule.closedLabel}</li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-[#E2E6EC]">
              Contacto directo y requisitos
            </p>
            <p className="mt-2.5 text-sm text-slate-600 dark:text-[#94A3B8]">
              WhatsApp oficial:{' '}
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono font-semibold text-cyan-700 hover:underline dark:text-teal-300"
              >
                {BUSINESS_INFO.whatsappDisplay}
              </a>
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-[#8A94A6]">
              Se requiere corriente eléctrica y agua en el lugar. Se recomienda realizar
              el proceso sin mascotas, niños ni adultos mayores en el área.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 text-xs text-slate-500 dark:text-[#64748B] sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getUTCFullYear()} {BUSINESS_INFO.brandName}. Todos los derechos
            reservados.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Estructura modular lista para Supabase y despliegue en Vercel.
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-white/20">
              ·
            </span>
            <Link
              href="/admin"
              className="text-slate-600 underline-offset-4 transition-colors hover:text-cyan-700 hover:underline dark:text-[#8A94A6] dark:hover:text-teal-300"
            >
              Administración de agenda
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
