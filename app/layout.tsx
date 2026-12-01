import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Well Clean RD | Limpiezas Profundas e Higienización en Santo Domingo',
  description:
    'Servicio profesional de limpieza profunda e higienización en Santo Domingo: muebles, colchones, alfombras, cortinas, toldos, hogares, empresas, post-remodelación y Airbnb.',
  openGraph: {
    title: 'Well Clean RD | Limpiezas Profundas e Higienización en Santo Domingo',
    description:
      'Cotiza y agenda tu limpieza profunda de muebles, colchones, alfombras, cortinas, toldos, post-remodelación y Airbnb en Santo Domingo.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Well Clean RD | Limpiezas Profundas e Higienización en Santo Domingo',
    description:
      'Cotiza y agenda tu limpieza profunda en Santo Domingo vía WhatsApp.',
  },
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var saved = localStorage.getItem('wellclean_theme');
    var theme = (saved === 'light' || saved === 'dark')
      ? saved
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    }
  } catch (e) {
    document.documentElement.classList.add('dark');
    document.documentElement.style.colorScheme = 'dark';
  }
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#06090c] dark:text-slate-100 selection:bg-cyan-500/25 selection:text-cyan-950 dark:selection:bg-cyan-500/30 dark:selection:text-cyan-100 transition-colors duration-150"
      >
        {children}
      </body>
    </html>
  );
}
