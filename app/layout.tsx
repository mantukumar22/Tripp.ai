import type { Metadata } from 'next';
import {
  Plus_Jakarta_Sans,
  Playfair_Display,
  JetBrains_Mono,
} from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { FirebaseProvider } from '@/components/FirebaseProvider';
import { ErrorBoundary } from '@/components/ErrorBoundary';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
});

const plusJakartaDisplay = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
  variable: '--font-display',
});

const playfairDisplay = Playfair_Display({
  subsets: ['latin'],
  weight: ['500', '600'],
  style: ['italic'],
  variable: '--font-serif',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'TripSplit — Collaborative Group Trip Planner & Settlement',
  description:
    'Mobile-first collaborative group trip planner with multi-stop route legs, exact integer expense splits, and minimum-transfer settlement.',
  openGraph: {
    title: 'TripSplit — Collaborative Group Trip Planner & Settlement',
    description:
      'Mobile-first collaborative group trip planner with multi-stop route legs, exact integer expense splits, and minimum-transfer settlement.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TripSplit — Collaborative Group Trip Planner & Settlement',
    description:
      'Mobile-first collaborative group trip planner with multi-stop route legs, exact integer expense splits, and minimum-transfer settlement.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${plusJakartaDisplay.variable} ${playfairDisplay.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#F7F5EF] text-[#18291F] dark:bg-[#0B1410] dark:text-[#F4F1EA] transition-colors duration-150"
      >
        <ErrorBoundary>
          <ThemeProvider>
            <FirebaseProvider>{children}</FirebaseProvider>
          </ThemeProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
