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
    <div aria-label="Loading products" role="status" className="min-h-screen bg-[#f7f6f2] px-4 pb-16 pt-5 sm:px-7 sm:pt-7">
      <div className="mx-auto max-w-[1440px]">
        <div className="flex items-center justify-between">
          <div className="h-8 w-28 animate-pulse rounded-full bg-black/10" />
          <div className="flex gap-2">
            <div className="h-10 w-16 animate-pulse rounded-full bg-black/[0.06]" />
            <div className="h-10 w-20 animate-pulse rounded-full bg-black/[0.06]" />
          </div>
        </div>

        <div className="mt-10 grid items-center gap-8 lg:mt-16 lg:grid-cols-[0.92fr_1.08fr]">
          <div className="space-y-5 py-4">
            <div className="h-8 w-48 animate-pulse rounded-full bg-violet-100" />
            <div className="space-y-3">
              <div className="h-12 w-4/5 animate-pulse rounded-xl bg-black/10 sm:h-16" />
              <div className="h-12 w-3/5 animate-pulse rounded-xl bg-black/[0.07] sm:h-16" />
            </div>
            <div className="h-4 w-full max-w-md animate-pulse rounded-full bg-black/[0.06]" />
            <div className="h-4 w-4/5 max-w-sm animate-pulse rounded-full bg-black/[0.06]" />
            <div className="flex gap-3 pt-2">
              <div className="h-12 w-40 animate-pulse rounded-full bg-black/10" />
              <div className="h-12 w-36 animate-pulse rounded-full bg-violet-100" />
            </div>
          </div>
          <div className="aspect-[1.12/0.88] animate-pulse rounded-[2rem] bg-gradient-to-br from-violet-100 via-[#e8e6df] to-lime-100 sm:rounded-[2.6rem]" />
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="overflow-hidden rounded-[1.7rem] border border-black/[0.06] bg-white p-3">
              <div className="aspect-[1.12/0.92] animate-pulse rounded-[1.3rem] bg-gradient-to-br from-[#efede7] to-[#e7e2ef]" />
              <div className="space-y-3 px-2 pb-2 pt-4">
                <div className="h-3 w-1/3 animate-pulse rounded-full bg-violet-100" />
                <div className="h-5 w-3/4 animate-pulse rounded-full bg-black/[0.08]" />
                <div className="h-4 w-1/2 animate-pulse rounded-full bg-black/[0.05]" />
              </div>
            </div>
          ))}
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
