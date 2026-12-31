'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  Clock3,
  MapPin,
  Package,
  PackageCheck,
  Search,
  ShieldCheck,
  Truck,
  UserRound,
  Zap,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  formatPaymentMethod,
  formatTrackingStatus,
  resolvePaymentStatus,
  type OrderRecord,
} from '@/lib/order-display';

type StatusFilter =
  | 'all'
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

const FILTER_TABS: Array<{ key: StatusFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'packed', label: 'Packed' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'pending', label: 'Pending' },
  { key: 'cancelled', label: 'Cancelled' },
];

const TRACKING_STEPS = [
  { key: 'confirmed', label: 'Confirmed', icon: ClipboardCheck },
  { key: 'packed', label: 'Packed', icon: PackageCheck },
  { key: 'shipped', label: 'Shipped', icon: Package },
  { key: 'out_for_delivery', label: 'On the way', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: CheckCircle2 },
] as const;

const PAYMENT_STYLES = {
  paid: 'bg-emerald-500/10 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  pending: 'bg-amber-500/10 text-amber-800 ring-1 ring-inset ring-amber-600/20',
  failed: 'bg-rose-500/10 text-rose-700 ring-1 ring-inset ring-rose-600/20',
  refunded: 'bg-neutral-500/10 text-neutral-700 ring-1 ring-inset ring-neutral-500/20',
} as const;

const ORDER_STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
  confirmed: 'bg-violet-50 text-violet-800 ring-1 ring-inset ring-violet-200',
  packed: 'bg-violet-50 text-violet-800 ring-1 ring-inset ring-violet-200',
  shipped: 'bg-indigo-50 text-indigo-800 ring-1 ring-inset ring-indigo-200',
  out_for_delivery: 'bg-lime-100 text-lime-900 ring-1 ring-inset ring-lime-300',
  delivered: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200',
  cancelled: 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-200',
};

function OrdersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = useMemo(() => createClient(), []);
  const placedCode = searchParams.get('placed')?.trim() || '';

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadOrders() {
      setLoading(true);
      setError(null);

      try {
        const res = await fetch('/api/orders', {
          credentials: 'include',
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));

        if (!active) return;

        if (res.status === 401) {
          router.replace('/login?next=/orders');
          return;
        }

        if (!res.ok) {
          setError(data?.error ?? 'Unable to load your orders.');
          setOrders([]);
          setLoading(false);
          return;
        }

        const list: OrderRecord[] = Array.isArray(data?.orders) ? data.orders : [];
        setOrders(list);

        if (placedCode) {
          const match = list.find((o) => o.order_code === placedCode);
          if (match) {
            setExpandedIds((prev) => ({ ...prev, [match.id]: true }));
          }
        }
        setLoading(false);
      } catch {
        if (!active) return;
        setError('Network error while loading orders.');
        setLoading(false);
      }
    }

    loadOrders();
    return () => {
      active = false;
    };
  }, [router, placedCode]);

  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    void supabase.auth.getUser().then(({ data: { user } }) => {
      if (!active || !user) return;

      channel = supabase
        .channel(`customer-order-updates-${user.id}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'orders',
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            const updatedOrder = payload.new as OrderRecord;
            setOrders((current) =>
              current.map((order) =>
                order.id === updatedOrder.id ? { ...order, ...updatedOrder } : order
              )
            );
          }
        )
        .subscribe();
    }).catch(() => {
      // The orders API remains available if realtime auth cannot initialize.
    });

    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [supabase]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: orders.length };
    for (const order of orders) {
      const key = (order.status ?? 'pending').toLowerCase();
      map[key] = (map[key] ?? 0) + 1;
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesStatus =
        statusFilter === 'all' || (order.status ?? '').toLowerCase() === statusFilter;
      if (!matchesStatus) return false;

      if (!needle) return true;
      const inCode = order.order_code.toLowerCase().includes(needle);
      const inAddress = (order.shipping_address ?? '').toLowerCase().includes(needle);
      const inItems = Array.isArray(order.items)
        ? order.items.some((item) => item.title.toLowerCase().includes(needle))
        : false;
      return inCode || inAddress || inItems;
    });
  }, [orders, statusFilter, query]);

  const placedOrder = useMemo(
    () => orders.find((o) => o.order_code === placedCode) ?? null,
    [orders, placedCode]
  );

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleCopy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => {
        setCopiedCode((curr) => (curr === code ? null : curr));
      }, 1600);
    } catch {
      // Clipboard unavailable
    }
  }

  function dismissPlacedBanner() {
    router.replace('/orders', { scroll: false });
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#f4f3ef] text-[#171817]">
      <div aria-hidden="true" className="pointer-events-none absolute -top-64 right-[-8rem] h-[34rem] w-[34rem] rounded-full bg-violet-200/35 blur-[110px]" />
      <div aria-hidden="true" className="pointer-events-none absolute left-[-15rem] top-[40rem] h-[30rem] w-[30rem] rounded-full bg-lime-200/30 blur-[100px]" />

      <header className="sticky top-0 z-30 border-b border-black/[0.07] bg-[#f4f3ef]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/" className="group flex items-center gap-2.5" aria-label="Back to Shubyte storefront">
            <span className="flex h-9 w-9 items-center justify-center rounded-[1rem] bg-[#171817] text-lime-300 transition group-hover:-rotate-6">
              <Zap className="h-4 w-4 fill-current" />
            </span>
            <span className="text-base font-black tracking-[-0.06em]">shu<span className="text-violet-700">byte</span><span className="text-lime-600">.</span></span>
          </Link>
          <span className="hidden text-[11px] font-bold uppercase tracking-[0.2em] text-black/35 sm:block">Your account · Orders</span>
          <Link href="/" className="inline-flex h-9 items-center gap-2 rounded-full bg-[#171817] px-4 text-xs font-bold text-white transition hover:bg-violet-700">
            <span>Continue shopping</span><ArrowUpRight className="h-3.5 w-3.5 text-lime-300" />
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-7 sm:px-6 sm:pt-10 lg:px-8">
        <div className="mb-5">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-black/45 transition hover:text-violet-700">
            <ArrowLeft className="h-3.5 w-3.5" /> Storefront
          </Link>
        </div>

        <section className="relative mb-6 overflow-hidden rounded-[2rem] bg-[#171817] px-5 py-7 text-white shadow-[0_28px_70px_-42px_rgba(23,24,23,0.7)] sm:px-8 sm:py-9">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-24 h-72 w-72 rounded-full border border-violet-300/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-1 top-[-5.5rem] h-56 w-56 rounded-full bg-violet-500/20 blur-3xl" />
          <div className="relative flex flex-col justify-between gap-7 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.17em] text-lime-200">
                <span className="h-1.5 w-1.5 rounded-full bg-lime-300 shadow-[0_0_12px_rgba(190,242,100,0.8)]" /> Order center
              </div>
              <h1 className="mt-4 text-4xl font-black tracking-[-0.075em] sm:text-5xl">Your orders<span className="text-violet-300">.</span></h1>
              <p className="mt-3 max-w-lg text-sm leading-6 text-white/55">Follow every delivery, check payment details, and find your order info in one place.</p>
            </div>
            <div className="flex min-w-[190px] items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-sm">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lime-300 text-[#171817]"><Package className="h-5 w-5" /></span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Total orders</p>
                <p className="mt-0.5 text-2xl font-black tabular-nums">{loading ? '—' : orders.length}</p>
              </div>
            </div>
          </div>
        </section>

        {placedCode && (
          <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} role="status" className="mb-5 flex flex-col justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white"><Check className="h-4 w-4" /></span>
              <div>
                <p className="text-sm font-bold text-emerald-950">Order placed successfully</p>
                <p className="mt-1 text-xs text-emerald-800">Order <span className="font-mono font-bold">{placedCode}</span>{placedOrder ? ` · ${formatPaymentMethod(placedOrder.payment_method)} · ${resolvePaymentStatus(placedOrder).label} · ${formatTrackingStatus(placedOrder.status).label}` : ''}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 pl-12 sm:pl-0">
              <button type="button" onClick={() => handleCopy(placedCode)} className="rounded-full border border-emerald-700/20 bg-white px-3.5 py-2 text-xs font-bold text-emerald-900 transition hover:bg-emerald-100">{copiedCode === placedCode ? 'Copied' : 'Copy code'}</button>
              <button type="button" onClick={dismissPlacedBanner} className="rounded-full px-3 py-2 text-xs font-semibold text-emerald-900/70 transition hover:bg-emerald-100">Dismiss</button>
            </div>
          </motion.section>
        )}

        <section className="mb-6 rounded-[1.6rem] border border-black/[0.07] bg-white/90 p-3 shadow-[0_12px_35px_-30px_rgba(23,24,23,0.3)] sm:p-4">
          <div className="mb-3 flex items-center gap-2 px-1 text-[10px] font-bold uppercase tracking-[0.17em] text-black/35">
            <ShieldCheck className="h-3.5 w-3.5 text-violet-600" /> Find an order
          </div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:pb-0">
              {FILTER_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                const count = counts[tab.key] ?? 0;
                return (
                  <button key={tab.key} type="button" onClick={() => setStatusFilter(tab.key)} aria-pressed={active} className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-xs font-bold transition ${active ? 'bg-[#171817] text-white shadow-sm' : 'bg-[#f5f4f0] text-black/55 hover:bg-violet-50 hover:text-violet-800'}`}>
                    <span>{tab.label}</span><span className={`font-mono text-[10px] tabular-nums ${active ? 'text-lime-300' : 'text-black/35'}`}>{count}</span>
                  </button>
                );
              })}
            </div>
            <label className="relative block w-full shrink-0 lg:w-64">
              <Search aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-black/35" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search orders" aria-label="Search orders" className="h-10 w-full rounded-full border border-black/[0.08] bg-[#f7f6f2] pl-10 pr-4 text-xs font-medium outline-none transition placeholder:text-black/35 focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-500/10" />
            </label>
          </div>
        </section>

        {loading && <div className="space-y-4" aria-label="Loading orders">{[0, 1, 2].map((idx) => <div key={idx} className="h-64 animate-pulse rounded-[1.7rem] border border-black/[0.06] bg-white/75" />)}</div>}

        {!loading && error && (
          <div role="alert" className="rounded-[1.7rem] border border-rose-200 bg-rose-50 p-6 text-rose-950 sm:p-8">
            <div className="flex items-start gap-3"><CircleHelp className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" /><div><p className="font-bold">Couldn’t load your orders</p><p className="mt-1 text-sm text-rose-800">{error}</p></div></div>
          </div>
        )}

        {!loading && !error && filteredOrders.length === 0 && (
          <div className="rounded-[1.7rem] border border-dashed border-black/15 bg-white/75 px-6 py-16 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-700"><Package className="h-6 w-6" /></span>
            <p className="mt-4 text-lg font-black tracking-tight">{orders.length === 0 ? 'No orders yet' : 'No matching orders'}</p>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-6 text-black/50">{orders.length === 0 ? 'Your orders and delivery updates will show up here after checkout.' : 'Try another search or choose a different status filter.'}</p>
            <div className="mt-6 flex items-center justify-center gap-3">
              {(query || statusFilter !== 'all') && <button type="button" onClick={() => { setQuery(''); setStatusFilter('all'); }} className="rounded-full border border-black/10 bg-white px-4 py-2.5 text-xs font-bold transition hover:border-violet-300 hover:text-violet-700">Reset filters</button>}
              <Link href="/" className="rounded-full bg-[#171817] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-violet-700">Explore the store</Link>
            </div>
          </div>
        )}

        <div className="space-y-4">
          <AnimatePresence mode="popLayout">
            {filteredOrders.map((order) => {
              const payment = resolvePaymentStatus(order);
              const tracking = formatTrackingStatus(order.status);
              const statusKey = order.status.toLowerCase();
              const items = Array.isArray(order.items) ? order.items : [];
              const isHighlighted = Boolean(placedCode && order.order_code === placedCode);
              const isCancelled = statusKey === 'cancelled';
              const isExpanded = expandedIds[order.id] ?? isHighlighted;
              const activeStepIndex = TRACKING_STEPS.findIndex((step) => step.key === statusKey);
              const progress = activeStepIndex < 0 ? 0 : activeStepIndex / (TRACKING_STEPS.length - 1) * 100;
              const createdAt = new Date(order.created_at);
              const hasDriverLocation = statusKey === 'out_for_delivery' &&
                typeof order.driver_latitude === 'number' &&
                typeof order.driver_longitude === 'number';
              const driverLatitude = hasDriverLocation ? order.driver_latitude! : 0;
              const driverLongitude = hasDriverLocation ? order.driver_longitude! : 0;
              const mapDelta = 0.012;
              const liveMapUrl = hasDriverLocation
                ? `https://www.openstreetmap.org/export/embed.html?bbox=${driverLongitude - mapDelta}%2C${driverLatitude - mapDelta}%2C${driverLongitude + mapDelta}%2C${driverLatitude + mapDelta}&layer=mapnik&marker=${driverLatitude}%2C${driverLongitude}`
                : null;

              return (
                <motion.article key={order.id} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, scale: 0.99 }} transition={{ duration: 0.3, ease: 'easeOut' }} className={`overflow-hidden rounded-[1.7rem] border bg-white shadow-[0_16px_40px_-34px_rgba(23,24,23,0.38)] transition ${isHighlighted ? 'border-violet-300 ring-4 ring-violet-500/[0.07]' : 'border-black/[0.07] hover:border-black/15'}`}>
                  <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-black/35">Order</span>
                        <h2 className="font-mono text-sm font-bold tracking-tight sm:text-base">{order.order_code}</h2>
                        <button type="button" onClick={() => handleCopy(order.order_code)} aria-label={`Copy order code ${order.order_code}`} className="inline-flex h-7 items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#f7f6f2] px-2.5 text-[10px] font-bold text-black/55 transition hover:border-violet-300 hover:text-violet-700">
                          <ClipboardCheck className="h-3 w-3" />{copiedCode === order.order_code ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-black/45">
                        <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" />{createdAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                        <span className="text-black/20">•</span><span>{items.length} {items.length === 1 ? 'item' : 'items'}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 border-t border-black/[0.06] pt-3 sm:justify-end sm:border-0 sm:pt-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <AnimatePresence mode="popLayout" initial={false}>
                          <motion.span key={`${order.id}-status-${statusKey}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} aria-live="polite" className={`rounded-full px-3 py-1.5 text-[10px] font-bold capitalize ${ORDER_STATUS_STYLES[statusKey] ?? ORDER_STATUS_STYLES.pending}`}>{statusKey.replace(/_/g, ' ')}</motion.span>
                        </AnimatePresence>
                        <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${PAYMENT_STYLES[payment.tone]}`}>{payment.label}</span>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-black tracking-tight tabular-nums">₹{Number(order.total_inr ?? 0).toLocaleString('en-IN')}</p>
                        <p className="text-[10px] font-semibold text-black/40">{formatPaymentMethod(order.payment_method)}</p>
                      </div>
                      <button type="button" onClick={() => toggleExpanded(order.id)} aria-expanded={isExpanded} aria-label={`${isExpanded ? 'Hide' : 'Show'} details for order ${order.order_code}`} className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition ${isExpanded ? 'border-violet-200 bg-violet-50 text-violet-700' : 'border-black/10 bg-white text-black/50 hover:border-violet-200 hover:text-violet-700'}`}>
                        <ChevronDown className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-black/[0.06] bg-[#fbfaf7] px-4 py-4 sm:px-5 sm:py-5">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                      <div><p className="text-[10px] font-black uppercase tracking-[0.17em] text-black/35">Delivery progress</p><p className="mt-1 text-sm font-bold">{tracking.label}</p></div>
                      {order.tracking_code ? <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.07] bg-white px-3 py-1.5 text-[10px] font-semibold text-black/55"><Truck className="h-3.5 w-3.5 text-violet-600" />Tracking <span className="font-mono font-bold text-black/80">{order.tracking_code}</span></span> : <span className="text-[10px] font-medium text-black/35">Tracking details appear after dispatch</span>}
                    </div>

                    {isCancelled ? (
                      <div className="flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800"><CircleHelp className="h-4 w-4 shrink-0" />This order was cancelled.</div>
                    ) : (
                      <div className="relative">
                        <div aria-hidden="true" className="absolute left-[10%] right-[10%] top-[17px] h-0.5 rounded-full bg-black/[0.08]" />
                        <motion.div aria-hidden="true" className="absolute left-[10%] top-[17px] h-0.5 rounded-full bg-gradient-to-r from-violet-600 to-lime-400" initial={false} animate={{ width: `${progress * 0.8}%` }} transition={{ duration: 0.65, ease: 'easeOut' }} />
                        <ol aria-label="Order delivery status" className="relative grid grid-cols-5">
                          {TRACKING_STEPS.map((step, index) => {
                            const Icon = step.icon;
                            const complete = activeStepIndex > index;
                            const current = activeStepIndex === index;
                            return (
                              <li key={step.key} aria-current={current ? 'step' : undefined} className="flex min-w-0 flex-col items-center text-center">
                                <span className={`relative z-10 flex h-[35px] w-[35px] items-center justify-center rounded-full border transition-colors ${complete ? 'border-violet-700 bg-violet-700 text-white' : current ? 'border-[#171817] bg-[#171817] text-lime-300 shadow-[0_0_0_5px_rgba(139,92,246,0.12)]' : 'border-black/10 bg-white text-black/30'}`}>
                                  {complete ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
                                </span>
                                <span className={`mt-2 max-w-full px-0.5 text-[9px] font-bold leading-tight sm:text-[10px] ${complete || current ? 'text-[#171817]' : 'text-black/35'}`}>{step.label}</span>
                              </li>
                            );
                          })}
                        </ol>
                      </div>
                    )}
                  </div>

                  {statusKey === 'out_for_delivery' && (
                    <div className="border-t border-black/[0.06] bg-white px-4 py-4 sm:px-5">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2"><MapPin className="h-4 w-4 text-violet-700" /><p className="text-[10px] font-black uppercase tracking-[0.16em] text-black/45">Live delivery location</p></div>
                        {order.driver_location_updated_at && <span className="text-[10px] font-semibold text-black/40">Updated {new Date(order.driver_location_updated_at).toLocaleTimeString()}</span>}
                      </div>
                      {liveMapUrl ? (
                        <>
                          <iframe title={`Live delivery location for order ${order.order_code}`} src={liveMapUrl} loading="lazy" referrerPolicy="no-referrer" className="h-52 w-full rounded-2xl border border-black/[0.07] bg-[#f4f3ef] sm:h-60" />
                          <a href={`https://www.openstreetmap.org/?mlat=${driverLatitude}&mlon=${driverLongitude}#map=16/${driverLatitude}/${driverLongitude}`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-violet-700 hover:text-violet-900">Open map <ArrowUpRight className="h-3 w-3" /></a>
                        </>
                      ) : (
                        <div className="flex min-h-24 items-center gap-3 rounded-2xl border border-dashed border-violet-200 bg-violet-50/60 px-4 py-3 text-xs leading-5 text-black/50"><MapPin className="h-4 w-4 shrink-0 text-violet-600" />Waiting for the delivery person to start sharing their GPS location.</div>
                      )}
                    </div>
                  )}

                  <AnimatePresence initial={false}>
                    {isExpanded && (
                      <motion.div key="order-details" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: 'easeOut' }} className="overflow-hidden">
                        <div className="grid gap-4 border-t border-black/[0.06] p-4 sm:p-5 lg:grid-cols-[1.2fr_0.8fr]">
                          <div className="rounded-2xl border border-black/[0.07] bg-white p-4">
                            <div className="mb-2 flex items-center justify-between"><p className="text-[10px] font-black uppercase tracking-[0.16em] text-black/35">Items in this order</p><span className="rounded-full bg-[#f4f3ef] px-2.5 py-1 text-[10px] font-bold text-black/45">{items.length} total</span></div>
                            {items.length > 0 ? <ul className="divide-y divide-black/[0.06]">{items.map((item, idx) => <li key={`${item.product_id}-${idx}`} className="flex items-center justify-between gap-4 py-3 text-sm">
                              <div className="min-w-0"><p className="truncate font-bold">{item.title}</p><p className="mt-1 text-[10px] font-medium text-black/40">Qty {item.quantity}{item.size ? ` · Size ${item.size}` : ''}{item.color ? ` · ${item.color}` : ''}</p></div>
                              <span className="shrink-0 text-xs font-bold tabular-nums">₹{Number(item.line_total_inr ?? Number(item.unit_price_inr ?? 0) * item.quantity).toLocaleString('en-IN')}</span>
                            </li>)}</ul> : <p className="py-4 text-xs text-black/45">Item details aren’t available for this order.</p>}
                          </div>
                          <div className="space-y-3">
                            <div className="rounded-2xl border border-black/[0.07] bg-white p-4">
                              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-black/35">Delivery address</p>
                              {order.shipping_address ? <div className="mt-3 flex gap-2.5 text-xs leading-5 text-black/65"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" /><p>{order.customer_name && <span className="font-bold text-black">{order.customer_name}<br /></span>}{order.shipping_address}{order.city ? `, ${order.city}` : ''}{order.pincode ? ` · ${order.pincode}` : ''}</p></div> : <p className="mt-3 text-xs text-black/40">No address attached to this order.</p>}
                            </div>
                            {order.provider_payment_id && <div className="rounded-2xl border border-black/[0.07] bg-white p-4"><p className="text-[10px] font-black uppercase tracking-[0.16em] text-black/35">Payment reference</p><p className="mt-2 break-all font-mono text-[11px] text-black/60">{order.provider_payment_id}</p></div>}
                            <div className="flex items-start gap-2 rounded-2xl bg-violet-50 px-4 py-3 text-[10px] leading-5 text-violet-900"><UserRound className="mt-0.5 h-3.5 w-3.5 shrink-0" /><p>Need help with this order? Keep your order code handy when contacting support.</p></div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

function OrdersFallback() {
  return (
    <div className="min-h-screen bg-[#f4f3ef] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="h-12 w-56 animate-pulse rounded-full bg-black/10" />
        <div className="h-48 animate-pulse rounded-[2rem] bg-[#171817]/10" />
        <div className="h-64 animate-pulse rounded-[1.7rem] bg-white/80" />
      </div>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<OrdersFallback />}>
      <OrdersContent />
    </Suspense>
  );
}
