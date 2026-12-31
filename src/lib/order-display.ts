export type OrderLineItem = {
  product_id: string;
  title: string;
  quantity: number;
  unit_price_inr?: number;
  line_total_inr?: number;
  size?: string | null;
  color?: string | null;
  image?: string | null;
};

export type OrderRecord = {
  id: string;
  order_code: string;
  status: string;
  payment_method: string | null;
  payment_status?: string | null;
  provider_payment_id?: string | null;
  tracking_code?: string | null;
  driver_latitude?: number | null;
  driver_longitude?: number | null;
  driver_accuracy_m?: number | null;
  driver_location_updated_at?: string | null;
  customer_name?: string | null;
  shipping_address?: string | null;
  city?: string | null;
  pincode?: string | null;
  notes?: string | null;
  items?: OrderLineItem[] | null;
  total_inr: number;
  created_at: string;
};

export function formatPaymentMethod(method: string | null | undefined): string {
  switch ((method ?? '').toLowerCase()) {
    case 'upi':
      return 'UPI';
    case 'card':
      return 'Card';
    case 'netbanking':
      return 'NetBanking';
    case 'cod':
      return 'Cash on Delivery';
    default:
      return method?.trim() ? method.toUpperCase() : 'Gateway';
  }
}

export function resolvePaymentStatus(order: OrderRecord): {
  label: string;
  tone: 'paid' | 'pending' | 'failed' | 'refunded';
} {
  const raw = (order.payment_status ?? '').toLowerCase();

  if (raw === 'refunded' || order.status === 'cancelled' && raw === 'refunded') {
    return { label: 'Refunded', tone: 'refunded' };
  }
  if (raw === 'failed') {
    return { label: 'Failed', tone: 'failed' };
  }
  if (raw === 'paid' || raw === 'captured') {
    return { label: 'Paid', tone: 'paid' };
  }

  // Fallback for orders created before dedicated payment_status columns exist.
  const method = (order.payment_method ?? '').toLowerCase();
  const notes = (order.notes ?? '').toLowerCase();

  if (notes.includes('webhook=refund')) {
    return { label: 'Refunded', tone: 'refunded' };
  }
  if (notes.includes('webhook=payment.failed')) {
    return { label: 'Failed', tone: 'failed' };
  }
  if (
    method !== 'cod' &&
    ['confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered'].includes(order.status)
  ) {
    return { label: 'Paid', tone: 'paid' };
  }

  return { label: method === 'cod' ? 'Pay on Delivery' : 'Pending', tone: 'pending' };
}

export function formatTrackingStatus(status: string | null | undefined): {
  label: string;
  stepIndex: number;
} {
  const normalized = (status ?? 'pending').toLowerCase();
  const map: Record<string, { label: string; stepIndex: number }> = {
    pending: { label: 'Pending Confirmation', stepIndex: 0 },
    confirmed: { label: 'Confirmed', stepIndex: 1 },
    packed: { label: 'Packed', stepIndex: 2 },
    shipped: { label: 'Shipped', stepIndex: 3 },
    out_for_delivery: { label: 'Out for Delivery', stepIndex: 4 },
    delivered: { label: 'Delivered', stepIndex: 5 },
    cancelled: { label: 'Cancelled', stepIndex: -1 },
  };

  return map[normalized] ?? { label: normalized.replace(/_/g, ' '), stepIndex: 0 };
}
