'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
  Pause,
  Play,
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
// Public files are served from the site root, so this maps to public/videos/shubyteintro.mp4.
const HIGHLIGHTS_VIDEO_URL = '/videos/shubyteintro.mp4';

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
  const highlightsVideoRef = useRef<HTMLVideoElement>(null);
  const [highlightsVideoPlaying, setHighlightsVideoPlaying] = useState(false);

  useEffect(() => {
    const video = highlightsVideoRef.current;
    if (!video) return;

    video.playbackRate = 0.7;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        void video.play().catch(() => setHighlightsVideoPlaying(false));
        observer.disconnect();
      }
    }, { rootMargin: '160px' });

    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  const [cart, setCart] = useState<OrderItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const autoOpenCheckoutRef = useRef(false);

  // Checkout form state
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [savedAddress, setSavedAddress] = useState<{
    shipping_address: string;
    city: string;
    pincode: string;
  } | null>(null);
  const [addressMode, setAddressMode] = useState<'saved' | 'new'>('new');
  const addressChoiceTouchedRef = useRef(false);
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
        autoOpenCheckoutRef.current = true;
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
        if (autoOpenCheckoutRef.current) {
          setCheckoutOpen(true);
          autoOpenCheckoutRef.current = false;
        }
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
      if (profile?.shipping_address?.trim()) {
        const nextSavedAddress = {
          shipping_address: profile.shipping_address,
          city: profile.city ?? '',
          pincode: profile.pincode ?? '',
        };
        setSavedAddress(nextSavedAddress);
        if (!addressChoiceTouchedRef.current) {
          setAddressMode('saved');
          setShippingAddress((prev) => prev || nextSavedAddress.shipping_address);
          setCity((prev) => prev || nextSavedAddress.city);
          setPincode((prev) => prev || nextSavedAddress.pincode);
        }
      }

      if (autoOpenCheckoutRef.current) {
        setCheckoutOpen(true);
        autoOpenCheckoutRef.current = false;
      }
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
  const checkoutFieldClass = 'w-full rounded-xl border border-neutral-200/80 bg-white/75 px-3.5 py-3 text-sm text-neutral-950 shadow-sm outline-none transition placeholder:text-neutral-400 focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100/70';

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
    <div className="relative min-h-screen overflow-x-clip bg-[#f4f3ef] text-[#171817] selection:bg-lime-300 selection:text-[#171817]">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
        <div className="absolute -left-48 -top-64 h-[34rem] w-[34rem] rounded-full bg-violet-200/40 blur-[110px]" />
        <div className="absolute right-[-12rem] top-24 h-[32rem] w-[32rem] rounded-full bg-lime-200/35 blur-[110px]" />
      </div>

      <motion.div style={{ scaleX }} className="fixed left-0 right-0 top-0 z-[60] h-1 origin-left bg-gradient-to-r from-violet-500 via-fuchsia-400 to-lime-400" />

      <header className="sticky top-0 z-40 border-b border-black/[0.06] bg-[#f7f6f2]/85 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3.5 sm:px-7 lg:px-10">
          <Link href="/" className="group flex shrink-0 items-center gap-2.5" aria-label="Shubyte home">
            <span className="flex h-10 w-10 items-center justify-center rounded-[1.1rem] bg-[#171817] text-lime-300 shadow-lg shadow-black/10 transition duration-300 group-hover:-rotate-6 group-hover:scale-105">
              <Zap className="h-5 w-5 fill-current" />
            </span>
            <span className="text-[1.2rem] font-black tracking-[-0.06em]">shu<span className="text-violet-600">byte</span><span className="text-lime-500">.</span></span>
          </Link>

          <nav className="hidden items-center gap-8 text-[13px] font-semibold text-black/55 md:flex">
            <a href="#spotlight" className="transition hover:text-violet-700">Discover</a>
            <a href="#catalog-grid" className="transition hover:text-violet-700">Shop all</a>
            <Link href="/orders" className="transition hover:text-violet-700">Track order</Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link href={isSignedIn ? '/profile' : '/login?next=/profile'} aria-label={isSignedIn ? 'Your profile' : 'Sign in'} className="flex h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-black/70 transition hover:bg-white sm:px-4">
              <User className="h-4 w-4" /><span className="hidden sm:inline">{isSignedIn ? 'Account' : 'Sign in'}</span>
            </Link>
            {isAdmin && <Link href="/admin" className="hidden rounded-full bg-violet-100 px-3 py-2 text-xs font-bold text-violet-800 sm:inline-flex">Admin</Link>}
            <button type="button" onClick={() => setCartOpen(true)} className="group inline-flex h-10 items-center gap-2 rounded-full bg-[#171817] px-3.5 text-sm font-semibold text-white shadow-lg shadow-black/10 transition hover:-translate-y-0.5 hover:bg-violet-700 sm:px-5">
              <ShoppingBag className="h-4 w-4 text-lime-300" /><span className="hidden sm:inline">Bag</span>
              <span className="flex min-w-5 items-center justify-center rounded-full bg-lime-300 px-1.5 py-0.5 text-[10px] font-black text-[#171817] tabular-nums">{totalItems}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        <section id="spotlight" className="mx-auto max-w-[1440px] px-4 pb-12 pt-8 sm:px-7 sm:pb-16 sm:pt-12 lg:px-10 lg:pb-20 lg:pt-16">
          <div className="grid items-center gap-9 lg:grid-cols-[0.92fr_1.08fr] lg:gap-14">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }} className="relative z-10">
              <div className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-white/75 px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-violet-800 shadow-sm sm:text-[11px]">
                <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime-500 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-lime-500" /></span>
                Curated finds. Considered prices.
              </div>
              <h1 className="mt-6 max-w-2xl text-[3.3rem] font-black leading-[0.91] tracking-[-0.075em] sm:text-7xl lg:text-[5.5rem]">
                Good things.<br /><span className="relative inline-block text-violet-700">Better finds.<svg aria-hidden="true" viewBox="0 0 280 18" className="absolute -bottom-2 left-0 h-3 w-full text-lime-400 sm:-bottom-3 sm:h-4"><path d="M4 12C70 2 190 2 276 10" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="8" /></svg></span>
              </h1>
              <p className="mt-6 max-w-lg text-sm leading-7 text-black/58 sm:text-base sm:leading-8">Everyday upgrades, standout essentials, and little things you didn’t know you needed. Picked with care, delivered to your door.</p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a href="#catalog-grid" className="group inline-flex h-12 items-center gap-3 rounded-full bg-[#171817] px-5 text-sm font-bold text-white shadow-xl shadow-black/10 transition hover:-translate-y-0.5 hover:bg-violet-700 sm:px-6">Explore the shop<span className="flex h-7 w-7 items-center justify-center rounded-full bg-lime-300 text-[#171817] transition group-hover:rotate-45"><ArrowUpRight className="h-4 w-4" /></span></a>
                <button type="button" onClick={() => { setFeaturedOnly(true); setSelectedCategory('all'); document.getElementById('catalog-grid')?.scrollIntoView({ behavior: 'smooth' }); }} className="inline-flex h-12 items-center gap-2 rounded-full border border-black/10 bg-white/65 px-5 text-sm font-bold text-black/70 transition hover:border-violet-300 hover:bg-white hover:text-violet-800"><Sparkles className="h-4 w-4 text-violet-600" />Featured picks</button>
              </div>
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-black/10 pt-5 text-xs font-semibold text-black/55 sm:mt-12">
                <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-violet-700" />Secure checkout</span>
                <span className="inline-flex items-center gap-2"><Package className="h-4 w-4 text-violet-700" />{products.filter((p) => p.stock > 0).length} finds ready to ship</span>
                <span className="font-mono text-[10px] uppercase tracking-widest text-black/35">New drops, often</span>
              </div>
            </motion.div>

            {heroProduct && (
              <motion.div onMouseEnter={() => setHeroPaused(true)} onMouseLeave={() => setHeroPaused(false)} initial={{ opacity: 0, scale: 0.96, rotate: 1.5 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ duration: 0.7, delay: 0.1, type: 'spring', stiffness: 100 }} whileHover={{ rotateY: -3, rotateX: 2, y: -5 }} style={{ transformPerspective: 1200, transformStyle: 'preserve-3d' }} className="relative mx-auto w-full max-w-2xl">
                <div aria-hidden="true" className="absolute -right-3 top-3 h-24 w-24 rounded-full border border-violet-300/70 sm:-right-7 sm:-top-5 sm:h-36 sm:w-36" />
                <div aria-hidden="true" className="absolute -bottom-5 left-5 h-24 w-24 rounded-full bg-lime-300/70 blur-2xl sm:-bottom-8 sm:left-10 sm:h-40 sm:w-40" />
                <div className="relative overflow-hidden rounded-[2rem] border border-white/80 bg-[#e6e3dc] p-2.5 shadow-[0_38px_100px_-45px_rgba(38,32,53,0.42)] sm:rounded-[2.6rem] sm:p-3.5">
                  <Link href={`/products/${heroProduct.slug}`} className="group relative block aspect-[1.12/1] overflow-hidden rounded-[1.55rem] bg-gradient-to-br from-[#dad4e7] via-[#ebe9e2] to-[#dce9c5] sm:rounded-[2rem]">
                    {heroProduct.images?.[0] ? <motion.img key={heroProduct.id} initial={{ scale: 1.09, opacity: 0.5 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.7 }} src={heroProduct.images[0]} alt={heroProduct.title} loading="eager" fetchPriority="high" decoding="async" className="h-full w-full object-cover mix-blend-multiply transition duration-700 group-hover:scale-[1.04]" /> : <div className="flex h-full items-center justify-center text-sm text-black/40">Your next favorite goes here</div>}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-white/10" />
                    <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-black/70 shadow backdrop-blur sm:left-6 sm:top-6"><Sparkles className="h-3.5 w-3.5 text-violet-600" />In the spotlight</span>
                    {heroProduct.compare_at_inr && heroProduct.compare_at_inr > heroProduct.price_inr && <span className="absolute right-4 top-4 rounded-full bg-lime-300 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#171817] sm:right-6 sm:top-6">Save {Math.round(((heroProduct.compare_at_inr - heroProduct.price_inr) / heroProduct.compare_at_inr) * 100)}%</span>}
                    <div className="absolute inset-x-4 bottom-4 flex items-end justify-between gap-3 text-white sm:inset-x-7 sm:bottom-7">
                      <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lime-300">{heroProduct.category}{heroProduct.subcategory ? ` · ${heroProduct.subcategory}` : ''}</p><h2 className="mt-1 truncate text-2xl font-black tracking-tight sm:text-4xl">{heroProduct.title}</h2><p className="mt-1 line-clamp-1 max-w-md text-xs text-white/70 sm:text-sm">{heroProduct.description || 'A considered pick for better everyday living.'}</p></div>
                      <div className="shrink-0 text-right"><p className="text-xl font-black tabular-nums sm:text-2xl">₹{heroProduct.price_inr.toLocaleString('en-IN')}</p>{heroProduct.compare_at_inr && heroProduct.compare_at_inr > heroProduct.price_inr && <p className="text-xs text-white/60 line-through">₹{heroProduct.compare_at_inr.toLocaleString('en-IN')}</p>}</div>
                    </div>
                  </Link>
                  <div className="flex items-center justify-between gap-3 px-2 pb-1 pt-3 sm:px-3 sm:pt-4">
                    <div className="flex min-w-0 items-center gap-2 text-xs font-semibold text-black/55"><span className={`h-2 w-2 rounded-full ${heroProduct.stock > 0 ? 'bg-emerald-500' : 'bg-rose-500'}`} />{heroProduct.stock > 0 ? 'In stock and ready' : 'Currently sold out'}{heroCandidates.length > 1 && <span className="ml-1 hidden text-black/30 sm:inline">· {safeHeroIndex + 1} / {heroCandidates.length}</span>}</div>
                    <div className="flex shrink-0 items-center gap-2">
                      {heroCandidates.length > 1 && <><button type="button" aria-label="Previous featured item" onClick={() => stepChannel(-1)} className="flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white text-black/60 transition hover:border-violet-300 hover:text-violet-700"><ChevronLeft className="h-4 w-4" /></button><button type="button" aria-label="Next featured item" onClick={() => stepChannel(1)} className="flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-white text-black/60 transition hover:border-violet-300 hover:text-violet-700"><ChevronRight className="h-4 w-4" /></button></>}
                      <button type="button" disabled={heroProduct.stock <= 0} onClick={() => addProductToCart(heroProduct)} className="inline-flex h-9 items-center gap-2 rounded-full bg-violet-700 px-4 text-xs font-bold text-white transition hover:bg-violet-600 disabled:opacity-40">Add to bag<Plus className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                </div>
                <motion.div aria-hidden="true" animate={{ y: [0, -8, 0], rotate: [0, 2, 0] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }} className="absolute -left-2 top-[18%] hidden rounded-2xl border border-white/80 bg-white/90 px-4 py-3 shadow-xl shadow-black/10 backdrop-blur sm:block sm:-left-8"><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-lime-300"><Zap className="h-4 w-4" /></span><div><p className="text-[10px] font-bold uppercase tracking-wider text-black/35">Good choice</p><p className="text-xs font-black">Made for everyday</p></div></div></motion.div>
              </motion.div>
            )}
          </div>

          {!hasActiveFilters && featuredProducts.length > 1 && <div className="mt-12 grid gap-3 sm:grid-cols-3 lg:mt-16">{featuredProducts.map((item, index) => <Link key={item.id} href={`/products/${item.slug}`} className="group flex items-center gap-3 rounded-2xl border border-black/[0.06] bg-white/70 p-3.5 transition hover:-translate-y-1 hover:border-violet-200 hover:bg-white hover:shadow-xl hover:shadow-violet-900/[0.06]"><span className="font-mono text-[10px] font-bold text-violet-500">0{index + 1}</span><div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[#eae8e2]">{item.images?.[0] && <img src={item.images[0]} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold">{item.title}</p><p className="mt-1 text-[11px] font-medium text-black/40">₹{item.price_inr.toLocaleString('en-IN')} · Spotlight</p></div><ArrowUpRight className="h-4 w-4 text-black/25 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-700" /></Link>)}</div>}
        </section>

        <section id="highlights" aria-labelledby="highlights-title" className="mx-auto max-w-[1440px] px-4 pb-14 sm:px-7 sm:pb-20 lg:px-10">
          <div className="mb-5 sm:mb-7">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-violet-700">A little more Shubyte</p>
            <h2 id="highlights-title" className="mt-2 text-3xl font-black tracking-[-0.06em] sm:text-4xl">The Shubyte <span className="text-black/30">highlights.</span></h2>
          </div>

          <div className="relative px-1 pb-5 sm:px-3 sm:pb-7 lg:mx-auto lg:w-4/5 lg:px-0">
            <div className="absolute bottom-0 left-[12%] right-[12%] h-7 rounded-b-[1.5rem] bg-gradient-to-b from-[#34343b] to-[#17171b] shadow-xl sm:left-[18%] sm:right-[18%] sm:h-9" />
            <div className="relative overflow-hidden rounded-[1.5rem] border border-white/10 bg-gradient-to-b from-[#303039] to-[#17171d] p-2.5 shadow-[0_28px_70px_-30px_rgba(18,16,28,0.55)] sm:rounded-[2rem] sm:p-4">
              <div className="mb-2 flex items-center justify-between px-1.5 sm:mb-3 sm:px-2">
                <span className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-white/65 sm:text-[10px]"><span className="flex h-5 w-5 items-center justify-center rounded-md bg-violet-500 text-[9px] text-white sm:h-6 sm:w-6">S</span>Shubyte TV <span className="hidden text-white/30 sm:inline">·</span><span className="hidden text-white/40 sm:inline">Shop the moment</span></span>
                <span className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-[0.18em] text-white/40 sm:text-[9px]"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />On air</span>
              </div>
              <div className="relative overflow-hidden rounded-[1rem] bg-black ring-1 ring-white/10 sm:rounded-[1.25rem]">
                <video suppressHydrationWarning ref={highlightsVideoRef} onPlay={() => setHighlightsVideoPlaying(true)} onPause={() => setHighlightsVideoPlaying(false)} className="aspect-video w-full object-cover" muted loop playsInline preload="none" aria-label="Introductory video about Shubyte">
                  <source src={HIGHLIGHTS_VIDEO_URL} type="video/mp4" />
                  Your browser does not support the video player.
                </video>
                <button type="button" aria-label={highlightsVideoPlaying ? 'Pause introductory video' : 'Play introductory video'} onClick={() => {
                  const video = highlightsVideoRef.current;
                  if (!video) return;
                  if (video.paused) void video.play();
                  else video.pause();
                }} className="absolute bottom-2.5 right-2.5 flex h-10 w-10 items-center justify-center rounded-full border border-white/50 bg-black/55 text-white shadow-lg backdrop-blur transition hover:scale-105 hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:bottom-4 sm:right-4 sm:h-12 sm:w-12">
                  {highlightsVideoPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-2 flex items-center justify-between px-1.5 sm:mt-3 sm:px-2">
                <span className="text-[8px] font-bold uppercase tracking-[0.18em] text-white/30 sm:text-[9px]">Good finds. Great stories.</span>
                <span aria-hidden="true" className="flex items-center gap-1"><i className="h-1 w-1 rounded-full bg-white/20" /><i className="h-1 w-1 rounded-full bg-white/20" /><i className="h-1 w-1 rounded-full bg-white/20" /><i className="h-1 w-1 rounded-full bg-white/20" /><i className="ml-2 h-2 w-2 rounded-full bg-lime-300 shadow-[0_0_10px_rgba(190,242,100,0.7)]" /></span>
              </div>
            </div>
          </div>

          <div aria-label="Why shop with Shubyte" className="mt-5 flex items-center gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mt-7 lg:justify-center">
            {[
              { title: '100% genuine products', icon: CheckCircle2, visual: '/assets/features/genuine-products.svg', tone: 'border-violet-200 bg-violet-100/80 text-violet-950', iconTone: 'bg-violet-200 text-violet-800' },
              { title: 'Free delivery', icon: Package, visual: '/assets/features/free-delivery.svg', tone: 'border-lime-200 bg-lime-100/80 text-lime-950', iconTone: 'bg-lime-200 text-lime-800' },
              { title: 'Trending products', icon: Sparkles, visual: '/assets/features/trending-products.svg', tone: 'border-sky-200 bg-sky-100/80 text-sky-950', iconTone: 'bg-sky-200 text-sky-800' },
              { title: 'Secure, hassle-free shopping', icon: ShieldCheck, visual: '/assets/features/secure-shopping.svg', tone: 'border-amber-200 bg-amber-100/80 text-amber-950', iconTone: 'bg-amber-200 text-amber-800' },
            ].map(({ title, icon: Icon, visual, tone, iconTone }) => <div key={title} className={`relative flex h-[200px] w-[300px] shrink-0 items-start overflow-hidden rounded-2xl border px-5 py-5 ${tone}`}><div className="relative z-10 flex max-w-[155px] flex-col items-start gap-3"><span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconTone}`}><Icon className="h-5 w-5" /></span><span className="text-sm font-bold leading-5">{title}</span></div><img src={visual} alt="" aria-hidden="true" loading="lazy" decoding="async" className="pointer-events-none absolute -bottom-1 -right-2 h-[145px] w-[160px] object-contain" /></div>)}
          </div>
        </section>

        {orderNotice && <div className={`mx-auto mb-6 flex max-w-[1360px] flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-4 text-sm sm:mx-7 lg:mx-10 ${orderNotice.type === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}><div className="flex items-center gap-2.5"><CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" /><span>{orderNotice.text}</span></div><div className="flex items-center gap-2.5">{orderNotice.whatsappUrl && <a href={orderNotice.whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white"><MessageCircle className="h-3.5 w-3.5" />WhatsApp receipt</a>}<Link href="/orders" className="rounded-full border border-black/10 px-3.5 py-1.5 text-xs font-bold">Track order</Link></div></div>}

        <section id="catalog-grid" className="mx-auto max-w-[1440px] px-4 pb-20 sm:px-7 lg:px-10">
          <div className="mb-6 flex flex-col justify-between gap-4 sm:mb-8 sm:flex-row sm:items-end">
            <div><p className="text-[10px] font-black uppercase tracking-[0.22em] text-violet-700">The good stuff</p><h2 className="mt-2 text-3xl font-black tracking-[-0.06em] sm:text-5xl">Find your next <span className="text-black/30">favorite.</span></h2><p className="mt-2 text-sm text-black/50">{filteredProducts.length} thoughtful picks, ready when you are.</p></div>
            <div className="relative w-full sm:max-w-xs"><Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-black/35" /><input type="search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="What are you looking for?" className="h-12 w-full rounded-full border border-black/[0.08] bg-white/80 pl-11 pr-4 text-sm outline-none transition placeholder:text-black/35 focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-500/10" /></div>
          </div>

          <div className="mb-7 flex items-center gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <span className="mr-1 hidden shrink-0 items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-black/35 sm:flex"><SlidersHorizontal className="h-3.5 w-3.5" />Sort your browse</span>
            <button type="button" onClick={() => setSelectedCategory('all')} className={`shrink-0 rounded-full px-4 py-2.5 text-xs font-bold transition ${selectedCategory === 'all' ? 'bg-[#171817] text-white shadow-lg shadow-black/10' : 'border border-black/[0.08] bg-white/60 text-black/55 hover:bg-white hover:text-black'}`}>Everything</button>
            {SHUBYTE_CATEGORIES.map((cat) => <button key={cat.slug} type="button" onClick={() => setSelectedCategory(cat.slug)} className={`shrink-0 rounded-full px-4 py-2.5 text-xs font-bold transition ${selectedCategory === cat.slug ? 'bg-[#171817] text-white shadow-lg shadow-black/10' : 'border border-black/[0.08] bg-white/60 text-black/55 hover:bg-white hover:text-black'}`}>{cat.label}</button>)}
            <button type="button" onClick={() => setFeaturedOnly((value) => !value)} className={`shrink-0 rounded-full px-4 py-2.5 text-xs font-bold transition ${featuredOnly ? 'bg-lime-300 text-[#171817]' : 'border border-black/[0.08] bg-white/60 text-black/55 hover:bg-white hover:text-black'}`}><Sparkles className="mr-1 inline h-3.5 w-3.5" />Featured</button>
          </div>

          {filteredProducts.length === 0 ? <div className="flex flex-col items-center justify-center rounded-[2rem] border border-dashed border-black/15 bg-white/50 px-6 py-20 text-center"><div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-700"><Search className="h-6 w-6" /></div><p className="mt-4 text-lg font-bold">No finds this time</p><p className="mt-1 text-sm text-black/45">Try a different search or clear your filters.</p>{hasActiveFilters && <button type="button" onClick={() => { setSelectedCategory('all'); setFeaturedOnly(false); setSearchQuery(''); }} className="mt-5 rounded-full bg-[#171817] px-5 py-2.5 text-xs font-bold text-white">Clear filters</button>}</div> : <motion.div layout className="grid gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">{filteredProducts.map((product, index) => {
            const imageUrl = product.images?.[0];
            const soldOut = product.stock <= 0;
            const discountPct = product.compare_at_inr && product.compare_at_inr > product.price_inr ? Math.round(((product.compare_at_inr - product.price_inr) / product.compare_at_inr) * 100) : null;
            return <motion.article layout key={product.id} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: Math.min(index * 0.045, 0.3) }} whileHover={{ y: -7, rotateX: 1.5, rotateY: -1.5 }} whileTap={{ scale: 0.985 }} style={{ transformPerspective: 1000, transformStyle: 'preserve-3d' }} className="group relative grid grid-cols-[7rem_minmax(0,1fr)] gap-y-2 overflow-hidden rounded-3xl border border-black/[0.06] bg-white shadow-[0_8px_28px_rgba(25,23,30,0.035)] transition-shadow duration-300 hover:border-violet-200 hover:shadow-[0_28px_70px_-28px_rgba(74,48,120,0.25)] sm:flex sm:flex-col sm:gap-y-0 sm:rounded-[1.7rem]">
              <Link href={`/products/${product.slug}`} className="contents sm:block"><div className="relative row-span-2 m-2.5 aspect-square overflow-hidden rounded-2xl bg-gradient-to-br from-[#efede7] to-[#e7e2ef] sm:m-3 sm:aspect-[1.12/0.92] sm:rounded-[1.45rem]">{imageUrl ? <img src={imageUrl} alt={product.title} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.055]" /> : <div className="flex h-full items-center justify-center text-xs font-semibold text-black/30">Image coming soon</div>}<div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/15 via-transparent to-white/10" />
                <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">{discountPct && <span className="rounded-full bg-lime-300 px-2.5 py-1 text-[10px] font-black text-[#171817]">-{discountPct}%</span>}{product.is_featured && <span className="rounded-full border border-white/50 bg-white/85 px-2.5 py-1 text-[10px] font-bold text-violet-800 backdrop-blur">Staff pick</span>}</div>{soldOut && <span className="absolute right-3 top-3 rounded-full bg-[#171817]/85 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur">Sold out</span>}
                <span className="absolute bottom-3 right-3 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-white text-[#171817] opacity-0 shadow-lg transition duration-300 group-hover:translate-y-0 group-hover:opacity-100"><ArrowUpRight className="h-4 w-4" /></span></div>
                <div className="min-w-0 px-2 pb-1 pt-3 sm:px-5 sm:pb-3 sm:pt-1"><div className="flex items-center justify-between gap-2"><span className="truncate text-[9px] font-black uppercase tracking-[0.12em] text-violet-700 sm:text-[10px] sm:tracking-[0.16em]">{product.category}{product.subcategory ? ` · ${product.subcategory}` : ''}</span><span className="hidden shrink-0 text-[10px] font-semibold text-black/35 sm:inline">{product.stock > 0 ? 'Ready to ship' : 'Unavailable'}</span></div><h3 className="mt-1.5 line-clamp-2 text-base font-black tracking-[-0.03em] transition group-hover:text-violet-800 sm:mt-2 sm:line-clamp-1 sm:text-lg">{product.title}</h3>{product.description && <p className="mt-1 line-clamp-2 text-xs leading-4 text-black/48 sm:mt-1 sm:min-h-10 sm:text-xs sm:leading-5">{product.description}</p>}</div></Link>
              <div className="col-start-2 flex min-w-0 items-center justify-between gap-2 self-end px-2 pb-2.5 sm:col-auto sm:mt-auto sm:gap-3 sm:border-t sm:border-black/[0.06] sm:px-5 sm:py-3.5"><div className="flex min-w-0 items-baseline gap-1.5"><span className="truncate text-base font-black tracking-tight tabular-nums sm:text-lg">₹{product.price_inr.toLocaleString('en-IN')}</span>{product.compare_at_inr && product.compare_at_inr > product.price_inr && <span className="hidden truncate text-xs font-semibold text-black/35 line-through tabular-nums sm:inline">₹{product.compare_at_inr.toLocaleString('en-IN')}</span>}</div><button type="button" disabled={soldOut} onClick={() => addProductToCart(product)} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#171817] px-3 text-xs font-bold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-black/10 disabled:text-black/35 sm:h-10 sm:gap-1.5 sm:px-4 sm:text-xs">{soldOut ? 'Sold out' : 'Add'}{!soldOut && <Plus className="h-3.5 w-3.5 text-lime-300" />}</button></div>
            </motion.article>;
          })}</motion.div>}
        </section>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-neutral-950/30 p-3 backdrop-blur-xl sm:p-6">
          <div className="relative my-auto flex max-h-[min(92svh,900px)] w-full max-w-5xl flex-col overflow-hidden rounded-[1.75rem] border border-white/80 bg-[#f7f7f5]/90 shadow-[0_32px_100px_rgba(28,25,23,0.24)] backdrop-blur-2xl sm:rounded-[2rem]">
            <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-40 h-96 w-96 rounded-full bg-violet-200/50 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 left-1/4 h-80 w-80 rounded-full bg-amber-100/70 blur-3xl" />

            <div className="relative flex shrink-0 items-center justify-between border-b border-neutral-200/70 px-5 py-4 sm:px-8 sm:py-5">
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-500 text-white shadow-lg shadow-violet-500/20"><Package className="h-5 w-5" /></span>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-violet-700">Shubyte · Secure checkout</p>
                  <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-neutral-950 sm:text-2xl">Express checkout</h2>
                </div>
              </div>
              <button type="button" onClick={() => setCheckoutOpen(false)} aria-label="Close express checkout" className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 bg-white/70 text-neutral-500 transition hover:bg-white hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePlaceOrder} className="relative grid min-h-0 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_300px]">
              <div className="space-y-5 px-5 py-5 sm:px-8 sm:py-7">
                <div className="flex items-center gap-2 text-[11px] font-semibold text-neutral-500">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">✓</span><span>Bag</span>
                  <span className="h-px w-6 bg-neutral-200" />
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-white">2</span><span className="text-violet-700">Delivery</span>
                  <span className="h-px w-6 bg-neutral-200" />
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-400">3</span><span>Payment</span>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-neutral-950">Your delivery details</h3>
                  <p className="mt-1 text-xs leading-5 text-neutral-500">Confirm where we should send your order. Payment happens securely in the next step.</p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1.5 text-[11px] font-semibold text-neutral-600">Full name *<input required autoComplete="name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Your name" className={checkoutFieldClass} /></label>
                  <label className="block space-y-1.5 text-[11px] font-semibold text-neutral-600">Phone / WhatsApp *<input required type="tel" autoComplete="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="9876543210" className={checkoutFieldClass} /></label>
                </div>

                <label className="block space-y-1.5 text-[11px] font-semibold text-neutral-600">Email for order tracking *<input required type="email" autoComplete="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} placeholder="you@example.com" className={checkoutFieldClass} /></label>

                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-neutral-600">Delivery address *</label>
                    {savedAddress && <div className="inline-flex rounded-full border border-neutral-200 bg-white/70 p-1 text-[10px] font-semibold shadow-sm">
                      <button type="button" aria-pressed={addressMode === 'saved'} onClick={() => { addressChoiceTouchedRef.current = true; setAddressMode('saved'); setShippingAddress(savedAddress.shipping_address); setCity(savedAddress.city); setPincode(savedAddress.pincode); }} className={`rounded-full px-3 py-1.5 transition ${addressMode === 'saved' ? 'bg-violet-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900'}`}>Saved address</button>
                      <button type="button" aria-pressed={addressMode === 'new'} onClick={() => { addressChoiceTouchedRef.current = true; setAddressMode('new'); setShippingAddress(''); setCity(''); setPincode(''); }} className={`rounded-full px-3 py-1.5 transition ${addressMode === 'new' ? 'bg-violet-600 text-white shadow-sm' : 'text-neutral-500 hover:text-neutral-900'}`}>Add new</button>
                    </div>}
                  </div>
                  {savedAddress && addressMode === 'saved' && <p className="mb-2 rounded-xl border border-violet-200/80 bg-violet-50/70 px-3.5 py-2.5 text-xs leading-5 text-neutral-600">{savedAddress.shipping_address}{savedAddress.city ? `, ${savedAddress.city}` : ''}{savedAddress.pincode ? ` · ${savedAddress.pincode}` : ''}</p>}
                  <input required autoComplete="street-address" value={shippingAddress} onChange={(e) => { addressChoiceTouchedRef.current = true; setShippingAddress(e.target.value); }} placeholder="House, street, area" className={checkoutFieldClass} />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1.5 text-[11px] font-semibold text-neutral-600">City *<input required autoComplete="address-level2" value={city} onChange={(e) => { addressChoiceTouchedRef.current = true; setCity(e.target.value); }} placeholder="City" className={checkoutFieldClass} /></label>
                  <label className="block space-y-1.5 text-[11px] font-semibold text-neutral-600">PIN code *<input required autoComplete="postal-code" inputMode="numeric" value={pincode} onChange={(e) => { addressChoiceTouchedRef.current = true; setPincode(e.target.value); }} placeholder="Postal code" className={checkoutFieldClass} /></label>
                </div>
              </div>

              <aside className="border-t border-neutral-200/70 bg-white/55 px-5 py-5 sm:px-8 lg:border-l lg:border-t-0 lg:px-6 lg:py-7">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-neutral-950">Order summary</h3>
                  <span className="rounded-full border border-violet-100 bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-700">{totalItems} items</span>
                </div>
                <div className="mt-4 space-y-3 border-b border-neutral-200/80 pb-4">
                  {cart.map((item, index) => <div key={`${item.product_id}-${index}`} className="flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0"><p className="truncate font-semibold text-neutral-800">{item.title}</p><p className="mt-1 text-neutral-400">Qty {item.quantity}</p></div>
                    <span className="shrink-0 font-semibold text-neutral-800">₹{(item.price_inr * item.quantity).toLocaleString('en-IN')}</span>
                  </div>)}
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-neutral-500"><span>Subtotal</span><span>₹{subtotalInr.toLocaleString('en-IN')}</span></div>
                <div className="mt-2 flex items-end justify-between gap-3"><span className="text-sm font-semibold text-neutral-900">Total</span><span className="text-2xl font-semibold tracking-tight tabular-nums text-neutral-950">₹{subtotalInr.toLocaleString('en-IN')}</span></div>

                {orderNotice?.type === 'err' && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-700">{orderNotice.text}</p>}

                <p className="mt-4 rounded-xl border border-violet-100 bg-violet-50/65 px-3.5 py-3 text-xs leading-5 text-neutral-600">Continue to secure Razorpay checkout to complete your order.</p>
                <div className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-neutral-200/70 bg-white/65 px-3.5 py-3 text-[10px] leading-4 text-neutral-500">
                  <div className="flex items-start gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><span>Totals and stock are verified securely.</span></div>
                  {isSignedIn && <Link href="/profile" className="shrink-0 font-semibold text-violet-700 hover:underline">Edit saved</Link>}
                </div>
                <button type="submit" disabled={submittingOrder} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(109,40,217,0.22)] transition hover:-translate-y-0.5 hover:from-violet-700 hover:to-indigo-700 disabled:translate-y-0 disabled:opacity-50">
                  {submittingOrder && <Loader2 className="h-4 w-4 animate-spin" />}{isSignedIn ? `Continue to payment · ₹${subtotalInr.toLocaleString('en-IN')}` : `Sign in to pay · ₹${subtotalInr.toLocaleString('en-IN')}`}
                </button>
                <p className="mt-3 text-center text-[10px] text-neutral-400">Secure payment · UPI · Cards · Wallets</p>
              </aside>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
