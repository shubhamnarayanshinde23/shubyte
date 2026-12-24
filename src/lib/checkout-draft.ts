import type { CheckoutCartItem } from '@/lib/checkout';

export type CheckoutDraft = {
  items: Array<{
    product_id: string;
    title: string;
    quantity: number;
    size: string | null;
    color: string | null;
    price_inr: number;
  }>;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  shipping_address: string;
  city?: string;
  pincode?: string;
  notes?: string;
  payment_method: 'razorpay';
  updated_at: string;
};

const DRAFT_STORAGE_KEY = 'shubyte_checkout_draft_v1';

export function saveCheckoutDraft(input: {
  items: CheckoutCartItem[];
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  shipping_address: string;
  city?: string;
  pincode?: string;
  notes?: string;
}): CheckoutDraft | null {
  if (typeof window === 'undefined') return null;

  const address = input.shipping_address.trim();
  if (!address || !Array.isArray(input.items) || input.items.length === 0) {
    return null;
  }

  const normalizedItems = input.items
    .map((item) => {
      const productId = String(item.product_id ?? item.id ?? '').trim();
      const qty = Number(item.quantity ?? item.qty ?? 1);
      if (!productId || !Number.isFinite(qty) || qty <= 0) return null;
      return {
        product_id: productId,
        title: item.title?.trim() || productId,
        quantity: Math.floor(qty),
        size: item.size?.trim() || null,
        color: item.color?.trim() || null,
        price_inr: Number(item.price_inr ?? 0),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (normalizedItems.length === 0) return null;

  const draft: CheckoutDraft = {
    items: normalizedItems,
    customer_name: input.customer_name?.trim() || undefined,
    customer_email: input.customer_email?.trim() || undefined,
    customer_phone: input.customer_phone?.trim() || undefined,
    shipping_address: address,
    city: input.city?.trim() || undefined,
    pincode: input.pincode?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
    payment_method: 'razorpay',
    updated_at: new Date().toISOString(),
  };

  window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  return draft;
}

export function readCheckoutDraft(): CheckoutDraft | null {
  if (typeof window === 'undefined') return null;
  const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as CheckoutDraft;
    if (!parsed || !Array.isArray(parsed.items) || !parsed.shipping_address) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearCheckoutDraft(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
}