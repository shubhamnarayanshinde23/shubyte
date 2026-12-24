import { Suspense } from 'react';
import { connection } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import StorefrontClient from '@/components/StorefrontClient';
import { FALLBACK_PRODUCTS } from '@/lib/fallback-products';
import type { Product } from '@/lib/types';

async function StorefrontCatalog() {
  await connection();

  let products: Product[] = FALLBACK_PRODUCTS;

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (!error && data && data.length > 0) {
      products = data as Product[];
    }
  } catch {
    // Fall back to mock catalog when env vars or Supabase rows are not ready yet.
  }

  return <StorefrontClient initialProducts={products} />;
}

function StorefrontSkeleton() {
  return (
    <div className="min-h-screen bg-zinc-950 px-6 py-24 text-zinc-100">
      <div className="mx-auto max-w-7xl space-y-10 animate-pulse">
        <div className="mx-auto h-14 w-80 rounded-2xl bg-zinc-900" />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <div className="h-80 rounded-2xl bg-zinc-900" />
          <div className="h-80 rounded-2xl bg-zinc-900" />
          <div className="h-80 rounded-2xl bg-zinc-900" />
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<StorefrontSkeleton />}>
      <StorefrontCatalog />
    </Suspense>
  );
}