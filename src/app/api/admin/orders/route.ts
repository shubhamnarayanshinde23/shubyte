import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/require-admin';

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

function normalizeOrderStatus(raw: unknown): OrderStatusValue | undefined {
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized === 'out_for_delivary') return 'out_for_delivery';
  return (ORDER_STATUS_VALUES as readonly string[]).includes(normalized)
    ? (normalized as OrderStatusValue)
    : undefined;
}

const orderPatchSchema = z
  .object({
    id: z.string().trim().min(1, 'Order id is required'),
    status: z.string().trim().optional(),
    tracking_code: z
      .string()
      .trim()
      .max(120, 'Tracking code is too long')
      .nullable()
      .optional(),
  })
  .superRefine((payload, ctx) => {
    if (payload.status === undefined && payload.tracking_code === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide at least one field to update (status or tracking_code).',
      });
    }
    if (payload.status !== undefined && !normalizeOrderStatus(payload.status)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Unsupported order status: "${payload.status}"`,
      });
    }
  });

type OrderItemQuantity = {
  productId: string;
  quantity: number;
};

function parseOrderItemsForRestock(rawItems: unknown): OrderItemQuantity[] {
  let parsed: unknown = rawItems;
  if (typeof rawItems === 'string') {
    try {
      parsed = JSON.parse(rawItems);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];

  const totals = new Map<string, number>();
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Record<string, unknown>;
    const rawId = item.product_id ?? item.productId ?? item.id;
    const rawQty = item.quantity ?? item.qty ?? 1;
    if (typeof rawId !== 'string' || !rawId.trim()) continue;
    const qty = Math.floor(Number(rawQty));
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const productId = rawId.trim();
    totals.set(productId, (totals.get(productId) ?? 0) + qty);
  }

  return Array.from(totals.entries()).map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
}

async function restoreOrderStock(
  supabase: Awaited<ReturnType<typeof requireAdmin>> extends infer R
    ? R extends { ok: true; supabase: infer S }
      ? S
      : never
    : never,
  items: OrderItemQuantity[]
): Promise<{ restored: OrderItemQuantity[]; warnings: string[] }> {
  const restored: OrderItemQuantity[] = [];
  const warnings: string[] = [];

  for (const item of items) {
    const { error: rpcError } = await supabase.rpc('increment_product_stock', {
      p_product_id: item.productId,
      p_delta: item.quantity,
    });

    if (!rpcError) {
      restored.push(item);
      continue;
    }

    const { data: product, error: readError } = await supabase
      .from('products')
      .select('id, stock')
      .eq('id', item.productId)
      .maybeSingle();

    if (readError || !product) {
      warnings.push(
        `Could not restore stock for SKU ${item.productId}: ${readError?.message ?? 'not found'}`
      );
      continue;
    }

    const nextStock = Math.max(0, Number(product.stock ?? 0) + item.quantity);
    const { error: updateError } = await supabase
      .from('products')
      .update({
        stock: nextStock,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item.productId);

    if (updateError) {
      warnings.push(
        `Stock update failed for SKU ${item.productId}: ${updateError.message}`
      );
      continue;
    }

    restored.push(item);
  }

  return { restored, warnings };
}

export async function GET(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const statusParam = normalizeOrderStatus(searchParams.get('status'));

  let query = guard.supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });

  if (statusParam) {
    query = query.eq('status', statusParam);
  }

  const { data: orders, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ orders: orders ?? [] });
}

export async function PATCH(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const rawBody = await req.json().catch(() => null);
  if (!rawBody || typeof rawBody !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = orderPatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Invalid order update payload',
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const { id, tracking_code } = parsed.data;
  const nextStatus =
    parsed.data.status !== undefined
      ? normalizeOrderStatus(parsed.data.status)
      : undefined;

  const { data: existingOrder, error: fetchError } = await guard.supabase
    .from('orders')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  if (!existingOrder) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  const previousStatus =
    normalizeOrderStatus(existingOrder.status) ?? 'pending';
  const movingToCancelled =
    nextStatus === 'cancelled' && previousStatus !== 'cancelled';

  const updateFields: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (nextStatus !== undefined) {
    updateFields.status = nextStatus;
  }

  if (tracking_code !== undefined) {
    updateFields.tracking_code =
      tracking_code === null ? null : tracking_code.trim() || null;
  }

  if (nextStatus === 'out_for_delivery' && !existingOrder.driver_tracking_token) {
    updateFields.driver_tracking_token = crypto.randomUUID();
  }

  if (nextStatus !== undefined && nextStatus !== 'out_for_delivery') {
    updateFields.driver_tracking_token = null;
    updateFields.driver_latitude = null;
    updateFields.driver_longitude = null;
    updateFields.driver_accuracy_m = null;
    updateFields.driver_location_updated_at = null;
  }

  let orderQuery = guard.supabase
    .from('orders')
    .update(updateFields)
    .eq('id', id);

  if (movingToCancelled) {
    orderQuery = orderQuery.neq('status', 'cancelled');
  }

  const { data: updatedOrder, error: updateError } = await orderQuery
    .select('*')
    .maybeSingle();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  if (!updatedOrder) {
    return NextResponse.json(
      { error: 'Order was already cancelled or updated concurrently.' },
      { status: 409 }
    );
  }

  let stockRestored: OrderItemQuantity[] = [];
  let stockWarnings: string[] = [];

  if (movingToCancelled) {
    const items = parseOrderItemsForRestock(existingOrder.items);
    if (items.length > 0) {
      const restockResult = await restoreOrderStock(guard.supabase, items);
      stockRestored = restockResult.restored;
      stockWarnings = restockResult.warnings;
    }
  }

  return NextResponse.json({
    order: updatedOrder,
    stock_restored: stockRestored,
    stock_warnings: stockWarnings,
  });
}
