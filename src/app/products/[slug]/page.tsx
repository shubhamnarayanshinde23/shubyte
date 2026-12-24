import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { FALLBACK_PRODUCTS } from '@/lib/fallback-products';
import ProductDetailClient from '@/components/ProductDetailClient';
import type { Product } from '@/lib/types';

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function ProductLoader({ slug }: { slug: string }) {
  await connection();

  let product: Product | null = null;
  let relatedProducts: Product[] = [];

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle();

    if (!error && data) {
      product = data as Product;
    }

    if (product) {
      const { data: siblings, error: siblingsError } = await supabase
        .from('products')
        .select('*')
        .eq('category', product.category)
        .eq('is_active', true)
        .neq('id', product.id)
        .order('is_featured', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(3);

      if (!siblingsError && siblings) {
        relatedProducts = siblings as Product[];
      }
    }
  } catch {
    // Fall back to mock catalog when Supabase is unreachable or unconfigured.
  }

  if (!product) {
    product =
      FALLBACK_PRODUCTS.find((item) => item.slug === slug && item.is_active) ?? null;
  }

  if (!product) {
    notFound();
  }

  if (relatedProducts.length === 0) {
    const seenIds = new Set<string>([product.id]);
    relatedProducts = FALLBACK_PRODUCTS.filter((item) => {
      if (!item.is_active || item.category !== product!.category || seenIds.has(item.id)) {
        return false;
      }
      seenIds.add(item.id);
      return true;
    }).slice(0, 3);
  }

  return <ProductDetailClient product={product} relatedProducts={relatedProducts} />;
}

async function ProductDetailBoundary({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ProductLoader slug={slug} />;
}

function ProductSkeleton() {
  return (
    <div className="min-h-screen bg-zinc-950 px-6 py-16 text-zinc-100">
      <div className="mx-auto grid max-w-6xl gap-10 animate-pulse lg:grid-cols-2">
        <div className="aspect-square rounded-3xl bg-zinc-900" />
        <div className="space-y-4">
          <div className="h-5 w-28 rounded-full bg-zinc-900" />
          <div className="h-10 w-3/4 rounded-xl bg-zinc-900" />
          <div className="h-8 w-40 rounded-xl bg-zinc-900" />
          <div className="h-28 rounded-2xl bg-zinc-900" />
        </div>
      </div>
    </div>
  );
}

export default function ProductDetailPage({ params }: PageProps) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductDetailBoundary params={params} />
    </Suspense>
  );
}