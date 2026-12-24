import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { fingerprintCheckout } from '@/lib/payments/intent-fingerprint';

const intentItemSchema = z.object({
  product_id: z.string().trim().min(1),
  quantity: z.coerce.number().int().min(1).max(100),
  size: z.string().trim().max(40).nullable().optional(),
  color: z.string().trim().max(40).nullable().optional(),
});

const createIntentSchema = z.object({
  items: z.array(intentItemSchema).min(1),
  customer_name: z.string().trim().min(1).max(120).optional(),
  customer_email: z.string().trim().email().max(160).optional().or(z.literal('')),
  customer_phone: z.string().trim().min(6).max(30).optional(),
  shipping_address: z.string().trim().min(3).max(400),
  city: z.string().trim().max(120).optional(),
  pincode: z.string().trim().max(20).optional(),
  notes: z.string().trim().max(500).optional(),
  gateway_method: z.literal('razorpay').default('razorpay'),
});

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Authentication required', code: 'AUTH_REQUIRED' },
      { status: 401 }
    );
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = createIntentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Invalid checkout draft',
        code: 'VALIDATION_ERROR',
      },
      { status: 400 }
    );
  }

  if (parsed.data.items.some((item) => !UUID_PATTERN.test(item.product_id))) {
    return NextResponse.json(
      {
        error: 'This sample product is not available for purchase. Refresh the catalog after live products are configured.',
        code: 'PREVIEW_PRODUCT_NOT_PURCHASABLE',
      },
      { status: 422 }
    );
  }

  const productIds = Array.from(new Set(parsed.data.items.map((i) => i.product_id)));
  const { data: products, error: productsError } = await supabase
    .from('products')
    .select('id, title, price_inr, stock, is_active')
    .in('id', productIds);

  if (productsError) {
    console.error('[payments/create-intent] Product lookup failed', {
      code: productsError.code,
      message: productsError.message,
    });
    return NextResponse.json(
      { error: productsError.message, code: 'CATALOG_QUERY_FAILED' },
      { status: 500 }
    );
  }

  const productMap = new Map((products ?? []).map((p) => [p.id as string, p]));
  const quantitiesByProduct = new Map<string, number>();
  for (const item of parsed.data.items) {
    quantitiesByProduct.set(
      item.product_id,
      (quantitiesByProduct.get(item.product_id) ?? 0) + item.quantity
    );
  }
  let totalInr = 0;

  for (const [productId, quantity] of quantitiesByProduct) {
    const product = productMap.get(productId);
    if (!product || product.is_active === false) {
      return NextResponse.json(
        { error: `Product ${productId} unavailable` },
        { status: 404 }
      );
    }
    if (Number(product.stock ?? 0) < quantity) {
      return NextResponse.json(
        { error: `Insufficient stock for ${product.title}` },
        { status: 409 }
      );
    }
  }

  for (const item of parsed.data.items) {
    const product = productMap.get(item.product_id)!;
    totalInr += Number(product.price_inr ?? 0) * item.quantity;
  }

  // Use runtime lookups so Next.js does not bake payment credentials into
  // generated server chunks, which deployment secret scanners inspect.
  const env = process.env;
  const keyId = env['RAZORPAY_KEY_ID'];
  const keySecret = env['RAZORPAY_KEY_SECRET'];
  const publicKeyId = env['NEXT_PUBLIC_RAZORPAY_KEY_ID'];
  if (!keyId || !keySecret) {
    return NextResponse.json(
      {
        error: 'Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.',
        code: 'PAYMENT_PROVIDER_NOT_CONFIGURED',
      },
      { status: 503 }
    );
  }
  if (publicKeyId && publicKeyId !== keyId) {
    return NextResponse.json(
      {
        error: 'Razorpay key IDs do not match. Use the same key ID for server and checkout.',
        code: 'PAYMENT_KEY_ID_MISMATCH',
      },
      { status: 503 }
    );
  }

  const stamp = Date.now().toString(36).toUpperCase();
  const intentId = `SHU_PAY_${stamp}_${Math.floor(1000 + Math.random() * 9000)}`;
  const basicAuth = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');

  let rzpResponse: Response;
  try {
    rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: Math.round(totalInr * 100),
        currency: 'INR',
        receipt: intentId.slice(0, 40),
        notes: {
          intent_id: intentId,
          user_id: user.id,
          cart_fingerprint: fingerprintCheckout(parsed.data),
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    console.error('[payments/create-intent] Razorpay request failed', {
      message: error instanceof Error ? error.message : 'Unknown request error',
    });
    return NextResponse.json(
      {
        error: 'Could not connect to Razorpay. Check the server network and try again.',
        code: 'RAZORPAY_UNREACHABLE',
      },
      { status: 502 }
    );
  }

  const rzpData = await rzpResponse.json().catch(() => null);
  if (!rzpResponse.ok || !rzpData?.id) {
    const providerMessage =
      typeof rzpData?.error?.description === 'string'
        ? rzpData.error.description
        : 'Razorpay rejected the order request';
    console.error('[payments/create-intent] Razorpay rejected order request', {
      status: rzpResponse.status,
      code: rzpData?.error?.code,
      message: providerMessage,
    });
    return NextResponse.json(
      {
        error: `Failed to initialize Razorpay order: ${providerMessage}`,
        code: 'RAZORPAY_ORDER_FAILED',
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    intent_id: intentId,
    provider: 'razorpay',
    gateway_method: 'razorpay',
    amount_inr: totalInr,
    currency: rzpData.currency || 'INR',
    razorpay_key_id: keyId,
    provider_order_id: rzpData.id,
    customer: {
      name: parsed.data.customer_name || user.email?.split('@')[0] || 'Customer',
      email: parsed.data.customer_email || user.email || '',
      phone: parsed.data.customer_phone || '',
    },
  });
}
