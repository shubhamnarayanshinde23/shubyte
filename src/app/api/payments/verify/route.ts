import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { fingerprintCheckout } from '@/lib/payments/intent-fingerprint';

const verifySchema = z.object({
  intent_id: z.string().trim().min(1),
  gateway_method: z.literal('razorpay').default('razorpay'),
  provider_order_id: z.string().trim().min(1),
  provider_payment_id: z.string().trim().min(1),
  provider_signature: z.string().trim().min(1),
  draft: z.object({
    items: z
      .array(
        z.object({
          product_id: z.string().trim().min(1),
          quantity: z.coerce.number().int().min(1).max(100),
          size: z.string().trim().max(40).nullable().optional(),
          color: z.string().trim().max(40).nullable().optional(),
        })
      )
      .min(1),
    customer_name: z.string().trim().optional(),
    customer_email: z.string().trim().optional(),
    customer_phone: z.string().trim().optional(),
    shipping_address: z.string().trim().min(3).max(400),
    city: z.string().trim().optional(),
    pincode: z.string().trim().optional(),
    notes: z.string().trim().optional(),
  }),
});

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): boolean {
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

async function fetchRazorpayEntity(path: string, keyId: string, keySecret: string) {
  const response = await fetch(`https://api.razorpay.com/v1/${path}`, {
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`,
    },
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => null);
  return { response, data };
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
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid verification payload' }, { status: 400 });
  }

  if (parsed.data.draft.items.some((item) => !UUID_PATTERN.test(item.product_id))) {
    return NextResponse.json(
      { error: 'This sample product is not available for purchase.', code: 'PREVIEW_PRODUCT_NOT_PURCHASABLE' },
      { status: 422 }
    );
  }

  // Resolve credentials at request time instead of embedding them in build output.
  const env = process.env;
  const keyId = env['RAZORPAY_KEY_ID'];
  const keySecret = env['RAZORPAY_KEY_SECRET'];
  if (!keyId || !keySecret) {
    return NextResponse.json(
      { error: 'Razorpay credentials are not configured.', code: 'PAYMENT_PROVIDER_NOT_CONFIGURED' },
      { status: 503 }
    );
  }

  const isVerified = verifyRazorpaySignature(
    parsed.data.provider_order_id,
    parsed.data.provider_payment_id,
    parsed.data.provider_signature,
    keySecret
  );

  if (!isVerified) {
    return NextResponse.json(
      { error: 'Razorpay signature verification failed' },
      { status: 400 }
    );
  }

  let razorpayOrder: {
    id?: string;
    amount?: number;
    amount_paid?: number;
    currency?: string;
    status?: string;
    notes?: Record<string, string>;
  };
  try {
    const { response, data } = await fetchRazorpayEntity(
      `orders/${encodeURIComponent(parsed.data.provider_order_id)}`,
      keyId,
      keySecret
    );
    if (!response.ok || !data) {
      console.error('[payments/verify] Razorpay order lookup failed', { status: response.status });
      return NextResponse.json(
        { error: 'Could not confirm the Razorpay order.', code: 'PROVIDER_ORDER_LOOKUP_FAILED' },
        { status: 502 }
      );
    }
    razorpayOrder = data as typeof razorpayOrder;
  } catch (error) {
    console.error('[payments/verify] Razorpay order lookup failed', {
      message: error instanceof Error ? error.message : 'Unknown request error',
    });
    return NextResponse.json(
      { error: 'Could not connect to Razorpay to confirm the order.', code: 'PROVIDER_UNREACHABLE' },
      { status: 502 }
    );
  }

  if (
    razorpayOrder.id !== parsed.data.provider_order_id ||
    razorpayOrder.notes?.intent_id !== parsed.data.intent_id ||
    razorpayOrder.notes?.user_id !== user.id ||
    razorpayOrder.notes?.cart_fingerprint !==
      fingerprintCheckout(parsed.data.draft)
  ) {
    return NextResponse.json(
      { error: 'This Razorpay order does not match the checkout session.', code: 'ORDER_SESSION_MISMATCH' },
      { status: 400 }
    );
  }

  const { data: existing } = await supabase
    .from('orders')
    .select('id, order_code, total_inr')
    .eq('user_id', user.id)
    .eq('provider_payment_id', parsed.data.provider_payment_id)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      { order: existing, order_code: existing.order_code, total_inr: existing.total_inr },
      { status: 200 }
    );
  }

  const productIds = Array.from(new Set(parsed.data.draft.items.map((i) => i.product_id)));
  const { data: products, error: productsError } = await supabase
    .from('products')
    .select('id, title, price_inr, stock, is_active, images')
    .in('id', productIds);

  if (productsError) {
    return NextResponse.json({ error: productsError.message }, { status: 500 });
  }

  const expectedAmount = Math.round(
    parsed.data.draft.items.reduce((sum, item) => {
      const product = (products ?? []).find((candidate) => candidate.id === item.product_id);
      return sum + Number(product?.price_inr ?? 0) * item.quantity;
    }, 0) * 100
  );

  if (
    razorpayOrder.currency !== 'INR' ||
    Number(razorpayOrder.amount) !== expectedAmount
  ) {
    return NextResponse.json(
      { error: 'The paid amount does not match this order.', code: 'PAYMENT_AMOUNT_MISMATCH' },
      { status: 400 }
    );
  }

  let razorpayPayment: {
    id?: string;
    order_id?: string;
    amount?: number;
    currency?: string;
    status?: string;
    captured?: boolean;
  };
  try {
    const { response, data } = await fetchRazorpayEntity(
      `payments/${encodeURIComponent(parsed.data.provider_payment_id)}`,
      keyId,
      keySecret
    );
    if (!response.ok || !data) {
      console.error('[payments/verify] Razorpay payment lookup failed', { status: response.status });
      return NextResponse.json(
        { error: 'Could not confirm the Razorpay payment.', code: 'PROVIDER_PAYMENT_LOOKUP_FAILED' },
        { status: 502 }
      );
    }
    razorpayPayment = data as typeof razorpayPayment;
  } catch (error) {
    console.error('[payments/verify] Razorpay payment lookup failed', {
      message: error instanceof Error ? error.message : 'Unknown request error',
    });
    return NextResponse.json(
      { error: 'Could not connect to Razorpay to confirm payment.', code: 'PROVIDER_UNREACHABLE' },
      { status: 502 }
    );
  }

  if (
    razorpayPayment.id !== parsed.data.provider_payment_id ||
    razorpayPayment.order_id !== parsed.data.provider_order_id ||
    Number(razorpayPayment.amount) !== expectedAmount ||
    razorpayPayment.currency !== 'INR'
  ) {
    return NextResponse.json(
      { error: 'The Razorpay payment does not match this order.', code: 'PAYMENT_ORDER_MISMATCH' },
      { status: 400 }
    );
  }

  if (
    razorpayPayment.status !== 'captured' ||
    razorpayPayment.captured !== true ||
    razorpayOrder.status !== 'paid' ||
    Number(razorpayOrder.amount_paid) !== expectedAmount
  ) {
    return NextResponse.json(
      { error: 'Payment has not been captured yet. Please wait and retry.', code: 'PAYMENT_NOT_CAPTURED' },
      { status: 409 }
    );
  }

  const byId = new Map((products ?? []).map((p) => [p.id as string, p]));
  const decremented: Array<{ product_id: string; quantity: number }> = [];

  for (const item of parsed.data.draft.items) {
    const product = byId.get(item.product_id);
    if (!product || product.is_active === false || Number(product.stock ?? 0) < item.quantity) {
      for (const prev of decremented) {
        await supabase.rpc('increment_product_stock', {
          p_product_id: prev.product_id,
          p_delta: prev.quantity,
        });
      }
      return NextResponse.json(
        { error: `Insufficient stock for ${item.product_id}` },
        { status: 409 }
      );
    }

    const { data: ok, error: rpcError } = await supabase.rpc('decrement_product_stock', {
      p_product_id: item.product_id,
      p_delta: item.quantity,
    });

    if (rpcError || ok === false) {
      for (const prev of decremented) {
        await supabase.rpc('increment_product_stock', {
          p_product_id: prev.product_id,
          p_delta: prev.quantity,
        });
      }
      return NextResponse.json({ error: 'Failed to reserve stock' }, { status: 409 });
    }

    decremented.push({ product_id: item.product_id, quantity: item.quantity });
  }

  const orderItems = parsed.data.draft.items.map((item) => {
    const product = byId.get(item.product_id)!;
    const unitPrice = Number(product.price_inr ?? 0);
    return {
      product_id: product.id,
      title: String(product.title),
      quantity: item.quantity,
      unit_price_inr: unitPrice,
      line_total_inr: unitPrice * item.quantity,
      size: item.size ?? null,
      color: item.color ?? null,
      image: null,
    };
  });

  const totalInr = orderItems.reduce((sum, i) => sum + i.line_total_inr, 0);
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const orderCode = `SHU-ORD-${stamp}${Math.floor(100 + Math.random() * 900)}`;

  const paymentMeta = [
    parsed.data.draft.notes,
    `intent=${parsed.data.intent_id}`,
    `payment=${parsed.data.provider_payment_id}`,
  ]
    .filter(Boolean)
    .join(' | ');

  const { data: order, error: insertError } = await supabase
    .from('orders')
    .insert({
      user_id: user.id,
      order_code: orderCode,
      status: 'confirmed',
      payment_method: 'razorpay',
      payment_status: 'paid',
      provider_order_id: parsed.data.provider_order_id,
      provider_payment_id: parsed.data.provider_payment_id,
      customer_name: parsed.data.draft.customer_name || user.email?.split('@')[0] || 'Customer',
      customer_email: parsed.data.draft.customer_email || user.email || null,
      customer_phone: parsed.data.draft.customer_phone || null,
      shipping_address: parsed.data.draft.shipping_address,
      city: parsed.data.draft.city || null,
      pincode: parsed.data.draft.pincode || null,
      notes: paymentMeta,
      items: orderItems,
      total_inr: totalInr,
    })
    .select('*')
    .single();

  if (insertError || !order) {
    for (const prev of decremented) {
      await supabase.rpc('increment_product_stock', {
        p_product_id: prev.product_id,
        p_delta: prev.quantity,
      });
    }
    return NextResponse.json(
      { error: insertError?.message ?? 'Order creation failed' },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { order, order_code: order.order_code, total_inr: totalInr },
    { status: 201 }
  );
}
