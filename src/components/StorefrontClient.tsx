'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useScroll, useSpring } from 'framer-motion';
import {
  ShoppingBag,
  Search,
  Sparkles,
  X,
  Plus,
  Minus,
  Trash2,
  Package,
  User,
  ShieldCheck,
  MessageCircle,
  CheckCircle2,
  Loader2,
  ArrowUpRight,
  SlidersHorizontal,
  Zap,
  ChevronLeft,
  ChevronRight,
  Tv,
  Radio,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { saveCheckoutDraft } from '@/lib/checkout-draft';
import { SHUBYTE_CATEGORIES, type ShubyteCategory } from '@/lib/categories';
import SiteFooter from '@/components/SiteFooter';
import type { OrderItem, Product } from '@/lib/types';

interface Props {
  initialProducts: Product[];
}

const CART_STORAGE_KEY = 'shubyte_cart_v1';
const OPEN_CHECKOUT_KEY = 'shubyte_open_checkout_v1';
const HERO_ROTATION_MS = 30_000;

function readCart(): OrderItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as OrderItem[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCart(items: OrderItem[]) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent('shubyte:cart-updated', { detail: items }));
}

export default function StorefrontClient({ initialProducts }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 240, damping: 32 });

  const [products] = useState<Product[]>(initialProducts);
  const [selectedCategory, setSelectedCategory] = useState<'all' | ShubyteCategory>('all');
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);

  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  const [cart, setCart] = useState<OrderItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  // Checkout form state
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderNotice, setOrderNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
    orderCode?: string;
    whatsappUrl?: string;
  } | null>(null);

  useEffect(() => {
    const initialCart = readCart();
    const timer = window.setTimeout(() => setCart(initialCart), 0);

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const shouldOpenCheckout =
        params.get('checkout') === '1' ||
        window.localStorage.getItem(OPEN_CHECKOUT_KEY) === '1';

      if (shouldOpenCheckout && initialCart.length > 0) {
        window.setTimeout(() => setCheckoutOpen(true), 0);
        window.localStorage.removeItem(OPEN_CHECKOUT_KEY);
      }
    }

    const handleCartEvent = (event: Event) => {
      const custom = event as CustomEvent<OrderItem[]>;
      if (Array.isArray(custom.detail)) {
        setCart(custom.detail);
      } else {
        setCart(readCart());
      }
    };

    window.addEventListener('shubyte:cart-updated', handleCartEvent);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('shubyte:cart-updated', handleCartEvent);
    };
  }, []);

  useEffect(() => {
    let active = true;

    const refreshAuthAndProfile = async () => {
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
      if (user.email) {
        setCustomerEmail((prev) => prev || user.email!);
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('role, full_name, phone, shipping_address, city, pincode')
        .eq('id', user.id)
        .maybeSingle();

      if (!active) return;

      setIsAdmin(profile?.role === 'admin');
      if (profile?.full_name) setCustomerName((prev) => prev || profile.full_name);
      if (profile?.phone) setCustomerPhone((prev) => prev || profile.phone);
      if (profile?.shipping_address) {
        setShippingAddress((prev) => prev || profile.shipping_address);
      }
      if (profile?.city) setCity((prev) => prev || profile.city);
      if (profile?.pincode) setPincode((prev) => prev || profile.pincode);
    };

    refreshAuthAndProfile();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      refreshAuthAndProfile();
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (featuredOnly && !p.is_featured) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subcategory?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, featuredOnly, searchQuery]);

  const featuredProducts = useMemo(
    () => products.filter((p) => p.is_featured && p.is_active).slice(0, 3),
    [products]
  );

  const heroCandidates = useMemo(() => {
    const activeFeatured = products.filter((p) => p.is_featured && p.is_active);
    if (activeFeatured.length > 0) return activeFeatured;
    const activeProducts = products.filter((p) => p.is_active);
    return activeProducts.length > 0 ? activeProducts : products;
  }, [products]);

  useEffect(() => {
    if (heroCandidates.length <= 1 || heroPaused) return;

    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroCandidates.length);
    }, HERO_ROTATION_MS);

    return () => window.clearInterval(timer);
  }, [heroCandidates.length, heroPaused]);

  const safeHeroIndex = heroIndex % Math.max(1, heroCandidates.length);
  const heroProduct = heroCandidates[safeHeroIndex];

  const stepChannel = (delta: number) => {
    if (heroCandidates.length <= 1) return;
    setHeroIndex(
      (prev) => (prev + delta + heroCandidates.length) % heroCandidates.length
    );
  };

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalInr = cart.reduce((sum, item) => sum + item.price_inr * item.quantity, 0);

  const addProductToCart = (product: Product, openDrawer = true) => {
    if (product.stock <= 0) return;

    const current = readCart();
    const idx = current.findIndex((i) => i.product_id === product.id);
    if (idx >= 0) {
      current[idx] = {
        ...current[idx],
        quantity: Math.min(product.stock, current[idx].quantity + 1),
      };
    } else {
      current.push({
        product_id: product.id,
        title: product.title,
        price_inr: product.price_inr,
        quantity: 1,
        image: product.images?.[0],
      });
    }

    setCart(current);
    writeCart(current);
    if (openDrawer) setCartOpen(true);
  };

  const updateItemQty = (productId: string, delta: number) => {
    const next = cart
      .map((item) =>
        item.product_id === productId
          ? { ...item, quantity: item.quantity + delta }
          : item
      )
      .filter((item) => item.quantity > 0);
    setCart(next);
    writeCart(next);
  };

  const removeItem = (productId: string) => {
    const next = cart.filter((item) => item.product_id !== productId);
    setCart(next);
    writeCart(next);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;

    setSubmittingOrder(true);
    setOrderNotice(null);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        writeCart(cart);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(OPEN_CHECKOUT_KEY, '1');
          router.push('/login?next=%2F%3Fcheckout%3D1');
        }
        return;
      }

      const draft = saveCheckoutDraft({
        items: cart.map((item) => ({
          product_id: item.product_id,
          title: item.title,
          quantity: item.quantity,
          price_inr: item.price_inr,
        })),
        customer_name: customerName,
        customer_email: customerEmail,
        customer_phone: customerPhone,
        shipping_address: shippingAddress,
        city,
        pincode,
      });
      if (!draft) throw new Error('Could not prepare checkout. Check your address and cart.');

      setCheckoutOpen(false);
      router.push('/checkout/pay');
    } catch (err) {
      setOrderNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not place order.',
      });
    } finally {
      setSubmittingOrder(false);
    }
  };

  const hasActiveFilters =
    selectedCategory !== 'all' || featuredOnly || searchQuery.trim().length > 0;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100 selection:bg-indigo-500/30 selection:text-indigo-200">
      {/* Ambient Radial Mesh */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-[520px] bg-[radial-gradient(ellipse_65%_50%_at_50%_-10%,rgba(99,102,241,0.22),rgba(16,185,129,0.06)_45%,transparent_75%)]"
      />

      {/* Scroll Progress */}
      <motion.div
        style={{ scaleX }}
        className="fixed left-0 right-0 top-0 z-50 h-[2px] origin-left bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400"
      />

      {/* Floating Glass Header */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-zinc-950/75 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300 shadow-[0_0_24px_rgba(99,102,241,0.25)]">
              <Zap className="h-4 w-4" />
            </span>
            <span className="text-lg font-bold tracking-tight">
              Shu<span className="text-indigo-400">byte</span>
            </span>
          </Link>

          <nav className="flex items-center gap-2">
            <Link
              href="/orders"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
            >
              <Package className="h-3.5 w-3.5 text-indigo-400" />
              <span className="hidden sm:inline">My Orders</span>
            </Link>
            <Link
              href={isSignedIn ? '/profile' : '/login?next=/profile'}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
            >
              <User className="h-3.5 w-3.5 text-indigo-400" />
              <span className="hidden sm:inline">{isSignedIn ? 'Profile' : 'Sign In'}</span>
            </Link>
            {isAdmin && (
              <Link
                href="/admin"
                className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3.5 py-1.5 text-xs font-medium text-indigo-200 transition hover:border-indigo-300/50 hover:bg-indigo-500/25 hover:text-white"
              >
                Admin
              </Link>
            )}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="group inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-zinc-950 shadow-[0_0_24px_rgba(255,255,255,0.16)] transition hover:bg-indigo-100"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Bag</span>
              <span className="rounded-full bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] text-white tabular-nums">
                {totalItems}
              </span>
            </button>
          </nav>
        </div>
      </header>

      {/* Hero + TV Ad Spotlight */}
      <section className="relative z-10 mx-auto max-w-7xl px-6 pb-8 pt-10 sm:pt-14">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left Copy & Quick Actions */}
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/25 bg-indigo-500/10 px-3.5 py-1.5 text-xs font-medium text-indigo-200 shadow-[0_0_24px_rgba(99,102,241,0.16)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Atomic Stock Lock · Instant UPI &amp; COD · Live Order Telemetry
            </div>

            <h1 className="text-4xl font-bold tracking-[-0.035em] text-white sm:text-6xl sm:leading-[1.03]">
              Gear engineered for{' '}
              <span className="bg-gradient-to-r from-indigo-300 via-white to-emerald-200 bg-clip-text text-transparent">
                zero-friction drops.
              </span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
              Shop curated electronics, accessories, and daily essentials with server-locked
              inventory, profile-synced checkout, and WhatsApp receipts.
            </p>

            {/* Primary CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#catalog-grid"
                className="inline-flex items-center gap-2 rounded-2xl bg-indigo-500 px-5 py-3 text-sm font-semibold text-white shadow-[0_0_30px_rgba(99,102,241,0.38)] transition hover:bg-indigo-400"
              >
                Explore Catalog
                <ArrowUpRight className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={() => {
                  setFeaturedOnly(true);
                  setSelectedCategory('all');
                  document
                    .getElementById('catalog-grid')
                    ?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-2 rounded-2xl border border-white/12 bg-white/[0.04] px-5 py-3 text-sm font-medium text-zinc-200 backdrop-blur transition hover:border-amber-300/40 hover:bg-amber-400/10 hover:text-amber-200"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                Featured Picks
              </button>
            </div>

            {/* Compact Telemetry Strip */}
            <div className="grid grid-cols-3 gap-3 pt-2">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 backdrop-blur">
                <div className="font-mono text-xl font-bold text-white tabular-nums">
                  {products.length}
                </div>
                <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                  Active SKUs
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 backdrop-blur">
                <div className="font-mono text-xl font-bold text-emerald-300 tabular-nums">
                  {products.filter((p) => p.stock > 0).length}
                </div>
                <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                  Ready to Ship
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 backdrop-blur">
                <div className="font-mono text-xl font-bold text-indigo-300">24–48h</div>
                <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                  Dispatch SLA
                </div>
              </div>
            </div>
          </div>

          {/* Right TV Commercial Spotlight */}
          <div className="lg:col-span-6">
            {heroProduct ? (
              <div
                onMouseEnter={() => setHeroPaused(true)}
                onMouseLeave={() => setHeroPaused(false)}
                className="relative"
              >
                <div className="relative overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-b from-zinc-800/80 via-zinc-900 to-zinc-950 p-3.5 shadow-[0_35px_90px_-28px_rgba(99,102,241,0.5)] sm:p-4">
                  <div className="mb-2.5 flex items-center justify-between gap-2 px-1.5 font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/15 px-2 py-0.5 text-rose-200">
                        <Radio className="h-3 w-3 text-rose-400" />
                        {heroPaused ? 'PAUSED' : 'LIVE AD'}
                      </span>
                      <span className="text-indigo-300">
                        CH-{String(safeHeroIndex + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-zinc-400">
                      <Tv className="h-3.5 w-3.5 text-zinc-500" />
                      <span>SHUBYTE TV · 30S</span>
                    </div>
                  </div>

                  <Link
                    href={`/products/${heroProduct.slug}`}
                    className="group relative block aspect-[16/10] overflow-hidden rounded-2xl border border-black/80 bg-zinc-950 ring-1 ring-white/10"
                  >
                    <motion.div
                      key={heroProduct.id}
                      initial={{ opacity: 0.25, scale: 1.03 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.45, ease: 'easeOut' }}
                      className="h-full w-full"
                    >
                      {heroProduct.images?.[0] ? (
                        <img
                          src={heroProduct.images[0]}
                          alt={heroProduct.title}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-zinc-500">
                          No Broadcast Signal
                        </div>
                      )}
                    </motion.div>

                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 opacity-25 [background-image:repeating-linear-gradient(to_bottom,rgba(255,255,255,0.06)_0px,rgba(255,255,255,0.06)_1px,transparent_1px,transparent_3px)]"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/20 to-transparent" />

                    <div className="absolute left-3.5 top-3.5 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-zinc-950/85 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300 backdrop-blur">
                        <Sparkles className="h-3 w-3" />
                        Featured Spot
                      </span>
                      {heroProduct.compare_at_inr &&
                        heroProduct.compare_at_inr > heroProduct.price_inr && (
                          <span className="rounded-md bg-emerald-400 px-2 py-1 font-mono text-[10px] font-extrabold text-zinc-950">
                            SAVE{' '}
                            {Math.round(
                              ((heroProduct.compare_at_inr - heroProduct.price_inr) /
                                heroProduct.compare_at_inr) *
                                100
                            )}
                            %
                          </span>
                        )}
                    </div>

                    <div className="absolute inset-x-3 bottom-3 rounded-xl border border-white/15 bg-zinc-950/85 px-4 py-3 backdrop-blur-md">
                      <div className="flex items-end justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] uppercase tracking-widest text-indigo-300">
                            {heroProduct.category}
                            {heroProduct.subcategory ? ` · ${heroProduct.subcategory}` : ''}
                          </div>
                          <div className="truncate text-base font-bold text-white sm:text-lg">
                            {heroProduct.title}
                          </div>
                          {heroProduct.description && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-zinc-400">
                              {heroProduct.description}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-base font-bold text-emerald-300 tabular-nums sm:text-lg">
                            ₹{heroProduct.price_inr.toLocaleString('en-IN')}
                          </div>
                          {heroProduct.compare_at_inr &&
                            heroProduct.compare_at_inr > heroProduct.price_inr && (
                              <div className="font-mono text-[11px] text-zinc-500 line-through tabular-nums">
                                ₹{heroProduct.compare_at_inr.toLocaleString('en-IN')}
                              </div>
                            )}
                        </div>
                      </div>

                      {heroCandidates.length > 1 && (
                        <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
                          <motion.div
                            key={`${heroProduct.id}-${heroPaused ? 'paused' : 'play'}`}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: heroPaused ? undefined : 1 }}
                            transition={{
                              duration: HERO_ROTATION_MS / 1000,
                              ease: 'linear',
                            }}
                            className="h-full origin-left bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400"
                          />
                        </div>
                      )}
                    </div>
                  </Link>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          heroProduct.stock > 0
                            ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                            : 'bg-rose-400'
                        }`}
                      />
                      <span className="flex items-center gap-1.5 text-xs text-zinc-400">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                        {heroProduct.stock > 0
                          ? `${heroProduct.stock} ready`
                          : 'Sold out'}
                      </span>

                      {heroCandidates.length > 1 && (
                        <div className="ml-1 inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Previous channel"
                            onClick={() => stepChannel(-1)}
                            className="rounded-lg border border-white/10 bg-zinc-950/80 p-1 text-zinc-300 transition hover:border-white/25 hover:text-white"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                          <div className="flex items-center gap-1 px-1">
                            {heroCandidates.map((candidate, idx) => (
                              <button
                                key={candidate.id}
                                type="button"
                                aria-label={`Switch to ${candidate.title}`}
                                onClick={() => setHeroIndex(idx)}
                                className={`h-1.5 rounded-full transition-all ${
                                  idx === safeHeroIndex
                                    ? 'w-4 bg-indigo-400'
                                    : 'w-1.5 bg-zinc-600 hover:bg-zinc-400'
                                }`}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            aria-label="Next channel"
                            onClick={() => stepChannel(1)}
                            className="rounded-lg border border-white/10 bg-zinc-950/80 p-1 text-zinc-300 transition hover:border-white/25 hover:text-white"
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/products/${heroProduct.slug}`}
                        className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-white/25 hover:text-white"
                      >
                        Variants
                      </Link>
                      <button
                        type="button"
                        disabled={heroProduct.stock <= 0}
                        onClick={() => addProductToCart(heroProduct)}
                        className="rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-indigo-100 disabled:opacity-40"
                      >
                        Add to Bag
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mx-auto flex max-w-xs justify-between px-8">
                  <div className="h-2.5 w-10 rounded-b-lg bg-zinc-800/90" />
                  <div className="h-2.5 w-10 rounded-b-lg bg-zinc-800/90" />
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Featured Mini Strip */}
        {featuredProducts.length > 1 && !hasActiveFilters && (
          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            {featuredProducts.map((item) => (
              <Link
                key={item.id}
                href={`/products/${item.slug}`}
                className="group flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-zinc-900/50 p-3 transition hover:border-indigo-400/40 hover:bg-zinc-900/80"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-zinc-800">
                  {item.images?.[0] && (
                    <img
                      src={item.images[0]}
                      alt={item.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-semibold uppercase tracking-widest text-amber-300/90">
                    Spotlight
                  </div>
                  <div className="truncate text-sm font-semibold text-white group-hover:text-indigo-200">
                    {item.title}
                  </div>
                  <div className="font-mono text-xs text-zinc-400 tabular-nums">
                    ₹{item.price_inr.toLocaleString('en-IN')}
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
              </Link>
            ))}
          </div>
        )}

        {/* Order Confirmation Banner */}
        {orderNotice && (
          <div
            className={`mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-4 text-sm backdrop-blur ${
              orderNotice.type === 'ok'
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                : 'border-rose-400/30 bg-rose-500/10 text-rose-100'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
              <span>{orderNotice.text}</span>
            </div>
            <div className="flex items-center gap-2.5">
              {orderNotice.whatsappUrl && (
                <a
                  href={orderNotice.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-300"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp Receipt
                </a>
              )}
              <Link
                href="/orders"
                className="rounded-full border border-white/20 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/10"
              >
                Track Order
              </Link>
            </div>
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-zinc-900/40 p-3 backdrop-blur md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="hidden items-center gap-1 px-2 text-xs text-zinc-500 sm:inline-flex">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Filter
            </span>
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                selectedCategory === 'all'
                  ? 'bg-indigo-500 text-white shadow-[0_0_20px_rgba(99,102,241,0.35)]'
                  : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              All
            </button>
            {SHUBYTE_CATEGORIES.map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                  selectedCategory === cat.slug
                    ? 'bg-indigo-500 text-white shadow-[0_0_20px_rgba(99,102,241,0.35)]'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setFeaturedOnly((f) => !f)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                featuredOnly
                  ? 'bg-amber-400 text-zinc-950'
                  : 'text-zinc-400 hover:bg-white/[0.05] hover:text-amber-300'
              }`}
            >
              Featured
            </button>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search catalog..."
              className="w-full rounded-xl border border-white/10 bg-zinc-950/80 py-2 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 outline-none transition focus:border-indigo-400"
            />
          </div>
        </div>
      </section>

      {/* Catalog Grid */}
      <main id="catalog-grid" className="relative z-10 mx-auto max-w-7xl px-6 pb-24">
        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/30 px-6 py-16 text-center">
            <p className="text-sm text-zinc-400">No products match your current filters.</p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setFeaturedOnly(false);
                  setSearchQuery('');
                }}
                className="mt-4 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium text-white hover:bg-white/10"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => {
              const imageUrl = product.images?.[0];
              const soldOut = product.stock <= 0;
              const discountPct =
                product.compare_at_inr && product.compare_at_inr > product.price_inr
                  ? Math.round(
                      ((product.compare_at_inr - product.price_inr) /
                        product.compare_at_inr) *
                        100
                    )
                  : null;

              return (
                <article
                  key={product.id}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.08] bg-zinc-900/45 transition duration-300 hover:-translate-y-0.5 hover:border-indigo-400/35 hover:bg-zinc-900/75 hover:shadow-[0_20px_50px_-20px_rgba(99,102,241,0.3)]"
                >
                  <Link href={`/products/${product.slug}`} className="block">
                    <div className="relative aspect-[4/3] overflow-hidden bg-zinc-900">
                      {imageUrl ? (
                        <img
                          src={imageUrl}
                          alt={product.title}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-zinc-500">
                          No image
                        </div>
                      )}
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/70 via-transparent to-transparent opacity-70" />

                      <div className="absolute left-3.5 top-3.5 flex items-center gap-1.5">
                        {discountPct && (
                          <span className="rounded-full bg-emerald-400 px-2.5 py-0.5 font-mono text-[11px] font-bold text-zinc-950">
                            -{discountPct}%
                          </span>
                        )}
                        {product.is_featured && (
                          <span className="rounded-full border border-white/15 bg-zinc-950/80 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 backdrop-blur">
                            Featured
                          </span>
                        )}
                      </div>

                      {soldOut && (
                        <span className="absolute right-3.5 top-3.5 rounded-full border border-rose-400/30 bg-rose-950/85 px-2.5 py-0.5 text-[11px] font-medium text-rose-200 backdrop-blur">
                          Sold out
                        </span>
                      )}
                    </div>

                    <div className="p-5 pb-3">
                      <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider text-zinc-400">
                        <span>
                          {product.category}
                          {product.subcategory ? ` · ${product.subcategory}` : ''}
                        </span>
                        <span className="font-mono text-zinc-500 tabular-nums">
                          {product.stock > 0 ? `${product.stock} left` : '0'}
                        </span>
                      </div>
                      <h2 className="mt-2 line-clamp-1 text-lg font-semibold tracking-tight text-white transition group-hover:text-indigo-200">
                        {product.title}
                      </h2>
                      {product.description && (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">
                          {product.description}
                        </p>
                      )}
                    </div>
                  </Link>

                  <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-4">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-lg font-bold text-white tabular-nums">
                        ₹{product.price_inr.toLocaleString('en-IN')}
                      </span>
                      {product.compare_at_inr && product.compare_at_inr > product.price_inr && (
                        <span className="font-mono text-xs text-zinc-500 line-through tabular-nums">
                          ₹{product.compare_at_inr.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/products/${product.slug}`}
                        aria-label={`Inspect ${product.title}`}
                        className="rounded-xl border border-white/10 bg-white/[0.03] p-2 text-zinc-300 transition hover:border-white/25 hover:text-white"
                      >
                        <ArrowUpRight className="h-4 w-4" />
                      </Link>
                      <button
                        type="button"
                        disabled={soldOut}
                        onClick={() => addProductToCart(product)}
                        className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {soldOut ? 'Sold out' : 'Add to Bag'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <SiteFooter />

      {/* Slide-Over Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-zinc-950/95">
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-4 w-4 text-indigo-400" />
                <h2 className="text-base font-bold">Shopping Bag</h2>
                <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-xs tabular-nums">
                  {totalItems}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="rounded-full p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto px-6 py-5">
              {cart.length === 0 ? (
                <div className="py-20 text-center text-sm text-zinc-500">
                  Your bag is empty. Add items from the catalog or product pages.
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.product_id}
                    className="flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-zinc-900/60 p-3.5"
                  >
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-zinc-800">
                      {item.image && (
                        <img
                          src={item.image}
                          alt={item.title}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-white">{item.title}</div>
                      <div className="font-mono text-xs text-indigo-300 tabular-nums">
                        ₹{(item.price_inr * item.quantity).toLocaleString('en-IN')}
                      </div>
                      <div className="mt-2.5 inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateItemQty(item.product_id, -1)}
                          className="rounded-lg border border-white/10 bg-zinc-950 p-1 text-zinc-300 hover:border-white/25"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-6 text-center font-mono text-xs tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateItemQty(item.product_id, 1)}
                          className="rounded-lg border border-white/10 bg-zinc-950 p-1 text-zinc-300 hover:border-white/25"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.product_id)}
                          className="ml-1 rounded-lg p-1 text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-white/10 bg-zinc-950 px-6 py-5">
              <div className="mb-4 flex items-center justify-between text-sm">
                <span className="text-zinc-400">Subtotal</span>
                <span className="font-mono text-xl font-bold text-white tabular-nums">
                  ₹{subtotalInr.toLocaleString('en-IN')}
                </span>
              </div>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => {
                  setCartOpen(false);
                  setCheckoutOpen(true);
                }}
                className="w-full rounded-2xl bg-indigo-500 py-3 text-sm font-semibold text-white shadow-[0_0_28px_rgba(99,102,241,0.35)] transition hover:bg-indigo-400 disabled:opacity-40"
              >
                Continue to Checkout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-zinc-950 p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight">Express Checkout</h2>
                <p className="font-mono text-xs text-zinc-400 tabular-nums">
                  Total ₹{subtotalInr.toLocaleString('en-IN')} · Secure payment
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePlaceOrder} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Full Name *</label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Phone / WhatsApp *</label>
                  <input
                    required
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">
                  Email (for /orders tracking) *
                </label>
                <input
                  required
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-zinc-400">Street Address *</label>
                <input
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">City *</label>
                  <input
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">PIN Code *</label>
                  <input
                    required
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                  />
                </div>
              </div>

              <p className="rounded-xl border border-white/10 bg-zinc-900/60 px-4 py-3 text-xs text-zinc-300">
                Continue to secure Razorpay checkout to complete your order.
              </p>

              <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-white/[0.07] bg-zinc-900/50 px-4 py-3 text-xs text-zinc-400">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>Totals and stock are verified atomically on the server.</span>
                </div>
                {isSignedIn && (
                  <Link href="/profile" className="shrink-0 text-indigo-300 hover:underline">
                    Edit saved
                  </Link>
                )}
              </div>

              <button
                type="submit"
                disabled={submittingOrder}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-500 py-3 text-sm font-semibold text-white shadow-[0_0_28px_rgba(99,102,241,0.35)] transition hover:bg-indigo-400 disabled:opacity-50"
              >
                {submittingOrder && <Loader2 className="h-4 w-4 animate-spin" />}
                {isSignedIn
                  ? `Place Order · ₹${subtotalInr.toLocaleString('en-IN')}`
                  : `Sign In & Place Order · ₹${subtotalInr.toLocaleString('en-IN')}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
