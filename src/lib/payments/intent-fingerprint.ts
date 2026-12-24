import { createHash } from 'node:crypto';

type CheckoutFingerprintInput = {
  items: Array<{
    product_id: string;
    quantity: number;
    size?: string | null;
    color?: string | null;
  }>;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  shipping_address: string;
  city?: string;
  pincode?: string;
  notes?: string;
};

export function fingerprintCheckout(input: CheckoutFingerprintInput): string {
  const canonicalCheckout = {
    items: input.items.map((item) => ({
      product_id: item.product_id,
      quantity: item.quantity,
      size: item.size ?? null,
      color: item.color ?? null,
    })),
    customer_name: input.customer_name ?? '',
    customer_email: input.customer_email ?? '',
    customer_phone: input.customer_phone ?? '',
    shipping_address: input.shipping_address,
    city: input.city ?? '',
    pincode: input.pincode ?? '',
    notes: input.notes ?? '',
  };

  return createHash('sha256').update(JSON.stringify(canonicalCheckout)).digest('hex');
}
