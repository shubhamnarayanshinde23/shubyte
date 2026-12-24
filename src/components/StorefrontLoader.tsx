import { createClient } from '@/lib/supabase/server';
import StorefrontClient from './StorefrontClient';
import type { Product } from '@/lib/types';
import { FALLBACK_PRODUCTS } from '@/lib/fallback-products';
// Keep your FALLBACK_PRODUCTS array here or in src/lib/fallback-products.ts

export default async function StorefrontLoader() {
  const supabase = await createClient();
  const { data } = await supabase
    .from('products')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  const products = data && data.length > 0 ? (data as Product[]) : FALLBACK_PRODUCTS;

  return <StorefrontClient initialProducts={products} />;
}