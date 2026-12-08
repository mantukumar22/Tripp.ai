import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { FirebaseProvider } from '@/components/FirebaseProvider';
import { ErrorBoundary } from '@/components/ErrorBoundary';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-body',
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
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090D16] dark:text-slate-100 transition-colors duration-150"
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
