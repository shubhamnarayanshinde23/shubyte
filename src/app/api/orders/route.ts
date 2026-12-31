import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

const ORDER_STATUS_VALUES = [
  'pending',
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const;

type OrderStatusValue = (typeof ORDER_STATUS_VALUES)[number];

const ORDERS_SELECT_WITH_PAYMENT =
  'id, user_id, order_code, status, payment_method, payment_status, provider_order_id, provider_payment_id, tracking_code, driver_latitude, driver_longitude, driver_accuracy_m, driver_location_updated_at, customer_name, customer_email, customer_phone, shipping_address, city, pincode, notes, items, total_inr, created_at, updated_at';

const ORDERS_SELECT_LEGACY =
  'id, user_id, order_code, status, payment_method, tracking_code, customer_name, customer_email, customer_phone, shipping_address, city, pincode, notes, items, total_inr, created_at, updated_at';

function normalizeOrderStatus(raw: string | null): OrderStatusValue | undefined {
  if (!raw) return undefined;
  const normalized = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return (ORDER_STATUS_VALUES as readonly string[]).includes(normalized)
    ? (normalized as OrderStatusValue)
    : undefined;
}

function isMissingPaymentColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  if (err.code === '42703' || err.code === 'PGRST204') return true;
  const msg = (err.message ?? '').toLowerCase();
  return (
    msg.includes('payment_status') ||
    msg.includes('provider_order_id') ||
    msg.includes('provider_payment_id') ||
    msg.includes('driver_latitude') ||
    msg.includes('driver_longitude') ||
    msg.includes('driver_accuracy_m') ||
    msg.includes('driver_location_updated_at') ||
    msg.includes('schema cache')
  );
}

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        product_id: z.string().trim().min(1),
        quantity: z.coerce.number().int().min(1).max(100),
      })
    )
    .min(1),
  payment_method: z.string().optional(),
  payment_intent_id: z.string().optional(),
  provider_order_id: z.string().optional(),
  provider_payment_id: z.string().optional(),
  gateway_verified: z.boolean().optional(),
  shipping_address: z.string().min(3),
  customer_name: z.string().optional(),
  customer_email: z.string().optional(),
  customer_phone: z.string().optional(),
  city: z.string().optional(),
  pincode: z.string().optional(),
  notes: z.string().optional(),
});

export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const statusFilter = normalizeOrderStatus(searchParams.get('status'));

  const runSelect = (columns: string) => {
    let query = supabase
      .from('orders')
      .select(columns)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    if (statusFilter) query = query.eq('status', statusFilter);
    return query;
  };

  let { data: orders, error } = await runSelect(ORDERS_SELECT_WITH_PAYMENT);
  if (error && isMissingPaymentColumnError(error)) {
    const fallback = await runSelect(ORDERS_SELECT_LEGACY);
    orders = fallback.data;
    error = fallback.error;
  }

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ orders: orders ?? [], count: orders?.length ?? 0 });
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid order payload' }, { status: 400 });
  }

  const paymentMethod = (parsed.data.payment_method ?? 'cod').toLowerCase();
  const hasGatewayProof = Boolean(
    parsed.data.gateway_verified ||
      parsed.data.payment_intent_id ||
      parsed.data.provider_payment_id
  );

  if (process.env.NODE_ENV !== 'production') {
    console.warn('[POST /api/orders blocked]', {
      userId: user.id,
      paymentMethod,
      hasGatewayProof,
      referer: req.headers.get('referer'),
    });
  }

  if (!hasGatewayProof) {
    return NextResponse.json(
      {
        error: 'Direct order creation is disabled. Complete checkout at /checkout/pay.',
        code: 'PAYMENT_VERIFICATION_REQUIRED',
        redirect_to: '/checkout/pay',
      },
      { status: 402 }
    );
  }

  return NextResponse.json(
    {
      error: 'Use /api/payments/verify to finalize verified gateway orders.',
      code: 'USE_PAYMENT_VERIFY',
    },
    { status: 409 }
  );
}
