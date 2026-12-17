'use client';

import { useState } from 'react';
import Image from 'next/image';
import { HelpCircle, Menu, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BUSINESS_INFO } from '@/data/wellclean-config';
import ThemeToggle from '@/components/ThemeToggle';

const NAV_LINKS = [
  { href: '#transformaciones', label: 'Servicios y Resultados' },
  { href: '#testimonios', label: 'Testimonios' },
  { href: '#cobertura', label: 'Cobertura' },
  { href: '#cotizador', label: 'Cotizador' },
  { href: '#faq', label: 'FAQ' },
];

interface NavbarProps {
  onOpenTour?: () => void;
}

export default function Navbar({ onOpenTour }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 dark:border-slate-800/80 dark:bg-[#06090c]/90 backdrop-blur-md transition-colors duration-150">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zona 1: Marca (elemento único, una sola línea) */}
        <a
          href="#inicio"
          className="inline-flex h-10 items-center gap-2.5 font-display text-lg font-bold tracking-tight leading-none text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB] rounded-sm"
        >
          <span className="relative flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#159DD7]/45 bg-white shadow-xs dark:border-[#08AFEB]/50 dark:bg-[#0a1016]">
            <Image
              src="/logo-wellclean.jpg"
              alt="Logo Well Clean RD"
              fill
              sizes="36px"
              className="object-cover"
              referrerPolicy="no-referrer"
            />
          </span>
          <span>{BUSINESS_INFO.brandName}</span>
        </a>

        {/* Zona 2: Enlaces de navegación en una sola línea (desktop) */}
        <nav
          aria-label="Navegación principal"
          className="hidden md:flex h-10 items-center gap-4 lg:gap-6 text-xs lg:text-sm font-medium text-slate-600 dark:text-slate-400"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="inline-flex h-10 items-center whitespace-nowrap shrink-0 leading-none text-slate-600 dark:text-slate-400 transition-colors duration-150 hover:text-slate-950 dark:hover:text-slate-100 hover:underline underline-offset-4 decoration-[#159DD7]/80 dark:decoration-[#08AFEB]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB] rounded-sm"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zona 3: Guía rápida + Selector de tema + Acción principal única (+ toggle menú en móvil) */}
        <div className="flex h-10 items-center gap-2 shrink-0">
          {onOpenTour && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenTour();
              }}
              aria-label="Abrir guía rápida"
              title="Guía rápida"
              className="inline-flex h-10 w-10 lg:w-auto items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white lg:px-3 text-xs font-medium leading-none text-slate-700 transition-colors duration-150 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-slate-700/80 active:scale-[0.98] shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
            >
              <HelpCircle
                className="h-4 w-4 shrink-0 text-[#0D77A8] dark:text-[#08AFEB]"
                aria-hidden="true"
              />
              <span className="hidden lg:inline">Guía</span>
            </button>
          )}
          <ThemeToggle />

          <a
            href="#cotizador"
            className="hidden sm:inline-flex h-10 items-center justify-center rounded-lg bg-[#159DD7] px-3.5 sm:px-4 text-xs sm:text-sm font-semibold leading-none text-white transition-colors duration-150 hover:bg-[#1085BC] active:bg-[#0C70A1] active:scale-[0.98] dark:bg-[#159DD7] dark:text-white dark:hover:bg-[#1085BC] dark:active:bg-[#0C70A1] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
          >
            Cotizar ahora
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            className="inline-flex md:hidden h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white leading-none text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131d26] dark:text-slate-100 dark:hover:bg-slate-700/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159DD7] dark:focus-visible:ring-[#08AFEB]"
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
            className="md:hidden border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#0e151b]"
          >
            <div className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center justify-between text-base font-medium text-slate-800 hover:text-[#0D77A8] dark:text-slate-100 dark:hover:text-[#08AFEB] transition-colors"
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
