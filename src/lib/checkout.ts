export type CheckoutCartItem = {
  id?: string;
  product_id?: string;
  productId?: string;
  title?: string;
  quantity?: number;
  qty?: number;
  size?: string | null;
  color?: string | null;
  price_inr?: number;
};

export type CheckoutFormInput = {
  items: CheckoutCartItem[];
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  payment_method?: string;
  shipping_address?: string;
  address_line_1?: string;
  address_line_2?: string;
  landmark?: string;
  city?: string;
  pincode?: string;
  notes?: string;
};

export type PlaceOrderResult =
  | {
      ok: true;
      order_code: string;
      total_inr: number;
      order: Record<string, unknown>;
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
      issues?: unknown;
    };

export function buildOrderPayload(input: CheckoutFormInput) {
  const normalizedItems = (input.items ?? [])
    .map((item) => {
      const productId = String(item.product_id ?? item.productId ?? item.id ?? '').trim();
      const rawQty = Number(item.quantity ?? item.qty ?? 0);
      const quantity = Number.isFinite(rawQty) ? Math.floor(rawQty) : 0;
      if (!productId || quantity <= 0) return null;

      return {
        product_id: productId,
        title: item.title?.trim() || undefined,
        quantity,
        size: item.size?.trim() || null,
        color: item.color?.trim() || null,
        price_inr: typeof item.price_inr === 'number' ? item.price_inr : undefined,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  const composedAddress = [
    input.shipping_address,
    input.address_line_1,
    input.address_line_2,
    input.landmark,
  ]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');

  const email = input.customer_email?.trim() || '';

  return {
    items: normalizedItems,
    customer_name: input.customer_name?.trim() || undefined,
    customer_email: email || undefined,
    customer_phone: input.customer_phone?.trim() || undefined,
    payment_method: input.payment_method?.trim() || 'cod',
    shipping_address: composedAddress,
    city: input.city?.trim() || undefined,
    pincode: input.pincode?.trim() || undefined,
    notes: input.notes?.trim() || undefined,
  };
}

export async function submitShubyteOrder(
  input: CheckoutFormInput
): Promise<PlaceOrderResult> {
  const payload = buildOrderPayload(input);

  if (payload.items.length === 0) {
    return {
      ok: false,
      status: 400,
      code: 'EMPTY_QUANTITIES',
      error: 'Your cart has no valid items or quantities.',
    };
  }

  if (!payload.shipping_address) {
    return {
      ok: false,
      status: 400,
      code: 'MISSING_SHIPPING_ADDRESS',
      error: 'Please enter a shipping address before placing the order.',
    };
  }

  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      code: typeof data?.code === 'string' ? data.code : 'ORDER_REQUEST_FAILED',
      error:
        typeof data?.error === 'string'
          ? data.error
          : `Checkout failed with status ${res.status}`,
      issues: data?.issues,
    };
  }

  return {
    ok: true,
    order_code: String(data?.order_code ?? data?.order?.order_code ?? ''),
    total_inr: Number(data?.total_inr ?? data?.order?.total_inr ?? 0),
    order: (data?.order ?? {}) as Record<string, unknown>,
  };
}