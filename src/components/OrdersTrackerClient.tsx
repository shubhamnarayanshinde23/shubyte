'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Package,
  Truck,
  Clock,
  ExternalLink,
  LogOut,
  Radio,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { Order, OrderEvent } from '@/lib/types';

interface Props {
  userId: string;
  userEmail: string;
  initialOrders: Order[];
  initialEvents: OrderEvent[];
}

const STEPS = [
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'packed', label: 'Packed' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'out_for_delivery', label: 'Out for Delivery' },
  { key: 'delivered', label: 'Delivered' },
] as const;

export default function OrdersTrackerClient({
  userId,
  userEmail,
  initialOrders,
  initialEvents,
}: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [events, setEvents] = useState<OrderEvent[]>(initialEvents);
  const [isLive, setIsLive] = useState(false);

  useEffect(() => {
    const channel = supabase
      .channel(`orders-live-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setOrders((prev) => [payload.new as Order, ...prev]);
          } else if (payload.eventType === 'UPDATE') {
            setOrders((prev) =>
              prev.map((o) => (o.id === (payload.new as Order).id ? (payload.new as Order) : o))
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'order_events',
        },
        (payload) => {
          const newEvent = payload.new as OrderEvent;
          setEvents((prev) => [newEvent, ...prev]);
        }
      )
      .subscribe((status) => {
        setIsLive(status === 'SUBSCRIBED');
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, userId]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/');
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800 bg-zinc-950/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="flex items-center gap-1.5 rounded-full border border-zinc-800 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Storefront
            </Link>
            <div>
              <h1 className="text-lg font-bold">My Orders</h1>
              <p className="text-xs text-zinc-500">{userEmail}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs sm:inline-flex ${
                isLive
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-zinc-800 text-zinc-400'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              {isLive ? 'Live Tracking On' : 'Connecting...'}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center gap-1.5 rounded-full border border-zinc-800 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10">
        {orders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-zinc-800 p-12 text-center">
            <Package className="mx-auto h-10 w-10 text-zinc-600" />
            <h2 className="mt-4 text-lg font-semibold">No orders yet</h2>
            <p className="mt-1 text-sm text-zinc-400">
              When you place an order on Shubyte, live tracking will appear here.
            </p>
            <Link
              href="/"
              className="mt-6 inline-block rounded-full bg-indigo-500 px-6 py-2 text-sm font-medium text-white transition hover:bg-indigo-400"
            >
              Start Shopping
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            {orders.map((order) => {
              const stepIdx = STEPS.findIndex((s) => s.key === order.fulfillment_status);
              const orderTimeline = events.filter((ev) => ev.order_id === order.id);

              return (
                <article
                  key={order.id}
                  className="rounded-3xl border border-zinc-800 bg-zinc-900/50 p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
                    <div>
                      <div className="font-mono text-sm font-bold text-indigo-400">
                        {order.order_code}
                      </div>
                      <div className="mt-0.5 text-xs text-zinc-400">
                        Placed{' '}
                        {new Date(order.created_at).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold">
                        ₹{order.total_inr.toLocaleString('en-IN')}
                      </div>
                      <span className="inline-block rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs capitalize text-zinc-300">
                        Payment: {order.payment_status}
                      </span>
                    </div>
                  </div>

                  {order.fulfillment_status === 'cancelled' ? (
                    <div className="my-5 rounded-xl bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
                      This order has been cancelled.
                    </div>
                  ) : (
                    <div className="my-6 grid grid-cols-5 gap-2">
                      {STEPS.map((step, i) => {
                        const completed = i <= stepIdx;
                        return (
                          <div key={step.key} className="text-center">
                            <div
                              className={`mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full border ${
                                completed
                                  ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300'
                                  : 'border-zinc-800 bg-zinc-950 text-zinc-600'
                              }`}
                            >
                              {completed ? (
                                <CheckCircle2 className="h-4 w-4" />
                              ) : (
                                <Clock className="h-4 w-4" />
                              )}
                            </div>
                            <span
                              className={`text-[11px] font-medium ${
                                completed ? 'text-zinc-200' : 'text-zinc-500'
                              }`}
                            >
                              {step.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {(order.courier_name || order.tracking_url) && (
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-xs">
                      <div className="flex items-center gap-2 text-zinc-300">
                        <Truck className="h-4 w-4 text-indigo-400" />
                        <span>
                          Courier: <strong>{order.courier_name || 'Assigned'}</strong>
                          {order.tracking_number ? ` · ${order.tracking_number}` : ''}
                        </span>
                      </div>
                      {order.tracking_url && (
                        <a
                          href={order.tracking_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-indigo-400 hover:text-indigo-300"
                        >
                          Track Package
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  )}

                  {orderTimeline.length > 0 && (
                    <div className="mt-4 border-t border-zinc-800 pt-4">
                      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Tracking Updates
                      </h3>
                      <div className="space-y-2.5">
                        {orderTimeline.map((ev) => (
                          <div key={ev.id} className="flex items-start justify-between text-xs">
                            <div>
                              <span className="font-medium capitalize text-zinc-200">
                                {ev.status.replace(/_/g, ' ')}
                              </span>
                              {ev.note && <span className="text-zinc-400"> — {ev.note}</span>}
                            </div>
                            <span className="shrink-0 text-zinc-500">
                              {new Date(ev.created_at).toLocaleString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}