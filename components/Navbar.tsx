'use client';

import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BUSINESS_INFO } from '@/data/wellclean-config';

const NAV_LINKS = [
  { href: '#servicios', label: 'Servicios' },
  { href: '#cobertura', label: 'Cobertura' },
  { href: '#antes-despues', label: 'Antes y Después' },
  { href: '#cotizador', label: 'Cotizador' },
  { href: '#faq', label: 'FAQ' },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#090B0E]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zona 1: Marca (elemento único, una sola línea) */}
        <a
          href="#inicio"
          className="font-display text-lg font-bold tracking-tight text-[#F4F4F6] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-sm"
        >
          {BUSINESS_INFO.brandName}
        </a>

        {/* Zona 2: Enlaces de navegación en una sola línea (desktop) */}
        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#A1A8B3]"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="whitespace-nowrap shrink-0 py-1 text-[#A1A8B3] transition-colors duration-150 hover:text-[#F4F4F6] hover:underline underline-offset-4 decoration-teal-400/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-sm"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zona 3: Acción principal única (+ toggle en móvil) */}
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="#cotizador"
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-teal-500 px-4 py-2 text-xs sm:text-sm font-semibold text-[#061312] transition-colors duration-150 hover:bg-teal-400 active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
          >
            Cotizar ahora
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            className="inline-flex md:hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/10 text-[#F4F4F6] transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Menú móvil desplegable */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Navegación móvil"
            className="md:hidden border-t border-white/10 bg-[#0D1015] px-4 py-3"
          >
            <div className="flex flex-col divide-y divide-white/5">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center justify-between text-base font-medium text-[#E2E6EC] transition-colors hover:text-teal-300"
                >
                  <span>{link.label}</span>
                </a>
              ))}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
