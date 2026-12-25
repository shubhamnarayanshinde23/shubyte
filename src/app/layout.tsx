import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { CheckoutProvider } from '@/components/CheckoutProvider';
import './globals.css';
import { CartSyncBridge } from '@/components/CartSyncBridge';
import SplashScreen from '@/components/SplashScreen';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Shubyte',
    template: '%s · Shubyte',
  },
  description:
    'Shubyte storefront with server-verified payment gateway checkout and order tracking.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html suppressHydrationWarning lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body suppressHydrationWarning className="min-h-screen bg-white font-sans text-neutral-950 antialiased selection:bg-neutral-950 selection:text-white">
        <CheckoutProvider>
          <CartSyncBridge />
          <SplashScreen />
          {children}
        </CheckoutProvider>
      </body>
    </html>
  );
}
