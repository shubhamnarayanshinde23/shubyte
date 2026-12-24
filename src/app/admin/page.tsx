import { Suspense } from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import AdminDashboardClient from '@/components/AdminDashboardClient';
import type { Order, Product } from '@/lib/types';

export const metadata = {
  title: 'Admin Console · Shubyte',
  description: 'Manage products, inventory, and live order fulfillment for Shubyte.',
};

function normalizeOrderRow(row: Record<string, unknown>): Order {
  const rawAddr = row.shipping_address;
  const addrObj =
    rawAddr && typeof rawAddr === 'object'
      ? (rawAddr as Record<string, unknown>)
      : null;

  const normalized = {
    ...row,
    customer_name:
      typeof row.customer_name === 'string'
        ? row.customer_name
        : typeof addrObj?.name === 'string'
          ? addrObj.name
          : '',
    shipping_address:
      typeof rawAddr === 'string'
        ? rawAddr
        : typeof addrObj?.address === 'string'
          ? addrObj.address
          : '',
    city:
      typeof row.city === 'string'
        ? row.city
        : typeof addrObj?.city === 'string'
          ? addrObj.city
          : '',
    pincode:
      typeof row.pincode === 'string' || typeof row.pincode === 'number'
        ? String(row.pincode)
        : typeof addrObj?.pincode === 'string' || typeof addrObj?.pincode === 'number'
          ? String(addrObj.pincode)
          : '',
  };

  return normalized as unknown as Order;
}

async function AdminGuardAndContent() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login?next=/admin');
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError || profile?.role !== 'admin') {
    redirect('/?error=forbidden');
  }

  const [{ data: products }, { data: orders }] = await Promise.all([
    supabase.from('products').select('*').order('created_at', { ascending: false }),
    supabase.from('orders').select('*').order('created_at', { ascending: false }),
  ]);

  const normalizedOrders = (orders ?? []).map((row) =>
    normalizeOrderRow((row ?? {}) as Record<string, unknown>)
  );

  return (
    <AdminDashboardClient
      initialProducts={(products ?? []) as Product[]}
      initialOrders={normalizedOrders}
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-zinc-950 font-mono text-xs text-zinc-400">
          Verifying admin session...
        </div>
      }
    >
      <AdminGuardAndContent />
    </Suspense>
  );
}