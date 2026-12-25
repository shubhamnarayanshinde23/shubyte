'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  CircleAlert,
  CreditCard,
  LockKeyhole,
  PackageCheck,
  Sparkles,
} from 'lucide-react';
import {
  clearCheckoutDraft,
  readCheckoutDraft,
  type CheckoutDraft,
} from '@/lib/checkout-draft';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

type IntentResponse = {
  intent_id: string;
  provider: 'razorpay';
  amount_inr: number;
  currency: string;
  razorpay_key_id?: string;
  provider_order_id?: string;
  customer?: {
    name?: string;
    email?: string;
    phone?: string;
  };
  error?: string;
};

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPayPage() {
  const router = useRouter();
  const [draft, setDraft] = useState<CheckoutDraft | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDraft(readCheckoutDraft());
      setLoaded(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const estimatedTotal = useMemo(() => {
    if (!draft) return 0;
    return draft.items.reduce(
      (sum, item) => sum + Number(item.price_inr ?? 0) * Number(item.quantity ?? 0),
      0
    );
  }, [draft]);

  async function finalizeWithServer(params: {
    intent: IntentResponse;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
  }) {
    if (!draft) return;

    const verifyRes = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        intent_id: params.intent.intent_id,
        gateway_method: 'razorpay',
        provider_order_id: params.providerOrderId,
        provider_payment_id: params.providerPaymentId,
        provider_signature: params.providerSignature,
        draft: {
          items: draft.items,
          customer_name: draft.customer_name,
          customer_email: draft.customer_email,
          customer_phone: draft.customer_phone,
          shipping_address: draft.shipping_address,
          city: draft.city,
          pincode: draft.pincode,
          notes: draft.notes,
        },
      }),
    });

    const verifyData = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok) {
      setError(verifyData?.error ?? 'Payment verification failed');
      setSubmitting(false);
      return;
    }

    clearCheckoutDraft();
    try {
      window.localStorage.setItem('shubyte_cart_v1', '[]');
      window.localStorage.removeItem('shubyte_cart');
      window.localStorage.removeItem('cart_items');
      window.dispatchEvent(
        new CustomEvent('shubyte:cart-updated', { detail: [] })
      );
    } catch (storageError) {
      console.warn('[checkout] Payment succeeded, but the local cart could not be cleared.', storageError);
    }
    const orderCode = encodeURIComponent(String(verifyData.order_code ?? ''));
    router.push(`/orders?placed=${orderCode}`);
  }

  async function handlePayWithRazorpay() {
    if (!draft || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const intentRes = await fetch('/api/payments/create-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ...draft,
          gateway_method: 'razorpay',
        }),
      });

      const intentData = (await intentRes.json().catch(() => ({}))) as IntentResponse;
      if (!intentRes.ok || !intentData.intent_id) {
        setError(intentData?.error ?? 'Could not initialize Razorpay checkout');
        setSubmitting(false);
        return;
      }

      if (!intentData.razorpay_key_id || !intentData.provider_order_id) {
        setError(
          'Razorpay keys are missing. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.local.'
        );
        setSubmitting(false);
        return;
      }

      const sdkLoaded = await loadRazorpayScript();
      if (!sdkLoaded || !window.Razorpay) {
        setError('Unable to load Razorpay SDK. Please disable blockers and retry.');
        setSubmitting(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: intentData.razorpay_key_id,
        amount: Math.round(Number(intentData.amount_inr || estimatedTotal) * 100),
        currency: intentData.currency || 'INR',
        name: 'Shubyte',
        description: `Order ${intentData.intent_id}`,
        order_id: intentData.provider_order_id,
        prefill: {
          name: intentData.customer?.name ?? draft.customer_name ?? '',
          email: intentData.customer?.email ?? draft.customer_email ?? '',
          contact: intentData.customer?.phone ?? draft.customer_phone ?? '',
        },
        theme: { color: '#0a0a0a' },
        modal: {
          ondismiss: () => setSubmitting(false),
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          await finalizeWithServer({
            intent: intentData,
            providerOrderId: response.razorpay_order_id,
            providerPaymentId: response.razorpay_payment_id,
            providerSignature: response.razorpay_signature,
          });
        },
      });

      rzp.open();
    } catch {
      setError('Network error while connecting to Razorpay.');
      setSubmitting(false);
    }
  }

  if (!loaded) {
    return (
      <main className="min-h-[100svh] bg-[#f7f7f5] px-5 py-10 text-neutral-950 sm:px-8">
        <div className="mx-auto max-w-5xl animate-pulse space-y-8">
          <div className="h-10 w-36 rounded-xl bg-slate-200" />
          <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
            <div className="h-[480px] rounded-[2rem] bg-white" />
            <div className="h-80 rounded-[2rem] bg-white" />
          </div>
        </div>
      </main>
    );
  }

  if (!draft) {
    return (
      <main className="relative isolate flex min-h-[100svh] items-center justify-center overflow-hidden bg-[#f7f7f5] px-5 py-12 text-neutral-950">
        <div aria-hidden="true" className="absolute -left-28 -top-32 -z-10 h-96 w-96 rounded-full bg-indigo-200/50 blur-3xl" />
        <div className="w-full max-w-lg rounded-[2rem] border border-neutral-200/80 bg-white p-8 text-center shadow-[0_24px_80px_rgba(15,23,42,0.08)] sm:p-10">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <CircleAlert className="h-7 w-7" />
          </div>
          <p className="mt-6 text-xs font-bold tracking-[0.2em] text-indigo-600 uppercase">Checkout session</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Your checkout has expired</h1>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            Your saved order details are no longer available. Return to your bag to start again.
          </p>
          <button
            type="button"
            onClick={() => router.push('/?checkout=1')}
            className="mt-7 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            Return to checkout <ArrowRight className="h-4 w-4" />
          </button>
          <Link href="/" className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" /> Back to store
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="relative isolate min-h-[100svh] overflow-hidden bg-[#f7f7f5] px-4 py-5 text-neutral-950 sm:px-8 sm:py-10">
      <div aria-hidden="true" className="pointer-events-none absolute -right-36 -top-48 -z-10 h-[34rem] w-[34rem] rounded-full bg-indigo-100/70 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-56 -left-40 -z-10 h-[30rem] w-[30rem] rounded-full bg-amber-100/70 blur-3xl" />

      <div className="mx-auto max-w-6xl pb-28 sm:pb-10">
        <header className="mb-6 flex items-center justify-between sm:mb-10">
          <Link href="/" className="inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-950 text-white shadow-lg shadow-neutral-900/15">
              <Sparkles className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight">shubyte<span className="text-indigo-600">.</span></span>
          </Link>
          <div className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white/80 px-3.5 py-2 text-xs font-semibold text-neutral-700 shadow-sm">
            <LockKeyhole className="h-3.5 w-3.5 text-emerald-600" /> Secure checkout
          </div>
        </header>

        <div className="mb-7 flex items-center gap-2 text-[10px] font-semibold sm:mb-10 sm:gap-3 sm:text-xs">
          <span className="flex items-center gap-2 text-neutral-400"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-4 w-4" /></span>Bag</span>
          <span className="h-px min-w-5 flex-1 bg-neutral-200 sm:max-w-16" />
          <span className="flex items-center gap-2 text-neutral-400"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-4 w-4" /></span>Delivery</span>
          <span className="h-px min-w-5 flex-1 bg-neutral-200 sm:max-w-16" />
          <span className="flex items-center gap-2 text-neutral-950"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-950 text-white">3</span>Payment</span>
        </div>

        <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_390px] lg:gap-8">
          <section className="min-w-0 rounded-[1.5rem] border border-neutral-200/80 bg-white p-4 shadow-[0_20px_60px_rgba(24,24,27,0.055)] sm:rounded-[1.75rem] sm:p-7 lg:p-9">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold tracking-[0.18em] text-indigo-600 uppercase">One last step</p>
                <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Review your order</h1>
                <p className="mt-2 max-w-lg text-sm leading-6 text-neutral-500">Does everything look right? You’ll finish with a secure payment in just a moment.</p>
              </div>
              <button
                type="button"
                onClick={() => router.push('/?checkout=1')}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-neutral-200 px-3 py-2 text-[11px] font-semibold text-neutral-600 transition hover:border-neutral-400 hover:bg-neutral-50 sm:gap-2 sm:px-4 sm:py-2.5 sm:text-xs"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Edit details
              </button>
            </div>

            <div className="mt-6 flex min-w-0 items-start gap-3 rounded-2xl border border-neutral-200/70 bg-[#f8f8f6] p-3.5 sm:mt-8 sm:gap-4 sm:p-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-neutral-950 shadow-sm ring-1 ring-neutral-200/70"><PackageCheck className="h-5 w-5" /></span>
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-slate-900">Delivering to {draft.customer_name || 'Customer'}</p>
                <p className="mt-1 break-words text-sm leading-5 text-slate-500">{draft.shipping_address}{draft.city ? `, ${draft.city}` : ''}{draft.pincode ? ` · ${draft.pincode}` : ''}</p>
                {draft.customer_phone && <p className="mt-2 text-xs font-medium text-slate-400">{draft.customer_phone}</p>}
              </div>
            </div>

            <div className="mt-7 sm:mt-9">
              <div className="mb-4 flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight">Your items</h2>
                  <p className="mt-1 text-xs text-slate-400">{draft.items.length} {draft.items.length === 1 ? 'item' : 'items'} in your order</p>
                </div>
                <Link href="/" className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">Continue shopping</Link>
              </div>
              <ul className="divide-y divide-neutral-100">
                {draft.items.map((item, idx) => (
                  <li key={`${item.product_id}-${item.size ?? ''}-${item.color ?? ''}-${idx}`} className="flex items-center justify-between gap-2 py-4 first:pt-1 last:pb-1 sm:gap-4">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-neutral-100 to-indigo-50 text-sm font-bold text-neutral-500">{String(idx + 1).padStart(2, '0')}</span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">{item.title || item.product_id}</p>
                        <p className="mt-1 text-xs text-slate-400">Qty {item.quantity}{item.size ? ` · ${item.size}` : ''}{item.color ? ` · ${item.color}` : ''}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-slate-800">₹{(Number(item.price_inr ?? 0) * item.quantity).toLocaleString('en-IN')}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 rounded-2xl bg-neutral-950 p-4 text-white sm:mt-8 sm:p-5 sm:flex sm:items-center sm:justify-between sm:gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-indigo-200"><CreditCard className="h-5 w-5" /></span>
                <div>
                  <p className="text-sm font-semibold">Secure payment powered by Razorpay</p>
                  <p className="mt-1 text-xs text-slate-400">UPI, cards, netbanking &amp; wallets</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5 sm:mt-0 sm:justify-end">
                {['UPI', 'VISA', 'RuPay', 'Wallets'].map((method) => <span key={method} className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-1 text-[10px] font-bold tracking-wide text-slate-300">{method}</span>)}
              </div>
            </div>
          </section>

          <aside className="rounded-[1.5rem] border border-neutral-200/80 bg-white p-4 shadow-[0_20px_60px_rgba(24,24,27,0.055)] sm:rounded-[1.75rem] sm:p-6 lg:sticky lg:top-8">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold tracking-tight">Order total</h2>
              <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-bold tracking-[0.14em] text-indigo-700 uppercase">{draft.items.length} items</span>
            </div>
            <div className="mt-6 space-y-3 text-sm">
              <div className="flex justify-between text-slate-500"><span>Items subtotal</span><span>₹{estimatedTotal.toLocaleString('en-IN')}</span></div>
            </div>
            <div className="my-5 border-t border-dashed border-slate-200" />
            <div className="flex items-end justify-between gap-3">
              <div><p className="text-sm font-semibold text-slate-700">Payable now</p><p className="mt-1 text-xs text-slate-400">Based on current item prices</p></div>
              <span className="text-3xl font-semibold tracking-[-0.04em] tabular-nums">₹{estimatedTotal.toLocaleString('en-IN')}</span>
            </div>

            {error && (
              <div role="alert" className="mt-5 flex gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm leading-5 text-rose-700">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={handlePayWithRazorpay}
              className="group mt-6 hidden w-full items-center justify-between rounded-2xl bg-indigo-600 px-5 py-4 text-left text-white shadow-[0_12px_28px_rgba(79,70,229,0.2)] transition hover:-translate-y-0.5 hover:bg-indigo-700 hover:shadow-[0_16px_34px_rgba(79,70,229,0.28)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:translate-y-0 disabled:cursor-wait disabled:opacity-70 lg:flex"
            >
              <span><span className="block text-sm font-bold">{submitting ? 'Connecting to Razorpay…' : 'Continue to payment'}</span><span className="mt-1 block text-xs font-medium text-indigo-100">₹{estimatedTotal.toLocaleString('en-IN')} · encrypted &amp; secure</span></span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 transition group-hover:bg-white/20"><ArrowRight className="h-5 w-5" /></span>
            </button>

            <div className="mt-5 flex items-start gap-2.5 text-[11px] leading-5 text-neutral-500">
              <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <p>Your payment details are encrypted and processed securely by Razorpay. Shubyte never stores your card information.</p>
            </div>
            <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-5 text-[11px] font-medium text-slate-400"><LockKeyhole className="h-3.5 w-3.5" /> Secure checkout powered by Razorpay</div>
          </aside>
        </div>

        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-12px_35px_rgba(15,23,42,0.12)] backdrop-blur-xl lg:hidden">
          {error && (
            <div role="alert" className="mx-auto mb-2 flex max-w-6xl items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-4 text-rose-700">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error}</span>
            </div>
          )}
          <div className="mx-auto flex max-w-6xl items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Payable now</p>
              <p className="truncate text-xl font-bold tracking-tight text-slate-900">₹{estimatedTotal.toLocaleString('en-IN')}</p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handlePayWithRazorpay}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-70"
            >
              {submitting ? 'Connecting…' : 'Continue to payment'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <footer className="mt-8 flex flex-col items-center justify-between gap-3 pb-4 text-xs text-slate-400 sm:flex-row">
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-slate-700"><ArrowLeft className="h-3.5 w-3.5" /> Back to Shubyte</Link>
          <p>Need help? Your order details are saved for this checkout.</p>
        </footer>
      </div>
    </main>
  );
}
