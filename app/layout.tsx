import type { Metadata } from 'next';
import { ImageResponse } from 'next/og';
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

const SITE_URL = 'https://www.somoswellcleanrd.com';
const SITE_TITLE =
  'Well Clean RD | Limpiezas Profundas e Higienización en Santo Domingo';
const SITE_DESCRIPTION =
  'Servicio profesional de limpieza profunda e higienización en Santo Domingo: muebles, colchones, alfombras, cortinas, toldos, hogares, empresas, post-remodelación y Airbnb.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  icons: {
    icon: '/favicon.ico',
    shortcut: '/logo-wellclean.jpg',
    apple: '/logo-wellclean.jpg',
  },
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    type: 'website',
    locale: 'es_DO',
    url: SITE_URL,
    siteName: 'Well Clean RD',
    title: SITE_TITLE,
    description:
      'Cotiza y agenda tu limpieza profunda de muebles, colchones, alfombras, cortinas, toldos, post-remodelación y Airbnb en Santo Domingo.',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'Well Clean RD — Limpiezas profundas e higienización en Santo Domingo',
        type: 'image/jpeg',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description:
      'Cotiza y agenda tu limpieza profunda en Santo Domingo vía WhatsApp.',
    images: ['/og-image.jpg'],
  },
};

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  name: 'Well Clean RD',
  url: SITE_URL,
  image: `${SITE_URL}/og-image.jpg`,
  description: SITE_DESCRIPTION,
  telephone: '+1-829-433-1111',
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Santo Domingo',
    addressCountry: 'DO',
  },
  areaServed: 'Santo Domingo, República Dominicana',
  sameAs: ['https://instagram.com/well.cleanrd'],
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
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
