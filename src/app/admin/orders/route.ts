import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/require-admin';

const ALLOWED_STATUSES = new Set([
  'pending',
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
]);

export async function PATCH(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!id) {
    return NextResponse.json({ error: 'Order id is required' }, { status: 400 });
  }

  const updatePayload: Record<string, unknown> = {};

  if (body?.status !== undefined) {
    if (typeof body.status !== 'string' || !ALLOWED_STATUSES.has(body.status)) {
      return NextResponse.json({ error: 'Invalid order status' }, { status: 400 });
    }
    updatePayload.status = body.status;
  }

  if (body?.tracking_code !== undefined) {
    updatePayload.tracking_code =
      typeof body.tracking_code === 'string' && body.tracking_code.trim()
        ? body.tracking_code.trim()
        : null;
  }

  if (Object.keys(updatePayload).length === 0) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
  }

  const { data, error } = await guard.supabase
    .from('orders')
    .update(updatePayload)
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ order: data });
}