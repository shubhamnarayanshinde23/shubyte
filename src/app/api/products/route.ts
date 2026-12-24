import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { FALLBACK_PRODUCTS } from '@/lib/fallback-products';
import type { Product } from '@/lib/types';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get('category');
  const featured = searchParams.get('featured') === 'true';
  const q = searchParams.get('q')?.trim().toLowerCase() ?? '';

  let products: Product[] = [];

  try {
    const supabase = await createClient();
    let query = supabase
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (category && category !== 'all') {
      query = query.eq('category', category);
    }
    if (featured) {
      query = query.eq('is_featured', true);
    }

    const { data, error } = await query;
    if (!error && data) {
      products = data as Product[];
    }
  } catch {
    // Fallback below when Supabase is unreachable
  }

  if (products.length === 0) {
    products = FALLBACK_PRODUCTS.filter((p) => {
      if (!p.is_active) return false;
      if (category && category !== 'all' && p.category !== category) return false;
      if (featured && !p.is_featured) return false;
      return true;
    });
  }

  if (q) {
    products = products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.subcategory?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({ products });
}