import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

type RazorpayWebhookPayload = {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        status?: string;
        method?: string;
        error_description?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
        amount?: number;
        amount_paid?: number;
        currency?: string;
        status?: string;
        notes?: Record<string, string | undefined>;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
        status?: string;
      };
    };
  };
};

function verifyWebhookSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false;

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('hex');

  const sigBuf = Buffer.from(signature.trim(), 'utf8');
  const expBuf = Buffer.from(expectedHex, 'utf8');

  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

function createServiceSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    return null;
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function appendAuditNote(existing: string | null | undefined, entry: string): string {
  const parts = (existing ?? '')
    .split(' | ')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.includes(entry)) {
    parts.push(entry);
  }
  return parts.join(' | ').slice(0, 500);
}

async function readWebhookBody(req: Request, maxBytes: number): Promise<string | null> {
  const declaredLength = Number(req.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) return null;
  if (!req.body) return '';

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(body);
}

export async function POST(req: Request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json(
      { error: 'Webhook secret not configured', code: 'WEBHOOK_NOT_CONFIGURED' },
      { status: 500 }
    );
  }

  const signature = req.headers.get('x-razorpay-signature');
  const rawBody = await readWebhookBody(req, 256 * 1024);
  if (rawBody === null) {
    return NextResponse.json(
      { error: 'Webhook payload is too large', code: 'WEBHOOK_PAYLOAD_TOO_LARGE' },
      { status: 413 }
    );
  }

  if (!verifyWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json(
      { error: 'Invalid Razorpay webhook signature', code: 'INVALID_WEBHOOK_SIGNATURE' },
      { status: 401 }
    );
  }

  let eventBody: RazorpayWebhookPayload;
  try {
    eventBody = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json(
      { error: 'Malformed webhook JSON payload', code: 'INVALID_JSON' },
      { status: 400 }
    );
  }

  const event = eventBody.event ?? '';
  const paymentEntity = eventBody.payload?.payment?.entity;
  const orderEntity = eventBody.payload?.order?.entity;
  const refundEntity = eventBody.payload?.refund?.entity;

  const providerOrderId = paymentEntity?.order_id ?? orderEntity?.id ?? null;
  const providerPaymentId = paymentEntity?.id ?? refundEntity?.payment_id ?? null;

  if (!providerOrderId && !providerPaymentId) {
    return NextResponse.json(
      { received: true, ignored: true, reason: 'missing_identifiers' },
      { status: 200 }
    );
  }

  const supabase = createServiceSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Service role credentials missing', code: 'SUPABASE_SERVICE_UNAVAILABLE' },
      { status: 500 }
    );
  }

  // Locate the order by dedicated payment columns if present, falling back to notes.
  let orderRow: {
    id: string;
    order_code: string;
    status: string;
    notes: string | null;
    items: unknown;
    total_inr: number;
  } | null = null;

  if (providerPaymentId) {
    const byPayment = await supabase
      .from('orders')
      .select('id, order_code, status, notes, items, total_inr')
      .eq('provider_payment_id', providerPaymentId)
      .maybeSingle();

    if (!byPayment.error && byPayment.data) {
      orderRow = byPayment.data;
    }
  }

  if (!orderRow && providerOrderId) {
    const byOrder = await supabase
      .from('orders')
      .select('id, order_code, status, notes, items, total_inr')
      .eq('provider_order_id', providerOrderId)
      .maybeSingle();

    if (!byOrder.error && byOrder.data) {
      orderRow = byOrder.data;
    }
  }

  if (!orderRow && (providerOrderId || providerPaymentId)) {
    const needle = providerOrderId ?? providerPaymentId!;
    const byNotes = await supabase
      .from('orders')
      .select('id, order_code, status, notes, items, total_inr')
      .ilike('notes', `%${needle}%`)
      .maybeSingle();

    if (!byNotes.error && byNotes.data) {
      orderRow = byNotes.data;
    }
  }

  // Razorpay retries non-2xx webhook deliveries, so an early event can reconcile after
  // the client finishes inserting the order.
  if (!orderRow) {
    return NextResponse.json(
      {
        error: 'Order is not available for reconciliation yet.',
        received: false,
        reconciled: false,
        event,
        code: 'ORDER_NOT_READY',
      },
      { status: 503 }
    );
  }

  if (event === 'payment.captured' || event === 'order.paid') {
    const expectedAmount = Math.round(Number(orderRow.total_inr) * 100);
    const eventAmount = paymentEntity?.amount ?? orderEntity?.amount_paid ?? orderEntity?.amount;
    const eventCurrency = paymentEntity?.currency ?? orderEntity?.currency;
    if (
      !Number.isFinite(expectedAmount) ||
      (eventAmount !== undefined && Number(eventAmount) !== expectedAmount) ||
      (eventCurrency !== undefined && eventCurrency !== 'INR')
    ) {
      return NextResponse.json(
        { error: 'Webhook payment does not match the recorded order.', code: 'WEBHOOK_PAYMENT_MISMATCH' },
        { status: 409 }
      );
    }

    const alreadySettled =
      orderRow.status === 'confirmed' ||
      orderRow.status === 'packed' ||
      orderRow.status === 'shipped' ||
      orderRow.status === 'out_for_delivery' ||
      orderRow.status === 'delivered';

    const nextNotes = appendAuditNote(
      orderRow.notes,
      `webhook=${event}${providerPaymentId ? `:${providerPaymentId}` : ''}`
    );

    const { error: updateError } = await supabase
      .from('orders')
      .update({
        status: alreadySettled ? orderRow.status : 'confirmed',
        payment_status: 'paid',
        provider_order_id: providerOrderId ?? undefined,
        provider_payment_id: providerPaymentId ?? undefined,
        notes: nextNotes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', orderRow.id);

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message, code: 'ORDER_RECONCILE_FAILED' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        received: true,
        reconciled: true,
        event,
        order_code: orderRow.order_code,
        idempotent: alreadySettled,
      },
      { status: 200 }
    );
  }

  if (event === 'payment.failed') {
    const alreadyPaid =
      orderRow.status === 'confirmed' ||
      orderRow.status === 'packed' ||
      orderRow.status === 'shipped' ||
      orderRow.status === 'out_for_delivery' ||
      orderRow.status === 'delivered';

    // Never downgrade an already-paid/confirmed order from a late failed event.
    if (alreadyPaid) {
      return NextResponse.json(
        { received: true, reconciled: false, reason: 'already_paid', order_code: orderRow.order_code },
        { status: 200 }
      );
    }

    const nextNotes = appendAuditNote(
      orderRow.notes,
      `webhook=payment.failed${paymentEntity?.error_description ? `(${paymentEntity.error_description})` : ''}`
    );

    const { error: failedUpdateError } = await supabase
      .from('orders')
      .update({
        payment_status: 'failed',
        notes: nextNotes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', orderRow.id);

    if (failedUpdateError) {
      return NextResponse.json(
        { error: failedUpdateError.message, code: 'ORDER_RECONCILE_FAILED' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { received: true, reconciled: true, event, order_code: orderRow.order_code },
      { status: 200 }
    );
  }

  if (event === 'refund.processed') {
    const expectedRefundAmount = Math.round(Number(orderRow.total_inr) * 100);
    if (
      !refundEntity ||
      !Number.isFinite(expectedRefundAmount) ||
      Number(refundEntity.amount) !== expectedRefundAmount
    ) {
      return NextResponse.json(
        { received: true, reconciled: false, reason: 'partial_or_unverified_refund' },
        { status: 200 }
      );
    }

    const alreadyCancelled = orderRow.status === 'cancelled';

    if (!alreadyCancelled && Array.isArray(orderRow.items)) {
      for (const rawItem of orderRow.items) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const item = rawItem as { product_id?: unknown; quantity?: unknown };
        const productId = typeof item.product_id === 'string' ? item.product_id : null;
        const qty = Number(item.quantity ?? 0);
        if (productId && Number.isFinite(qty) && qty > 0) {
          await supabase.rpc('increment_product_stock', {
            p_product_id: productId,
            p_delta: Math.floor(qty),
          });
        }
      }
    }

    const nextNotes = appendAuditNote(
      orderRow.notes,
      `webhook=${event}${refundEntity?.id ? `:${refundEntity.id}` : ''}`
    );

    const { error: refundUpdateError } = await supabase
      .from('orders')
      .update({
        status: 'cancelled',
        payment_status: 'refunded',
        notes: nextNotes,
        updated_at: new Date().toISOString(),
      })
      .eq('id', orderRow.id);

    if (refundUpdateError) {
      return NextResponse.json(
        { error: refundUpdateError.message, code: 'ORDER_RECONCILE_FAILED' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        received: true,
        reconciled: true,
        event,
        order_code: orderRow.order_code,
        idempotent: alreadyCancelled,
      },
      { status: 200 }
    );
  }

  return NextResponse.json({ received: true, ignored: true, event }, { status: 200 });
}
