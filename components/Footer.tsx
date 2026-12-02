import Image from 'next/image';
import Link from 'next/link';
import { Instagram } from 'lucide-react';
import { BUSINESS_INFO } from '@/data/wellclean-config';
import { buildWhatsAppUrl } from '@/lib/quote-logic';

export default function Footer() {
  const whatsappUrl = buildWhatsAppUrl(
    `Hola ${BUSINESS_INFO.brandName}, me gustaría solicitar información.`
  );

  return (
    <footer className="bg-slate-100 py-12 pb-20 sm:pb-12 dark:bg-[#06090c]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 border-b border-slate-200 pb-10 dark:border-slate-800 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-cyan-500/40 bg-white shadow-xs dark:border-cyan-400/50 dark:bg-[#0a1016]">
                <Image
                  src="/logo-wellclean.jpg"
                  alt="Logo Well Clean RD"
                  fill
                  sizes="36px"
                  className="object-cover"
                  referrerPolicy="no-referrer"
                />
              </span>
              <p className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {BUSINESS_INFO.brandName}
              </p>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Limpiezas profundas e higienización en {BUSINESS_INFO.city}.
            </p>

            <div className="mt-4">
              <a
                href={BUSINESS_INFO.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors duration-150 hover:border-pink-500/40 hover:bg-pink-50/50 hover:text-pink-600 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-pink-400/50 dark:hover:bg-slate-700/80 dark:hover:text-pink-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-600 dark:focus-visible:ring-cyan-400"
              >
                <Instagram className="h-4 w-4 shrink-0 text-pink-600 dark:text-pink-400" aria-hidden="true" />
                <span>Instagram</span>
              </a>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-200">
              Horario de atención
            </p>
            <ul className="mt-2.5 space-y-1.5 text-sm text-slate-600 dark:text-slate-400">
              <li>{BUSINESS_INFO.schedule.weekdaysLabel}</li>
              <li>{BUSINESS_INFO.schedule.saturdayLabel}</li>
              <li>{BUSINESS_INFO.schedule.closedLabel}</li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-200">
              Contacto directo y requisitos
            </p>
            <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400">
              WhatsApp oficial:{' '}
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono font-semibold text-cyan-700 hover:underline dark:text-cyan-300"
              >
                {BUSINESS_INFO.whatsappDisplay}
              </a>
            </p>
            <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Se requiere corriente eléctrica y agua en el lugar. Se recomienda realizar
              el proceso sin mascotas, niños ni adultos mayores en el área.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 text-xs text-slate-500 dark:text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getUTCFullYear()} {BUSINESS_INFO.brandName}. Todos los derechos
            reservados.
          </p>
          <div>
            <Link
              href="/admin"
              className="text-slate-600 underline-offset-4 transition-colors hover:text-cyan-700 hover:underline dark:text-slate-400 dark:hover:text-cyan-300"
            >
              Administración de agenda
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
