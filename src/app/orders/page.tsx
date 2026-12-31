'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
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
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'packed', label: 'Packed' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'out_for_delivery', label: 'In Transit' },
  { key: 'delivered', label: 'Delivered' },
] as const;

const PAYMENT_STYLES = {
  paid: 'bg-emerald-500/10 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  pending: 'bg-amber-500/10 text-amber-800 ring-1 ring-inset ring-amber-600/20',
  failed: 'bg-rose-500/10 text-rose-700 ring-1 ring-inset ring-rose-600/20',
  refunded: 'bg-neutral-500/10 text-neutral-700 ring-1 ring-inset ring-neutral-500/20',
} as const;

const ORDER_STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
  confirmed: 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-200',
  packed: 'bg-violet-50 text-violet-800 ring-1 ring-inset ring-violet-200',
  shipped: 'bg-indigo-50 text-indigo-800 ring-1 ring-inset ring-indigo-200',
  out_for_delivery: 'bg-cyan-50 text-cyan-800 ring-1 ring-inset ring-cyan-200',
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

  const totalSpent = useMemo(
    () =>
      orders
        .filter((o) => {
          const p = resolvePaymentStatus(o);
          return p.tone === 'paid' || o.status.toLowerCase() !== 'cancelled';
        })
        .reduce((sum, o) => sum + Number(o.total_inr ?? 0), 0),
    [orders]
  );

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
    <div className="min-h-screen bg-[#f7f7f5] text-neutral-950">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-neutral-200/80 bg-[#f7f7f5]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300/90 bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-800 shadow-2xs transition hover:border-neutral-950 hover:text-neutral-950"
            >
              <span aria-hidden="true">←</span>
              <span>Back to Storefront</span>
            </Link>
            <span className="hidden text-xs font-medium tracking-widest text-neutral-400 uppercase sm:inline">
              Shubyte / Orders
            </span>
          </div>

          <Link
            href="/"
            className="rounded-full bg-neutral-950 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-800"
          >
            Continue Shopping
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Hero + KPI Bento */}
        <section className="mb-7 grid gap-4 lg:grid-cols-12">
          <div className="rounded-3xl border border-neutral-200/90 bg-white p-6 shadow-2xs lg:col-span-7">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-neutral-400 uppercase">
              Order Ledger
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-neutral-950 sm:text-4xl">
              Your Orders
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-500">
              View order statuses, payment details, and itemized receipts in one place.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:col-span-5">
            <div className="flex flex-col justify-between rounded-3xl border border-neutral-200/90 bg-white p-5 shadow-2xs">
              <span className="text-xs font-medium text-neutral-500">Total Orders</span>
              <span className="mt-3 font-mono text-3xl font-semibold tracking-tight tabular-nums text-neutral-950">
                {loading ? '—' : orders.length}
              </span>
            </div>
            <div className="flex flex-col justify-between rounded-3xl border border-neutral-950 bg-neutral-950 p-5 text-white shadow-sm">
              <span className="text-xs font-medium text-neutral-400">Cumulative Value</span>
              <span className="mt-3 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
                {loading ? '—' : `₹${totalSpent.toLocaleString('en-IN')}`}
              </span>
            </div>
          </div>
        </section>

        {/* Placed Order Confirmation Toast Banner */}
        {placedCode && (
          <section
            role="status"
            className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-emerald-600/20 bg-emerald-50/90 px-5 py-4 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-semibold text-white">
                ✓
              </span>
              <div>
                <p className="text-sm font-semibold text-emerald-950">
                  Order placed · <span className="font-mono">{placedCode}</span>
                </p>
                <p className="mt-0.5 text-xs text-emerald-800">
                  {placedOrder
                    ? `${formatPaymentMethod(placedOrder.payment_method)} · ${resolvePaymentStatus(placedOrder).label} · ${formatTrackingStatus(placedOrder.status).label}`
                    : 'Order recorded. Refresh in a moment if payment settlement is still syncing.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy(placedCode)}
                className="rounded-full border border-emerald-700/25 bg-white px-3.5 py-1.5 text-xs font-medium text-emerald-900 transition hover:bg-emerald-100"
              >
                {copiedCode === placedCode ? 'Copied' : 'Copy Code'}
              </button>
              <button
                type="button"
                onClick={dismissPlacedBanner}
                className="rounded-full px-3 py-1.5 text-xs font-medium text-emerald-900/75 transition hover:bg-emerald-200/60 hover:text-emerald-950"
              >
                Dismiss
              </button>
            </div>
          </section>
        )}

        {/* Filter Pills + Search */}
        <section className="mb-6 flex flex-col gap-3 rounded-2xl border border-neutral-200/90 bg-white p-3 shadow-2xs md:flex-row md:items-center md:justify-between">
          <div className="flex gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {FILTER_TABS.map((tab) => {
              const active = statusFilter === tab.key;
              const count = counts[tab.key] ?? 0;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                    active
                      ? 'bg-neutral-950 text-white'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      active ? 'bg-white/15 text-white' : 'bg-neutral-100 text-neutral-500'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-64">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code, item, address..."
              aria-label="Search orders"
              className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs text-neutral-900 placeholder:text-neutral-400 transition focus:border-neutral-950 focus:bg-white focus:outline-none"
            />
          </div>
        </section>

        {/* Loading State */}
        {loading && (
          <div className="space-y-4">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-44 animate-pulse rounded-3xl border border-neutral-200 bg-white/70"
              />
            ))}
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div
            role="alert"
            className="rounded-3xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900"
          >
            <p className="font-semibold">Couldn&apos;t load your orders</p>
            <p className="mt-1 text-rose-700">{error}</p>
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && filteredOrders.length === 0 && (
          <div className="rounded-3xl border border-dashed border-neutral-300 bg-white px-6 py-16 text-center">
            <p className="text-base font-semibold text-neutral-950">
              {orders.length === 0 ? 'No orders yet' : 'No matching orders'}
            </p>
            <p className="mx-auto mt-1.5 max-w-sm text-sm text-neutral-500">
              {orders.length === 0
                ? 'Order status and receipt details appear here after you place an order.'
                : 'Try clearing your search query or switching status filters.'}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              {query || statusFilter !== 'all' ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setStatusFilter('all');
                  }}
                  className="rounded-full border border-neutral-300 px-4 py-2 text-xs font-medium text-neutral-800 transition hover:bg-neutral-50"
                >
                  Reset Filters
                </button>
              ) : null}
              <Link
                href="/"
                className="rounded-full bg-neutral-950 px-5 py-2 text-xs font-medium text-white transition hover:bg-neutral-800"
              >
                Explore Storefront
              </Link>
            </div>
          </div>
        )}

        {/* Orders List */}
        <div className="space-y-4">
          <AnimatePresence mode="popLayout">
          {filteredOrders.map((order) => {
            const payment = resolvePaymentStatus(order);
            const tracking = formatTrackingStatus(order.status);
            const statusKey = order.status.toLowerCase();
            const items = Array.isArray(order.items) ? order.items : [];
            const isHighlighted = Boolean(placedCode && order.order_code === placedCode);
            const isCancelled = order.status.toLowerCase() === 'cancelled';
            const isExpanded = expandedIds[order.id] ?? isHighlighted;

            const activeStepIndex = TRACKING_STEPS.findIndex(
              (s) => s.key === order.status.toLowerCase()
            );

            return (
              <motion.article
                key={order.id}
                layout
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8, scale: 0.99 }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                className={`rounded-3xl border bg-white transition ${
                  isHighlighted
                    ? 'border-neutral-950 ring-4 ring-neutral-950/5'
                    : 'border-neutral-200/90 hover:border-neutral-300'
                }`}
              >
                {/* Top Row */}
                <div className="flex flex-wrap items-start justify-between gap-4 px-6 pt-5 pb-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-mono text-sm font-semibold text-neutral-950 sm:text-base">
                        {order.order_code}
                      </h2>
                      <button
                        type="button"
                        onClick={() => handleCopy(order.order_code)}
                        className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-medium text-neutral-600 transition hover:border-neutral-300 hover:text-neutral-950"
                      >
                        {copiedCode === order.order_code ? 'Copied' : 'Copy'}
                      </button>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                          key={`${order.id}-status-${statusKey}`}
                          initial={{ opacity: 0, y: 5, scale: 0.92 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.94 }}
                          transition={{ duration: 0.22 }}
                          aria-live="polite"
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ORDER_STATUS_STYLES[statusKey] ?? ORDER_STATUS_STYLES.pending}`}
                        >
                          {statusKey.replace(/_/g, ' ')}
                        </motion.span>
                      </AnimatePresence>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${PAYMENT_STYLES[payment.tone]}`}
                      >
                        {payment.label}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-500">
                      {new Date(order.created_at).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                      {' · '}
                      {items.length} {items.length === 1 ? 'item' : 'items'}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-xl font-semibold tracking-tight tabular-nums text-neutral-950">
                        ₹{Number(order.total_inr ?? 0).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] font-medium text-neutral-500">
                        {formatPaymentMethod(order.payment_method)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleExpanded(order.id)}
                      aria-expanded={isExpanded}
                      className="rounded-xl border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50 hover:text-neutral-950"
                    >
                      {isExpanded ? 'Hide' : 'Details'}
                    </button>
                  </div>
                </div>

                {/* Shipment Stepper */}
                <div className="border-t border-neutral-100 px-6 py-4">
                  <div className="mb-2.5 flex items-center justify-between text-xs">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={`${order.id}-${order.status}-tracking-label`}
                        initial={{ opacity: 0, x: -5 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 5 }}
                        transition={{ duration: 0.2 }}
                        className="font-medium text-neutral-800"
                      >
                        {tracking.label}
                      </motion.span>
                    </AnimatePresence>
                    {order.tracking_code ? (
                      <span className="font-mono text-[11px] text-neutral-500">
                        AWB: {order.tracking_code}
                      </span>
                    ) : (
                      <span className="text-[11px] text-neutral-400">Tracking assigned on dispatch</span>
                    )}
                  </div>

                  {isCancelled ? (
                    <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                      This order was cancelled.
                    </div>
                  ) : (
                    <div className="grid grid-cols-5 gap-2">
                      {TRACKING_STEPS.map((step, idx) => {
                        const completed = activeStepIndex >= idx || tracking.stepIndex > idx + 1;
                        return (
                          <div key={step.key} className="space-y-1.5">
                            <div className="h-1.5 overflow-hidden rounded-full bg-neutral-200">
                              <motion.div
                                className="h-full rounded-full bg-neutral-950"
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: completed ? 1 : 0 }}
                                transition={{ duration: 0.42, delay: completed ? idx * 0.06 : 0, ease: 'easeOut' }}
                                style={{ originX: 0 }}
                              />
                            </div>
                            <span
                              className={`block truncate text-[10px] font-medium ${
                                completed ? 'text-neutral-900' : 'text-neutral-400'
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Expandable Items & Delivery Receipt */}
                {isExpanded && (
                  <div className="border-t border-neutral-100 bg-neutral-50/60 px-6 py-4">
                    {items.length > 0 && (
                      <ul className="divide-y divide-neutral-200/70 rounded-2xl border border-neutral-200/80 bg-white px-4">
                        {items.map((item, idx) => (
                          <li
                            key={`${item.product_id}-${idx}`}
                            className="flex items-center justify-between gap-4 py-3 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-neutral-950">{item.title}</p>
                              <p className="text-xs text-neutral-500">
                                Qty {item.quantity}
                                {item.size ? ` · Size ${item.size}` : ''}
                                {item.color ? ` · ${item.color}` : ''}
                              </p>
                            </div>
                            <span className="shrink-0 font-medium tabular-nums text-neutral-950">
                              ₹
                              {Number(
                                item.line_total_inr ??
                                  Number(item.unit_price_inr ?? 0) * item.quantity
                              ).toLocaleString('en-IN')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600">
                      {order.shipping_address ? (
                        <p>
                          <span className="font-medium text-neutral-900">Deliver to:</span>{' '}
                          {order.customer_name ? `${order.customer_name} · ` : ''}
                          {order.shipping_address}
                          {order.city ? `, ${order.city}` : ''}
                          {order.pincode ? ` - ${order.pincode}` : ''}
                        </p>
                      ) : (
                        <span />
                      )}
                      {order.provider_payment_id && (
                        <span className="font-mono text-[11px] text-neutral-400">
                          Ref: {order.provider_payment_id}
                        </span>
                      )}
                    </div>
                  </div>
                )}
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
    <div className="min-h-screen bg-[#f7f7f5] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="h-12 w-56 animate-pulse rounded-full bg-neutral-200" />
        <div className="h-40 animate-pulse rounded-3xl bg-white" />
        <div className="h-48 animate-pulse rounded-3xl bg-white" />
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
