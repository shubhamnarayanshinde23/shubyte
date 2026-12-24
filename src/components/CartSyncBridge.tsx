'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useCheckout } from '@/components/CheckoutProvider';
import type { CheckoutCartItem } from '@/lib/checkout';

const DEFAULT_STORAGE_KEYS = [
  'shubyte_cart_v1',
  'shubyte_cart',
  'cart_items',
];

type CartSyncBridgeProps = {
  /** Optional live cart items from Zustand, Redux, React state, or a server shell. */
  items?: CheckoutCartItem[];
  /** localStorage keys to read/watch when no live `items` prop is supplied. */
  storageKeys?: string[];
  /** Optional custom window event name dispatched by your cart store on mutations. */
  cartEventName?: string;
};

function normalizeCartItems(raw: unknown): CheckoutCartItem[] {
  if (!Array.isArray(raw)) return [];

  const normalized: CheckoutCartItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;

    const productId = String(
      item.product_id ?? item.productId ?? item.id ?? ''
    ).trim();
    if (!productId) continue;

    const qtyRaw = Number(item.quantity ?? item.qty ?? 1);
    const quantity = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.floor(qtyRaw) : 1;

    const priceRaw = Number(item.price_inr ?? item.priceInr ?? item.price ?? 0);
    const priceInr = Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : 0;

    normalized.push({
      product_id: productId,
      title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : productId,
      quantity,
      size: typeof item.size === 'string' && item.size.trim() ? item.size.trim() : null,
      color: typeof item.color === 'string' && item.color.trim() ? item.color.trim() : null,
      price_inr: priceInr,
    });
  }

  return normalized;
}

function buildCartSignature(items: CheckoutCartItem[]): string {
  return JSON.stringify(
    items.map((item) => [
      item.product_id,
      item.quantity,
      item.size ?? '',
      item.color ?? '',
      item.price_inr ?? 0,
      item.title ?? '',
    ])
  );
}

function readCartFromStorage(storageKeys: string[]): CheckoutCartItem[] {
  if (typeof window === 'undefined') return [];

  for (const key of storageKeys) {
    const raw = window.localStorage.getItem(key);
    if (!raw) continue;

    try {
      const parsed = JSON.parse(raw) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)
          ? (parsed as { items: unknown[] }).items
          : [];

      const normalized = normalizeCartItems(list);
      if (normalized.length > 0) {
        return normalized;
      }
    } catch {
      // Ignore malformed JSON in non-cart or stale keys.
    }
  }

  return [];
}

export function CartSyncBridge({
  items,
  storageKeys = DEFAULT_STORAGE_KEYS,
  cartEventName = 'shubyte:cart-updated',
}: CartSyncBridgeProps) {
  const { setCartItems } = useCheckout();
  const lastSignatureRef = useRef<string>('');
  const keysSignature = useMemo(() => storageKeys.join('|'), [storageKeys]);

  const applyIfChanged = (nextItems: CheckoutCartItem[]) => {
    const nextSignature = buildCartSignature(nextItems);
    if (nextSignature === lastSignatureRef.current) return;
    lastSignatureRef.current = nextSignature;
    setCartItems(nextItems);
  };

  // 1. Sync from live external store/props when provided.
  useEffect(() => {
    if (items === undefined) return;
    applyIfChanged(normalizeCartItems(items));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, setCartItems]);

  // 2. Initial hydration + cross-tab storage & custom store events (fallback/mirror).
  useEffect(() => {
    if (items !== undefined) return;

    const keys = keysSignature ? keysSignature.split('|') : DEFAULT_STORAGE_KEYS;
    applyIfChanged(readCartFromStorage(keys));

    const handleStorage = (event: StorageEvent) => {
      if (event.key && !keys.includes(event.key)) return;
      applyIfChanged(readCartFromStorage(keys));
    };

    const handleCustomCartEvent = (event: Event) => {
      const custom = event as CustomEvent<{ items?: unknown }>;
      if (custom.detail && 'items' in custom.detail) {
        applyIfChanged(normalizeCartItems(custom.detail.items));
        return;
      }
      applyIfChanged(readCartFromStorage(keys));
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(cartEventName, handleCustomCartEvent);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(cartEventName, handleCustomCartEvent);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, keysSignature, cartEventName, setCartItems]);

  return null;
}