import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { CheckoutProvider } from '@/components/CheckoutProvider';
import SplashScreen from '@/components/SplashScreen';
import OfflineSupport from '@/components/OfflineSupport';
import ThemeToggle from '@/components/ThemeToggle';
import './globals.css';
import { CartSyncBridge } from '@/components/CartSyncBridge';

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
    <html suppressHydrationWarning lang="en">
      <body suppressHydrationWarning className="min-h-screen bg-white font-sans text-neutral-950 antialiased selection:bg-neutral-950 selection:text-white">
        <CheckoutProvider>
          <CartSyncBridge />
          <OfflineSupport />
          {children}
          <SplashScreen />
          <ThemeToggle />
        </CheckoutProvider>
      </body>
    </html>
  );
}
