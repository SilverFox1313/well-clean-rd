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

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="es"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <body suppressHydrationWarning className="min-h-screen bg-[#090B0E] text-[#F4F4F6] selection:bg-teal-500/30 selection:text-teal-100">
        {children}
      </body>
    </html>
  );
}
