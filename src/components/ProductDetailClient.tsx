'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Check,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Sparkles,
  User,
  Zap,
  X,
  ZoomIn,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { FALLBACK_PRODUCTS } from '@/lib/fallback-products';
import SiteFooter from '@/components/SiteFooter';
import type { OrderItem, Product } from '@/lib/types';

interface Props {
  product: Product;
  relatedProducts?: Product[];
}

type CartLine = OrderItem & {
  variant_key?: string;
  selected_size?: string | null;
  selected_color?: string | null;
};

const CART_STORAGE_KEY = 'shubyte_cart_v1';
const OPEN_CHECKOUT_KEY = 'shubyte_open_checkout_v1';

const COLOR_SWATCH_MAP: Record<string, string> = {
  black: '#18181b',
  obsidian: '#09090b',
  charcoal: '#27272a',
  white: '#f4f4f5',
  silver: '#cbd5e1',
  titanium: '#94a3b8',
  slate: '#475569',
  indigo: '#6366f1',
  navy: '#1e3a8a',
  blue: '#3b82f6',
  emerald: '#10b981',
  green: '#22c55e',
  red: '#ef4444',
  crimson: '#e11d48',
  amber: '#f59e0b',
  gold: '#eab308',
  beige: '#d6c7b2',
};

function readCart(): CartLine[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as CartLine[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCart(items: CartLine[]) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent('shubyte:cart-updated', { detail: items }));
}

function parseOptionList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw
      .split(/[,|/]/g)
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

function buildVariantKey(productId: string, size: string | null, color: string | null) {
  return `${productId}::${size ?? 'default'}::${color ?? 'default'}`;
}

function resolveSwatchColor(label: string): string | null {
  const key = label.trim().toLowerCase();
  if (COLOR_SWATCH_MAP[key]) return COLOR_SWATCH_MAP[key];
  for (const [token, hex] of Object.entries(COLOR_SWATCH_MAP)) {
    if (key.includes(token)) return hex;
  }
  return null;
}

function formatAttributeValue(value: unknown): string {
  if (Array.isArray(value)) return value.map((v) => String(v)).join(', ');
  if (value !== null && typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export default function ProductDetailClient({ product, relatedProducts }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const images = useMemo(
    () => (Array.isArray(product.images) ? product.images.filter(Boolean) : []),
    [product.images]
  );

  const attrs = useMemo(
    () => (product.attributes as Record<string, unknown> | null | undefined) ?? {},
    [product.attributes]
  );

  const sizeOptions = useMemo(() => {
    const raw = attrs.sizes ?? attrs.size ?? attrs.available_sizes;
    return Array.from(new Set(parseOptionList(raw)));
  }, [attrs]);

  const colorOptions = useMemo(() => {
    const raw = attrs.colors ?? attrs.color ?? attrs.colours ?? attrs.colour ?? attrs.finish;
    return Array.from(new Set(parseOptionList(raw)));
  }, [attrs]);

  const [selectedSize, setSelectedSize] = useState<string | null>(sizeOptions[0] ?? null);
  const [selectedColor, setSelectedColor] = useState<string | null>(colorOptions[0] ?? null);

  const activeSelectedSize = sizeOptions.includes(selectedSize ?? '')
    ? selectedSize
    : sizeOptions[0] ?? null;
  const activeSelectedColor = colorOptions.includes(selectedColor ?? '')
    ? selectedColor
    : colorOptions[0] ?? null;

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [imageZoomOpen, setImageZoomOpen] = useState(false);
  const [imageZoomScale, setImageZoomScale] = useState(1);
  const touchStartRef = useRef<{ x: number; distance: number; scale: number } | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [buyingNow, setBuyingNow] = useState(false);
  const [cartItems, setCartItems] = useState<CartLine[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setCartItems(readCart()), 0);

    const handleCartUpdated = (event: Event) => {
      const custom = event as CustomEvent<CartLine[]>;
      if (Array.isArray(custom.detail)) {
        setCartItems(custom.detail);
      } else {
        setCartItems(readCart());
      }
    };

    window.addEventListener('shubyte:cart-updated', handleCartUpdated);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('shubyte:cart-updated', handleCartUpdated);
    };
  }, []);

  useEffect(() => {
    let active = true;

    const refreshRole = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      if (!user) {
        setIsSignedIn(false);
        setIsAdmin(false);
        return;
      }

      setIsSignedIn(true);

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      if (active) {
        setIsAdmin(profile?.role === 'admin');
      }
    };

    refreshRole();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      refreshRole();
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    if (!imageZoomOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setImageZoomOpen(false);
      if (event.key === 'ArrowLeft') {
        setImageZoomScale(1);
        setActiveImageIdx((index) => (index - 1 + images.length) % images.length);
      }
      if (event.key === 'ArrowRight') {
        setImageZoomScale(1);
        setActiveImageIdx((index) => (index + 1) % images.length);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [imageZoomOpen, images.length]);

  const relatedItems = useMemo(() => {
    const pool =
      relatedProducts && relatedProducts.length > 0
        ? relatedProducts
        : FALLBACK_PRODUCTS;

    return pool
      .filter(
        (item) =>
          item.id !== product.id &&
          item.is_active &&
          item.category === product.category
      )
      .slice(0, 3);
  }, [relatedProducts, product.id, product.category]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const activeVariantKey = buildVariantKey(product.id, activeSelectedSize, activeSelectedColor);

  const matchingCartLine = useMemo(
    () =>
      cartItems.find(
        (item) =>
          (item.variant_key ??
            buildVariantKey(
              item.product_id,
              item.selected_size ?? null,
              item.selected_color ?? null
            )) === activeVariantKey
      ),
    [cartItems, activeVariantKey]
  );

  const qtyInBagForVariant = matchingCartLine?.quantity ?? 0;

  const maxQty = Math.max(1, product.stock);
  const outOfStock = product.stock <= 0;

  const discountPct =
    product.compare_at_inr && product.compare_at_inr > product.price_inr
      ? Math.round(
          ((product.compare_at_inr - product.price_inr) /
            product.compare_at_inr) *
            100
        )
      : null;

  const attributeEntries = Object.entries(attrs).filter(
    ([key, val]) =>
      !['sizes', 'size', 'available_sizes', 'colors', 'color', 'colours', 'colour'].includes(
        key.toLowerCase()
      ) &&
      val !== null &&
      val !== undefined &&
      String(val).trim() !== ''
  );

  const lineTotalInr = product.price_inr * quantity;

  const variantSuffix = [activeSelectedSize, activeSelectedColor].filter(Boolean).join(' · ');
  const displayTitle = variantSuffix ? `${product.title} (${variantSuffix})` : product.title;

  const upsertCartWithSelection = (mode: 'add' | 'set'): CartLine[] => {
    const current = [...readCart()];
    const existingIdx = current.findIndex(
      (item) =>
        (item.variant_key ??
          buildVariantKey(
            item.product_id,
            item.selected_size ?? null,
            item.selected_color ?? null
          )) === activeVariantKey
    );

    const nextLine: CartLine = {
      product_id: product.id,
      title: displayTitle,
      price_inr: product.price_inr,
      quantity:
        existingIdx >= 0 && mode === 'add'
          ? Math.min(maxQty, current[existingIdx].quantity + quantity)
          : Math.min(maxQty, quantity),
      image: images[activeImageIdx] ?? images[0],
      variant_key: activeVariantKey,
      selected_size: activeSelectedSize,
      selected_color: activeSelectedColor,
    };

    if (existingIdx >= 0) {
      current[existingIdx] = nextLine;
    } else {
      current.push(nextLine);
    }

    writeCart(current);
    setCartItems(current);
    return current;
  };

  const handleAddOrUpdateBag = () => {
    if (outOfStock) return;
    upsertCartWithSelection(qtyInBagForVariant > 0 ? 'set' : 'add');
    setAddedFeedback(true);
    setCartOpen(true);
    setTimeout(() => setAddedFeedback(false), 1800);
  };

  const removeCartLine = (variantKey: string) => {
    const next = cartItems.filter(
      (item) =>
        (item.variant_key ??
          buildVariantKey(
            item.product_id,
            item.selected_size ?? null,
            item.selected_color ?? null
          )) !== variantKey
    );
    writeCart(next);
    setCartItems(next);
  };

  const updateCartLineQuantity = (variantKey: string, delta: number) => {
    const next = cartItems
      .map((item) => {
        const key = item.variant_key ?? buildVariantKey(
          item.product_id,
          item.selected_size ?? null,
          item.selected_color ?? null
        );
        if (key !== variantKey) return item;
        return { ...item, quantity: Math.min(Math.max(0, item.quantity + delta), maxQtyFor(item.product_id)) };
      })
      .filter((item) => item.quantity > 0);
    writeCart(next);
    setCartItems(next);
  };

  const maxQtyFor = (productId: string) =>
    productId === product.id ? Math.max(1, product.stock) : Number.MAX_SAFE_INTEGER;

  const handleBuyNow = () => {
    if (outOfStock || buyingNow) return;
    setBuyingNow(true);
    upsertCartWithSelection('set');
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(OPEN_CHECKOUT_KEY, '1');
    }
    router.push('/?checkout=1');
  };

  const bagCtaLabel = outOfStock
    ? 'Sold Out'
    : addedFeedback
      ? qtyInBagForVariant > 0
        ? 'Bag Updated'
        : 'Added to Bag'
      : qtyInBagForVariant > 0
        ? quantity === qtyInBagForVariant
          ? `In Bag (${qtyInBagForVariant})`
          : `Update Bag · ${quantity}`
        : 'Add to Bag';

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#f4f3ef] text-[#171817] selection:bg-violet-200 selection:text-violet-950">
      {/* Ambient Radial Mesh */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-[480px] bg-[radial-gradient(ellipse_65%_50%_at_50%_-10%,rgba(139,92,246,0.13),rgba(190,242,100,0.08)_45%,transparent_75%)]"
      />

      {/* Sticky Glass Header */}
      <header className="sticky top-0 z-30 border-b border-black/[0.07] bg-[#f4f3ef]/85 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3.5 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link href="/" className="flex shrink-0 items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-[1rem] bg-[#171817] text-lime-300 shadow-lg shadow-black/10">
                <Zap className="h-4 w-4 fill-current" />
              </span>
              <span className="text-lg font-black tracking-[-0.06em]">
                shu<span className="text-violet-700">byte</span><span className="text-lime-600">.</span>
              </span>
            </Link>
            <span className="hidden text-black/20 sm:inline">/</span>
            <Link
              href="/"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/70 px-2.5 py-1.5 text-xs font-bold text-black/60 transition hover:border-violet-300 hover:bg-white hover:text-violet-800 sm:px-3.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Catalog</span>
            </Link>
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Link
              href="/orders"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/70 px-2 py-1.5 text-xs font-bold text-black/60 transition hover:border-violet-300 hover:bg-white hover:text-violet-800 sm:px-3.5"
            >
              <Package className="h-3.5 w-3.5 text-violet-700" />
              <span className="hidden sm:inline">My Orders</span>
            </Link>
            <Link
              href={isSignedIn ? '/profile' : '/login?next=/profile'}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/70 px-2 py-1.5 text-xs font-bold text-black/60 transition hover:border-violet-300 hover:bg-white hover:text-violet-800 sm:px-3.5"
            >
              <User className="h-3.5 w-3.5 text-violet-700" />
              <span className="hidden sm:inline">{isSignedIn ? 'Profile' : 'Sign In'}</span>
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                className="rounded-full border border-violet-200 bg-violet-50 px-3.5 py-1.5 text-xs font-bold text-violet-800 transition hover:border-violet-300 hover:bg-violet-100"
              >
                Admin
              </Link>
            )}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#171817] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-violet-700 sm:gap-2 sm:px-3.5"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Bag</span>
              <span className="rounded-full bg-lime-300 px-1.5 py-0.5 font-mono text-[10px] text-[#171817] tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-4 py-6 pb-20 sm:px-6 sm:py-9 lg:px-8">
        <div className="grid gap-7 lg:grid-cols-12 lg:items-start lg:gap-9">
          {/* Image Gallery */}
          <section className="space-y-4 lg:col-span-6">
            <div className="group relative aspect-[4/3] overflow-hidden rounded-[2rem] border border-black/[0.07] bg-gradient-to-br from-white via-[#eeece7] to-violet-100/70 shadow-[0_28px_70px_-45px_rgba(23,24,23,0.35)]">
              {images[activeImageIdx] ? (
                <button
                  type="button"
                  onClick={() => {
                    setImageZoomScale(1);
                    setImageZoomOpen(true);
                  }}
                  aria-label={`View ${product.title} image ${activeImageIdx + 1} full screen`}
                  className="absolute inset-0 h-full w-full cursor-zoom-in"
                >
                  <img
                    src={images[activeImageIdx]}
                    alt={`${product.title} — view ${activeImageIdx + 1}`}
                    className="h-full w-full object-contain p-4 transition duration-500 group-hover:scale-[1.025] sm:p-7"
                  />
                </button>
              ) : (
                <div className="flex h-full w-full items-center justify-center text-sm font-medium text-black/35">
                  No product image available
                </div>
              )}

              <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
                {product.is_featured && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-white/90 px-3 py-1.5 text-[11px] font-bold text-violet-800 shadow-sm backdrop-blur">
                    <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                    Spotlight
                  </span>
                )}
                {discountPct && (
                  <span className="rounded-full bg-lime-300 px-2.5 py-1 font-mono text-[11px] font-black text-[#171817] tabular-nums">
                    -{discountPct}%
                  </span>
                )}
              </div>

              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-[11px] text-black/60">
                <span className="max-w-[48%] truncate rounded-full border border-black/[0.07] bg-white/90 px-3 py-1.5 font-mono shadow-sm backdrop-blur">
                  {product.slug}
                </span>
                <span className="mr-auto ml-2 inline-flex items-center gap-1 rounded-full border border-black/[0.07] bg-white/90 px-2.5 py-1.5 shadow-sm backdrop-blur">
                  <ZoomIn className="h-3.5 w-3.5 text-violet-700" />
                  <span className="hidden sm:inline">Tap to zoom</span>
                </span>
                {images.length > 0 && (
                  <span className="rounded-full border border-black/[0.07] bg-white/90 px-2.5 py-1.5 font-mono shadow-sm tabular-nums backdrop-blur">
                    {activeImageIdx + 1} / {images.length}
                  </span>
                )}
              </div>
            </div>

            {images.length > 1 && (
              <div className="-mx-6 snap-x snap-mandatory overflow-x-auto overscroll-x-contain px-6 [scrollbar-width:thin] touch-pan-x sm:mx-0 sm:px-0">
                <div className="flex w-max flex-nowrap gap-3 pb-1">
                {images.map((url, idx) => {
                  const selected = idx === activeImageIdx;
                  return (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setActiveImageIdx(idx)}
                      aria-label={`Select image ${idx + 1}`}
                      className={`h-20 w-20 shrink-0 snap-start overflow-hidden rounded-2xl border transition ${
                        selected
                          ? 'border-violet-500 ring-2 ring-violet-500/20'
                          : 'border-black/[0.08] opacity-65 hover:border-violet-300 hover:opacity-100'
                      }`}
                    >
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    </button>
                  );
                })}
                </div>
              </div>
            )}
          </section>

          {/* Product Info, Variants & Actions */}
          <section className="space-y-5 lg:col-span-6">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5 font-bold capitalize text-violet-800">
                {product.category}
              </span>
              {product.subcategory && (
                <span className="rounded-full border border-black/[0.08] bg-white/75 px-3 py-1.5 font-semibold text-black/55">
                  {product.subcategory}
                </span>
              )}
              <span
                className={`rounded-full border px-3 py-1 font-mono text-[11px] font-medium tabular-nums ${
                  outOfStock
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}
              >
                {outOfStock ? 'OUT OF STOCK' : `${product.stock} UNITS READY`}
              </span>
            </div>

            <div>
              <h1 className="text-3xl font-black leading-[1.05] tracking-[-0.055em] text-[#171817] sm:text-5xl">
                {product.title}
              </h1>

              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-4 rounded-[1.5rem] border border-black/[0.07] bg-white/90 px-5 py-4 shadow-[0_14px_40px_-32px_rgba(23,24,23,0.45)]">
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="font-mono text-3xl font-black tracking-tight text-[#171817] tabular-nums">
                    ₹{product.price_inr.toLocaleString('en-IN')}
                  </span>
                  {product.compare_at_inr && product.compare_at_inr > product.price_inr && (
                    <span className="font-mono text-sm font-medium text-black/35 line-through tabular-nums">
                      ₹{product.compare_at_inr.toLocaleString('en-IN')}
                    </span>
                  )}
                  {discountPct && (
                    <span className="rounded-full bg-lime-100 px-2.5 py-1 font-mono text-xs font-bold text-lime-900 tabular-nums">
                      Save {discountPct}%
                    </span>
                  )}
                </div>

                <div className="text-right">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-black/35">
                    Selection Total
                  </div>
                  <div className="font-mono text-sm font-bold text-violet-700 tabular-nums">
                    ₹{lineTotalInr.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>

            {product.description && (
              <p className="max-w-2xl text-sm leading-7 text-black/60 sm:text-base">
                {product.description}
              </p>
            )}

            {/* Color & Size Variant Selectors */}
            {(colorOptions.length > 0 || sizeOptions.length > 0) && (
              <div className="space-y-4 rounded-[1.6rem] border border-black/[0.07] bg-white/80 p-5 shadow-sm">
                {colorOptions.length > 0 && (
                  <div>
                    <div className="mb-2.5 flex items-center justify-between text-xs">
                      <span className="font-bold text-black/45">Color</span>
                      <span className="font-mono font-semibold text-black/80">{activeSelectedColor}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {colorOptions.map((color) => {
                        const active = activeSelectedColor === color;
                        const swatch = resolveSwatchColor(color);
                        return (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setSelectedColor(color)}
                            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                              active
                                ? 'border-violet-500 bg-violet-50 text-violet-800 ring-1 ring-violet-500/20'
                                : 'border-black/[0.08] bg-[#f7f6f2] text-black/60 hover:border-violet-300 hover:text-violet-800'
                            }`}
                          >
                            {swatch && (
                              <span
                                className="h-3.5 w-3.5 rounded-full border border-white/25"
                                style={{ backgroundColor: swatch }}
                              />
                            )}
                            {color}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {sizeOptions.length > 0 && (
                  <div>
                    <div className="mb-2.5 flex items-center justify-between text-xs">
                      <span className="font-bold text-black/45">Size</span>
                      <span className="font-mono font-semibold text-black/80">{activeSelectedSize}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {sizeOptions.map((size) => {
                        const active = activeSelectedSize === size;
                        return (
                          <button
                            key={size}
                            type="button"
                            onClick={() => setSelectedSize(size)}
                            className={`min-w-[3.25rem] rounded-xl border px-3.5 py-2 font-mono text-xs font-semibold transition ${
                              active
                                ? 'border-violet-500 bg-violet-50 text-violet-800 ring-1 ring-violet-500/20'
                                : 'border-black/[0.08] bg-[#f7f6f2] text-black/60 hover:border-violet-300 hover:text-violet-800'
                            }`}
                          >
                            {size}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quantity + Cart-Aware Bag CTA + Direct Buy Now */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center rounded-2xl border border-black/[0.08] bg-white p-1 shadow-sm">
                  <button
                    type="button"
                    disabled={outOfStock || quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-black/60 transition hover:bg-violet-50 hover:text-violet-700 disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-11 text-center font-mono text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={outOfStock || quantity >= maxQty}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    aria-label="Increase quantity"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-black/60 transition hover:bg-violet-50 hover:text-violet-700 disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={handleAddOrUpdateBag}
                  className={`inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border px-5 py-3.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    qtyInBagForVariant > 0
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-black/[0.08] bg-white text-[#171817] hover:border-violet-300 hover:bg-violet-50'
                  }`}
                >
                  {addedFeedback || qtyInBagForVariant > 0 ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <ShoppingBag className="h-4 w-4" />
                  )}
                  {bagCtaLabel}
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock || buyingNow}
                onClick={handleBuyNow}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#171817] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-black/10 transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Zap className="h-4 w-4" />
                {outOfStock
                  ? 'Sold Out'
                  : buyingNow
                    ? 'Opening Checkout...'
                    : `Buy Now · ₹${lineTotalInr.toLocaleString('en-IN')}`}
              </button>

              {qtyInBagForVariant > 0 && (
                <div className="flex items-center justify-between px-1 text-xs text-black/45">
                  <span>
                    {qtyInBagForVariant} already in bag
                    {variantSuffix ? ` for ${variantSuffix}` : ''}.
                  </span>
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    className="font-bold text-violet-700 hover:underline"
                  >
                    Review Bag &amp; Checkout →
                  </button>
                </div>
              )}
            </div>

            {attributeEntries.length > 0 && (
              <div className="rounded-[1.6rem] border border-black/[0.07] bg-white/80 p-5 shadow-sm">
                <h2 className="mb-3.5 text-xs font-black uppercase tracking-[0.16em] text-black/40">
                  Product details
                </h2>
                <dl className="grid gap-3 sm:grid-cols-2">
                  {attributeEntries.map(([key, value]) => (
                    <div
                      key={key}
                      className="rounded-2xl border border-black/[0.06] bg-[#f7f6f2] px-4 py-3"
                    >
                      <dt className="font-mono text-[10px] font-semibold uppercase tracking-wider text-black/40">
                        {key.replace(/_/g, ' ')}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-black/80">
                        {formatAttributeValue(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

          </section>
        </div>

        {/* Related Products by Category */}
        {relatedItems.length > 0 && (
          <section className="mt-16 border-t border-black/[0.08] pt-10 sm:pt-12">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-violet-700">
                  More in {product.category}
                </p>
                <h2 className="mt-1 text-3xl font-black tracking-[-0.05em] text-[#171817]">
                  Related products
                </h2>
              </div>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/70 px-4 py-2 text-xs font-bold text-black/55 transition hover:border-violet-300 hover:bg-white hover:text-violet-800"
              >
                Browse full catalog
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
              {relatedItems.map((item) => {
                const thumb = item.images?.[0];
                const itemDiscount =
                  item.compare_at_inr && item.compare_at_inr > item.price_inr
                    ? Math.round(
                        ((item.compare_at_inr - item.price_inr) /
                          item.compare_at_inr) *
                          100
                      )
                    : null;

                return (
                  <Link
                    key={item.id}
                    href={`/products/${item.slug}`}
                    className="group flex flex-col justify-between overflow-hidden rounded-[1.7rem] border border-black/[0.07] bg-white shadow-[0_12px_35px_-30px_rgba(23,24,23,0.4)] transition duration-300 hover:-translate-y-1 hover:border-violet-200 hover:shadow-xl hover:shadow-violet-900/[0.07]"
                  >
                    <div>
                      <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-[#efede7] to-[#e7e2ef]">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={item.title}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-black/30">
                            No image
                          </div>
                        )}
                        <div className="absolute left-3.5 top-3.5 flex items-center gap-1.5">
                          {itemDiscount && (
                            <span className="rounded-full bg-lime-300 px-2.5 py-1 font-mono text-[11px] font-black text-[#171817] tabular-nums">
                              -{itemDiscount}%
                            </span>
                          )}
                          {item.is_featured && (
                            <span className="rounded-full border border-violet-200 bg-white/90 px-2.5 py-1 text-[11px] font-bold text-violet-800 shadow-sm backdrop-blur">
                              Featured
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-5 pb-2">
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-black/40">
                          <span>{item.subcategory || item.category}</span>
                          <span className="font-mono text-black/40 tabular-nums">
                            {item.stock > 0 ? `${item.stock} left` : 'Sold out'}
                          </span>
                        </div>
                        <h3 className="mt-1.5 line-clamp-1 text-base font-black text-[#171817] group-hover:text-violet-800">
                          {item.title}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-black/[0.06] px-5 py-3.5">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-base font-bold text-white tabular-nums">
                          ₹{item.price_inr.toLocaleString('en-IN')}
                        </span>
                        {item.compare_at_inr && item.compare_at_inr > item.price_inr && (
                          <span className="font-mono text-xs text-black/35 line-through tabular-nums">
                            ₹{item.compare_at_inr.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-violet-700 group-hover:text-violet-900">
                        View
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {imageZoomOpen && images[activeImageIdx] && (
        <div
          className="fixed inset-0 z-[70] flex touch-none items-center justify-center overflow-hidden bg-black/95 p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={`${product.title} image viewer`}
          onClick={(event) => {
            if (event.target === event.currentTarget) setImageZoomOpen(false);
          }}
          onTouchStart={(event) => {
            const first = event.touches[0];
            const distance = event.touches.length > 1
              ? Math.hypot(
                  event.touches[0].clientX - event.touches[1].clientX,
                  event.touches[0].clientY - event.touches[1].clientY
                )
              : 0;
            touchStartRef.current = { x: first.clientX, distance, scale: imageZoomScale };
          }}
          onTouchMove={(event) => {
            const start = touchStartRef.current;
            if (!start || event.touches.length < 2 || start.distance === 0) return;
            event.preventDefault();
            const distance = Math.hypot(
              event.touches[0].clientX - event.touches[1].clientX,
              event.touches[0].clientY - event.touches[1].clientY
            );
            setImageZoomScale(Math.min(4, Math.max(1, start.scale * distance / start.distance)));
          }}
          onTouchEnd={(event) => {
            const start = touchStartRef.current;
            touchStartRef.current = null;
            if (!start || start.distance > 0 || imageZoomScale > 1.05 || !event.changedTouches[0]) return;
            const deltaX = event.changedTouches[0].clientX - start.x;
            if (Math.abs(deltaX) < 45 || images.length < 2) return;
            setImageZoomScale(1);
            setActiveImageIdx((index) =>
              deltaX < 0 ? (index + 1) % images.length : (index - 1 + images.length) % images.length
            );
          }}
        >
          <button
            type="button"
            aria-label="Close image viewer"
            onClick={() => setImageZoomOpen(false)}
            className="absolute right-4 top-4 z-10 rounded-full border border-white/15 bg-zinc-900/80 p-3 text-white hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={images[activeImageIdx]}
            alt={`${product.title} — full screen view ${activeImageIdx + 1}`}
            draggable={false}
            className="max-h-full max-w-full select-none object-contain transition-transform duration-100"
            style={{ transform: `scale(${imageZoomScale})` }}
            onClick={(event) => event.stopPropagation()}
          />
          {images.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous image"
                onClick={(event) => {
                  event.stopPropagation();
                  setImageZoomScale(1);
                  setActiveImageIdx((index) => (index - 1 + images.length) % images.length);
                }}
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-zinc-900/80 p-3 text-white hover:bg-zinc-800 sm:left-6"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={(event) => {
                  event.stopPropagation();
                  setImageZoomScale(1);
                  setActiveImageIdx((index) => (index + 1) % images.length);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-zinc-900/80 p-3 text-white hover:bg-zinc-800 sm:right-6"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-900/85 p-1.5 text-xs text-white">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setImageZoomScale((scale) => Math.max(1, scale - 0.5))}
              className="rounded-full px-2.5 py-1 hover:bg-white/10"
            >
              −
            </button>
            <span className="min-w-12 text-center tabular-nums">
              {images.length > 1 ? `${activeImageIdx + 1} / ${images.length} · ` : ''}{Math.round(imageZoomScale * 100)}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setImageZoomScale((scale) => Math.min(4, scale + 0.5))}
              className="rounded-full px-2.5 py-1 hover:bg-white/10"
            >
              +
            </button>
          </div>
        </div>
      )}

      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
          onClick={() => setCartOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-cart-title"
            className="flex h-full w-full max-w-md flex-col border-l border-black/[0.08] bg-[#f7f6f2] text-[#171817] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-black/[0.08] bg-white px-5 py-4">
              <h2 id="product-cart-title" className="text-base font-black tracking-tight">Shopping Bag <span className="font-mono text-violet-700">({cartCount})</span></h2>
              <button
                type="button"
                aria-label="Close shopping bag"
                onClick={() => setCartOpen(false)}
                className="rounded-full px-3 py-1 text-sm font-semibold text-black/45 hover:bg-violet-50 hover:text-violet-800"
              >
                Close
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {cartItems.length === 0 ? (
                <p className="py-12 text-center text-sm font-medium text-black/45">Your bag is empty.</p>
              ) : (
                cartItems.map((item) => {
                  const key = item.variant_key ?? buildVariantKey(
                    item.product_id,
                    item.selected_size ?? null,
                    item.selected_color ?? null
                  );
                  return (
                    <div key={key} className="flex items-center gap-3 rounded-2xl border border-black/[0.07] bg-white p-3 shadow-sm">
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#efede7]">
                        {item.image && <img src={item.image} alt={item.title} className="h-full w-full object-cover" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{item.title}</p>
                        <p className="mt-1 text-xs font-medium text-black/45">Qty {item.quantity} · ₹{(item.price_inr * item.quantity).toLocaleString('en-IN')}</p>
                        <div className="mt-2 inline-flex items-center gap-2">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.title} quantity`}
                            onClick={() => updateCartLineQuantity(key, -1)}
                            className="rounded-lg border border-black/10 bg-[#f7f6f2] p-1 text-black/60 hover:border-violet-300 hover:text-violet-800"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-5 text-center font-mono text-xs tabular-nums">{item.quantity}</span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.title} quantity`}
                            onClick={() => updateCartLineQuantity(key, 1)}
                            className="rounded-lg border border-black/10 bg-[#f7f6f2] p-1 text-black/60 hover:border-violet-300 hover:text-violet-800"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCartLine(key)}
                        className="text-xs font-semibold text-black/40 hover:text-rose-700"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })
              )}
            </div>
            <div className="space-y-3 border-t border-black/[0.08] bg-white p-5">
              <div className="flex justify-between text-sm font-semibold">
                <span>Subtotal</span>
                <span>₹{cartItems.reduce((sum, item) => sum + item.price_inr * item.quantity, 0).toLocaleString('en-IN')}</span>
              </div>
              <button
                type="button"
                disabled={cartItems.length === 0}
                onClick={() => {
                  window.localStorage.setItem(OPEN_CHECKOUT_KEY, '1');
                  router.push('/?checkout=1');
                }}
                className="w-full rounded-2xl bg-[#171817] px-5 py-3 text-sm font-bold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Continue to checkout
              </button>
            </div>
          </section>
        </div>
      )}

      <SiteFooter />
    </div>
  );
}
