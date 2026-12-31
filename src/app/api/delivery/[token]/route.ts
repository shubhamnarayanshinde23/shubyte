import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createServiceClient } from '@/lib/supabase/service';

type RouteContext = { params: Promise<{ token: string }> };

const locationSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  accuracy: z.number().finite().min(0).max(100_000).optional(),
});

function noStore(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store, private' },
  });
}

function invalidToken() {
  return noStore({ error: 'This delivery sharing link is no longer active.' }, 404);
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { token } = await params;
  if (!token || token.length > 100) return invalidToken();

  try {
    const supabase = createServiceClient();
    const { data: order, error } = await supabase
      .from('orders')
      .select('order_code, status, driver_latitude, driver_longitude, driver_accuracy_m, driver_location_updated_at')
      .eq('driver_tracking_token', token)
      .maybeSingle();

    if (error) return noStore({ error: 'Could not load this delivery.' }, 500);
    if (!order) return invalidToken();

    return noStore({
      order_code: order.order_code,
      status: order.status,
      latitude: order.driver_latitude,
      longitude: order.driver_longitude,
      accuracy: order.driver_accuracy_m,
      updated_at: order.driver_location_updated_at,
    });
  } catch {
    return noStore({ error: 'Delivery location service is unavailable.' }, 503);
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  const { token } = await params;
  if (!token || token.length > 100) return invalidToken();

  const body = await request.json().catch(() => null);
  const parsed = locationSchema.safeParse(body);
  if (!parsed.success) return noStore({ error: 'Invalid location update.' }, 400);

  try {
    const supabase = createServiceClient();
    const { data: activeOrder, error: activeError } = await supabase
      .from('orders')
      .select('id, driver_location_updated_at')
      .eq('driver_tracking_token', token)
      .eq('status', 'out_for_delivery')
      .maybeSingle();

    if (activeError) return noStore({ error: 'Could not verify this delivery.' }, 500);
    if (!activeOrder) return noStore({ error: 'This delivery is no longer out for delivery.' }, 410);

    const previousUpdate = activeOrder.driver_location_updated_at
      ? new Date(activeOrder.driver_location_updated_at).getTime()
      : 0;
    if (previousUpdate > 0 && Date.now() - previousUpdate < 10_000) {
      return noStore({ error: 'Please wait before sending another location update.' }, 429);
    }

    const updatedAt = new Date().toISOString();
    const { data: order, error } = await supabase
      .from('orders')
      .update({
        driver_latitude: parsed.data.latitude,
        driver_longitude: parsed.data.longitude,
        driver_accuracy_m: parsed.data.accuracy ?? null,
        driver_location_updated_at: updatedAt,
        updated_at: updatedAt,
      })
      .eq('driver_tracking_token', token)
      .eq('status', 'out_for_delivery')
      .select('driver_location_updated_at')
      .maybeSingle();

    if (error) return noStore({ error: 'Could not save this location.' }, 500);
    if (!order) return noStore({ error: 'This delivery is no longer out for delivery.' }, 410);

    return noStore({ ok: true, updated_at: order.driver_location_updated_at });
  } catch {
    return noStore({ error: 'Delivery location service is unavailable.' }, 503);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { token } = await params;
  if (!token || token.length > 100) return invalidToken();

  try {
    const supabase = createServiceClient();
    const { data: order, error } = await supabase
      .from('orders')
      .update({
        driver_tracking_token: null,
        driver_latitude: null,
        driver_longitude: null,
        driver_accuracy_m: null,
        driver_location_updated_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('driver_tracking_token', token)
      .eq('status', 'out_for_delivery')
      .select('id')
      .maybeSingle();

    if (error) return noStore({ error: 'Could not stop location sharing.' }, 500);
    if (!order) return invalidToken();
    return noStore({ ok: true });
  } catch {
    return noStore({ error: 'Delivery location service is unavailable.' }, 503);
  }
}
