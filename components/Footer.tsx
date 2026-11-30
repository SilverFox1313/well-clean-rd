import Link from 'next/link';
import { BUSINESS_INFO } from '@/data/wellclean-config';
import { buildWhatsAppUrl } from '@/lib/quote-logic';

export default function Footer() {
  const whatsappUrl = buildWhatsAppUrl(
    `Hola ${BUSINESS_INFO.brandName}, me gustaría solicitar información.`
  );

  return (
    <footer className="bg-[#090B0E] py-12 pb-20 sm:pb-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 border-b border-white/10 pb-10 md:grid-cols-3">
          <div>
            <p className="font-display text-lg font-bold text-[#F4F4F6]">
              {BUSINESS_INFO.brandName}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
              Limpiezas profundas e higienización en {BUSINESS_INFO.city}.
            </p>
            <p className="mt-3 text-xs text-[#64748B]">
              {BUSINESS_INFO.logoPlaceholderText}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#E2E6EC]">
              Horario de atención
            </p>
            <ul className="mt-2.5 space-y-1.5 text-sm text-[#94A3B8]">
              <li>{BUSINESS_INFO.schedule.weekdaysLabel}</li>
              <li>{BUSINESS_INFO.schedule.saturdayLabel}</li>
              <li>{BUSINESS_INFO.schedule.closedLabel}</li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#E2E6EC]">
              Contacto directo y requisitos
            </p>
            <p className="mt-2.5 text-sm text-[#94A3B8]">
              WhatsApp oficial:{' '}
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono font-medium text-teal-300 hover:underline"
              >
                {BUSINESS_INFO.whatsappDisplay}
              </a>
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#8A94A6]">
              Se requiere corriente eléctrica y agua en el lugar. Se recomienda realizar
              el proceso sin mascotas, niños ni adultos mayores en el área.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 text-xs text-[#64748B] sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {BUSINESS_INFO.brandName}. Todos los derechos
            reservados.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <span>
              Estructura modular lista para Supabase y despliegue en Vercel.
            </span>
            <span aria-hidden="true" className="text-white/20">
              ·
            </span>
            <Link
              href="/admin"
              className="text-[#8A94A6] underline-offset-4 transition-colors hover:text-teal-300 hover:underline"
            >
              Administración de agenda
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
