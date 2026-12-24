import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/require-admin';
import { SHUBYTE_CATEGORIES } from '@/lib/categories';

const BUCKET = 'product-images';
const CATEGORY_SLUGS = SHUBYTE_CATEGORIES.map((c) => c.slug) as [string, ...string[]];

const productCreateSchema = z.object({
  title: z.string().trim().min(2, 'Title is required').max(160),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(180)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens'),
  category: z.enum(CATEGORY_SLUGS),
  subcategory: z.string().trim().max(100).nullable().optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  price_inr: z.coerce.number().finite().min(0).max(100_000_000),
  compare_at_inr: z.coerce.number().finite().min(0).max(100_000_000).nullable().optional(),
  stock: z.coerce.number().int().min(0).max(1_000_000),
  images: z.array(z.string().trim().min(1)).max(20).optional().default([]),
  attributes: z.record(z.string(), z.unknown()).optional().default({}),
  is_featured: z.boolean().optional().default(false),
  is_active: z.boolean().optional().default(true),
});

const productUpdateSchema = productCreateSchema.extend({
  id: z.string().trim().min(1, 'Product id is required'),
});

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractStoragePath(urlOrPath: string): string | null {
  const trimmed = urlOrPath.trim();
  if (!trimmed) return null;

  // Handle full Supabase public/authenticated storage URLs
  const markers = [
    `/storage/v1/object/public/${BUCKET}/`,
    `/storage/v1/object/sign/${BUCKET}/`,
    `/storage/v1/object/authenticated/${BUCKET}/`,
  ];

  for (const marker of markers) {
    const idx = trimmed.indexOf(marker);
    if (idx !== -1) {
      const rawPath = trimmed.slice(idx + marker.length).split('?')[0];
      return rawPath ? decodeURIComponent(rawPath) : null;
    }
  }

  // Handle direct bucket-relative paths if stored that way
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return trimmed.replace(/^\/+/, '');
  }

  return null;
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const rawBody = await req.json().catch(() => null);
  if (!rawBody || typeof rawBody !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const candidate = {
    ...(rawBody as Record<string, unknown>),
    slug:
      typeof (rawBody as Record<string, unknown>).slug === 'string' &&
      String((rawBody as Record<string, unknown>).slug).trim()
        ? slugify(String((rawBody as Record<string, unknown>).slug))
        : slugify(String((rawBody as Record<string, unknown>).title ?? '')),
  };

  const parsed = productCreateSchema.safeParse(candidate);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Invalid product payload',
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const input = parsed.data;

  const { data: product, error } = await guard.supabase
    .from('products')
    .insert({
      title: input.title,
      slug: input.slug,
      category: input.category,
      subcategory: input.subcategory ?? null,
      description: input.description ?? null,
      price_inr: input.price_inr,
      compare_at_inr: input.compare_at_inr ?? null,
      stock: input.stock,
      images: input.images,
      attributes: input.attributes,
      is_featured: input.is_featured,
      is_active: input.is_active,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: `A product with slug "${input.slug}" already exists.` },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ product }, { status: 201 });
}

export async function PATCH(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const rawBody = await req.json().catch(() => null);
  if (!rawBody || typeof rawBody !== 'object') {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const candidate = {
    ...(rawBody as Record<string, unknown>),
    slug: slugify(
      String(
        (rawBody as Record<string, unknown>).slug ??
          (rawBody as Record<string, unknown>).title ??
          ''
      )
    ),
  };

  const parsed = productUpdateSchema.safeParse(candidate);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Invalid product update payload',
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const { id, ...input } = parsed.data;

  const { data: product, error } = await guard.supabase
    .from('products')
    .update({
      title: input.title,
      slug: input.slug,
      category: input.category,
      subcategory: input.subcategory ?? null,
      description: input.description ?? null,
      price_inr: input.price_inr,
      compare_at_inr: input.compare_at_inr ?? null,
      stock: input.stock,
      images: input.images,
      attributes: input.attributes,
      is_featured: input.is_featured,
      is_active: input.is_active,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: `A product with slug "${input.slug}" already exists.` },
        { status: 409 }
      );
    }
    if (error.code === 'PGRST116') {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ product });
}

export async function DELETE(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: 'Missing product id' }, { status: 400 });
  }

  // 1. Fetch the SKU's images before deleting so we can clean up unreferenced files.
  const { data: existing, error: fetchError } = await guard.supabase
    .from('products')
    .select('id, images')
    .eq('id', id)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  if (!existing) {
    return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  }

  const candidatePaths = Array.from(
    new Set(
      (Array.isArray(existing.images) ? existing.images : [])
        .map((img) => (typeof img === 'string' ? extractStoragePath(img) : null))
        .filter((p): p is string => Boolean(p))
    )
  );

  // 2. Delete the product row first so active orders/foreign keys fail cleanly before storage mutation.
  const { error: deleteError } = await guard.supabase
    .from('products')
    .delete()
    .eq('id', id);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  // 3. Check remaining products for any shared references to those storage paths.
  let removedPaths: string[] = [];
  let storageWarning: string | null = null;

  if (candidatePaths.length > 0) {
    const { data: remainingRows, error: remainingError } = await guard.supabase
      .from('products')
      .select('images');

    if (remainingError) {
      storageWarning = `Deleted SKU, but skipped storage cleanup check: ${remainingError.message}`;
    } else {
      const stillReferenced = new Set<string>();
      for (const row of remainingRows ?? []) {
        const imgs = Array.isArray(row.images) ? row.images : [];
        for (const img of imgs) {
          if (typeof img === 'string') {
            const path = extractStoragePath(img);
            if (path) stillReferenced.add(path);
          }
        }
      }

      const unusedPaths = candidatePaths.filter((p) => !stillReferenced.has(p));

      if (unusedPaths.length > 0) {
        const { error: storageError } = await guard.supabase.storage
          .from(BUCKET)
          .remove(unusedPaths);

        if (storageError) {
          storageWarning = `Deleted SKU, but storage cleanup failed: ${storageError.message}`;
        } else {
          removedPaths = unusedPaths;
        }
      }
    }
  }

  return NextResponse.json({
    deleted: true,
    id,
    removed_storage_paths: removedPaths,
    warning: storageWarning,
  });
}