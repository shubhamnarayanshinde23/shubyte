'use client';

import React, {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { setCheckoutQueryParam } from '@/lib/checkout-url';
import type { CheckoutCartItem } from '@/lib/checkout';

type CheckoutMode = 'cart' | 'buy_now';

export type CustomerDefaults = {
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  pincode?: string;
};

type CheckoutContextValue = {
  isOpen: boolean;
  mode: CheckoutMode;
  cartItems: CheckoutCartItem[];
  buyNowItem: CheckoutCartItem | null;
  activeItems: CheckoutCartItem[];
  defaultCustomer?: CustomerDefaults;
  setCartItems: React.Dispatch<React.SetStateAction<CheckoutCartItem[]>>;
  openCartCheckout: (items?: CheckoutCartItem[]) => void;
  openBuyNowCheckout: (item: CheckoutCartItem) => void;
  closeCheckout: () => void;
};

const CheckoutContext = createContext<CheckoutContextValue | null>(null);

function CheckoutUrlSync({
  isOpen,
  onSyncFromUrl,
}: {
  isOpen: boolean;
  onSyncFromUrl: (wantsCheckout: boolean) => void;
}) {
  const searchParams = useSearchParams();
  const wantsCheckout = searchParams.get('checkout') === '1';

  useEffect(() => {
    if (wantsCheckout !== isOpen) {
      onSyncFromUrl(wantsCheckout);
    }
  }, [wantsCheckout, isOpen, onSyncFromUrl]);

  return null;
}

export function CheckoutProvider({
  children,
  initialCartItems = [],
  defaultCustomer,
  onCloseCartDrawer,
}: {
  children: React.ReactNode;
  initialCartItems?: CheckoutCartItem[];
  defaultCustomer?: CustomerDefaults;
  onCloseCartDrawer?: () => void;
}) {
  const router = useRouter();

  const [cartItems, setCartItems] = useState<CheckoutCartItem[]>(initialCartItems);
  const [buyNowItem, setBuyNowItem] = useState<CheckoutCartItem | null>(null);
  const [mode, setMode] = useState<CheckoutMode>('cart');
  const [isOpen, setIsOpen] = useState(false);

  const openCartCheckout = useCallback(
    (items?: CheckoutCartItem[]) => {
      if (items) setCartItems(items);
      setMode('cart');
      setBuyNowItem(null);
      setIsOpen(true);
      setCheckoutQueryParam(true);
      onCloseCartDrawer?.();
    },
    [onCloseCartDrawer]
  );

  const openBuyNowCheckout = useCallback(
    (item: CheckoutCartItem) => {
      setMode('buy_now');
      setBuyNowItem(item);
      setIsOpen(true);
      setCheckoutQueryParam(true);
      onCloseCartDrawer?.();
    },
    [onCloseCartDrawer]
  );

  const closeCheckout = useCallback(() => {
    setIsOpen(false);
    setBuyNowItem(null);
    setCheckoutQueryParam(false);

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.get('checkout') === '1') {
        url.searchParams.delete('checkout');
        const qs = url.searchParams.toString();
        router.replace(qs ? `${url.pathname}?${qs}` : url.pathname, { scroll: false });
      }
    }
  }, [router]);

  const handleSyncFromUrl = useCallback((wantsCheckout: boolean) => {
    if (wantsCheckout) {
      setMode('cart');
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  }, []);

  const activeItems = useMemo(
    () => (mode === 'buy_now' && buyNowItem ? [buyNowItem] : cartItems),
    [mode, buyNowItem, cartItems]
  );

  const value = useMemo<CheckoutContextValue>(
    () => ({
      isOpen,
      mode,
      cartItems,
      buyNowItem,
      activeItems,
      defaultCustomer,
      setCartItems,
      openCartCheckout,
      openBuyNowCheckout,
      closeCheckout,
    }),
    [
      isOpen,
      mode,
      cartItems,
      buyNowItem,
      activeItems,
      defaultCustomer,
      openCartCheckout,
      openBuyNowCheckout,
      closeCheckout,
    ]
  );

  return (
    <CheckoutContext.Provider value={value}>
      <Suspense fallback={null}>
        <CheckoutUrlSync isOpen={isOpen} onSyncFromUrl={handleSyncFromUrl} />
      </Suspense>
      {children}
    </CheckoutContext.Provider>
  );
}

export function useCheckout(): CheckoutContextValue {
  const ctx = useContext(CheckoutContext);
  if (!ctx) {
    throw new Error('useCheckout must be used inside CheckoutProvider');
  }
  return ctx;
}
