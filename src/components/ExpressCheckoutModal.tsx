'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Check,
  CreditCard,
  LockKeyhole,
  MapPin,
  PackageCheck,
  X,
} from 'lucide-react';
import { saveCheckoutDraft } from '@/lib/checkout-draft';
import type { CheckoutCartItem } from '@/lib/checkout';

type ExpressCheckoutModalProps = {
  open: boolean;
  onClose: () => void;
  items: CheckoutCartItem[];
  defaultCustomer?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    city?: string;
    pincode?: string;
  };
};

export function ExpressCheckoutModal({
  open,
  onClose,
  items,
  defaultCustomer,
}: ExpressCheckoutModalProps) {
  const router = useRouter();

  const [customerName, setCustomerName] = useState(defaultCustomer?.name ?? '');
  const [customerEmail, setCustomerEmail] = useState(defaultCustomer?.email ?? '');
  const [customerPhone, setCustomerPhone] = useState(defaultCustomer?.phone ?? '');
  const [shippingAddress, setShippingAddress] = useState(defaultCustomer?.address ?? '');
  const [city, setCity] = useState(defaultCustomer?.city ?? '');
  const [pincode, setPincode] = useState(defaultCustomer?.pincode ?? '');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);

  if (!open) return null;

  const subtotal = items.reduce(
    (sum, item) =>
      sum + Number(item.price_inr ?? 0) * Number(item.quantity ?? item.qty ?? 1),
    0
  );

  function handlePlaceOrder(e: FormEvent) {
    e.preventDefault();
    if (navigating) return;

    setError(null);

    if (!items.length) {
      setError('Your cart is empty.');
      return;
    }

    if (!shippingAddress.trim()) {
      setError('Please enter a delivery address.');
      return;
    }

    const draft = saveCheckoutDraft({
      items,
      customer_name: customerName,
      customer_email: customerEmail,
      customer_phone: customerPhone,
      shipping_address: shippingAddress,
      city,
      pincode,
      notes,
    });

    if (!draft) {
      setError('Could not prepare checkout draft. Check your items and address.');
      return;
    }

    setNavigating(true);
    onClose();

    // Defer navigation slightly so modal unmount does not swallow the route push.
    window.setTimeout(() => {
      router.push('/checkout/pay');
    }, 0);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="express-checkout-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-neutral-950/35 p-3 backdrop-blur-md sm:p-6"
    >
      <div className="relative my-auto w-full max-w-2xl overflow-hidden rounded-[1.75rem] border border-white/80 bg-[#f8f8f6]/95 shadow-[0_32px_100px_rgba(15,23,42,0.24)] backdrop-blur-2xl sm:rounded-[2rem]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 h-72 w-72 rounded-full bg-indigo-200/60 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -left-28 h-72 w-72 rounded-full bg-amber-100/70 blur-3xl" />

        <div className="relative flex items-center justify-between border-b border-neutral-200/70 px-5 py-5 sm:px-8 sm:py-6">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/20"><PackageCheck className="h-5 w-5" /></span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-600">Shubyte checkout</p>
              <h2 id="express-checkout-title" className="mt-0.5 text-xl font-semibold tracking-tight text-neutral-950 sm:text-2xl">Delivery details</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200/80 bg-white/70 text-neutral-500 transition hover:bg-white hover:text-neutral-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handlePlaceOrder} className="relative grid max-h-[calc(100svh-7rem)] overflow-y-auto lg:grid-cols-[minmax(0,1fr)_250px]">
          <div className="space-y-5 px-5 py-5 sm:px-8 sm:py-7">
            <div className="flex items-center gap-2 text-xs font-medium text-neutral-500">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-3.5 w-3.5" /></span>
              <span>Bag</span><span className="mx-1 h-px w-6 bg-neutral-200" />
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">2</span>
              <span className="font-semibold text-indigo-700">Delivery</span><span className="mx-1 h-px w-6 bg-neutral-200" />
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-neutral-200 bg-white text-[10px]">3</span>
              <span>Payment</span>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-neutral-900">Where should we send your order?</h3>
              <p className="mt-1 text-xs leading-5 text-neutral-500">Add your delivery information and we’ll take you to secure payment.</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-[11px] font-semibold text-neutral-600">
                Full name
                <input type="text" autoComplete="name" placeholder="Your name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full rounded-xl border border-neutral-200 bg-white/80 px-3.5 py-3 text-sm font-normal text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100/70" />
              </label>
              <label className="space-y-1.5 text-[11px] font-semibold text-neutral-600">
                Phone number
                <input type="tel" autoComplete="tel" placeholder="10-digit phone number" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="w-full rounded-xl border border-neutral-200 bg-white/80 px-3.5 py-3 text-sm font-normal text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100/70" />
              </label>
            </div>

            <label className="block space-y-1.5 text-[11px] font-semibold text-neutral-600">
              Email <span className="font-normal text-neutral-400">(optional)</span>
              <input type="email" autoComplete="email" placeholder="you@example.com" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="w-full rounded-xl border border-neutral-200 bg-white/80 px-3.5 py-3 text-sm font-normal text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100/70" />
            </label>

            <label className="block space-y-1.5 text-[11px] font-semibold text-neutral-600">
              Delivery address
              <textarea rows={2} required autoComplete="street-address" placeholder="House/flat, street, landmark" value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} className="w-full resize-y rounded-xl border border-neutral-200 bg-white/80 px-3.5 py-3 text-sm font-normal text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100/70" />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-[11px] font-semibold text-neutral-600">
                City
                <input type="text" autoComplete="address-level2" placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-xl border border-neutral-200 bg-white/80 px-3.5 py-3 text-sm font-normal text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100/70" />
              </label>
              <label className="space-y-1.5 text-[11px] font-semibold text-neutral-600">
                Pincode
                <input type="text" inputMode="numeric" autoComplete="postal-code" placeholder="Postal code" value={pincode} onChange={(e) => setPincode(e.target.value)} className="w-full rounded-xl border border-neutral-200 bg-white/80 px-3.5 py-3 text-sm font-normal text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100/70" />
              </label>
            </div>

            <label className="block space-y-1.5 text-[11px] font-semibold text-neutral-600">
              Delivery notes <span className="font-normal text-neutral-400">(optional)</span>
              <input type="text" placeholder="Anything we should know?" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-xl border border-neutral-200 bg-white/80 px-3.5 py-3 text-sm font-normal text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100/70" />
            </label>
          </div>

          <aside className="border-t border-neutral-200/70 bg-white/55 px-5 py-5 sm:px-8 lg:border-l lg:border-t-0 lg:px-5 lg:py-7">
            <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950"><MapPin className="h-4 w-4 text-indigo-600" /> Order summary</div>
            <div className="mt-4 space-y-3 border-b border-neutral-200/80 pb-4">
              {items.map((item, index) => (
                <div key={`${item.product_id ?? item.id ?? item.title}-${item.size ?? ''}-${item.color ?? ''}-${index}`} className="flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-neutral-800">{item.title || item.product_id || item.id}</p>
                    <p className="mt-1 text-neutral-400">Qty {item.quantity ?? item.qty ?? 1}{item.size ? ` · ${item.size}` : ''}</p>
                  </div>
                  <span className="shrink-0 font-semibold text-neutral-800">₹{(Number(item.price_inr ?? 0) * Number(item.quantity ?? item.qty ?? 1)).toLocaleString('en-IN')}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between text-xs text-neutral-500"><span>Subtotal</span><span>₹{subtotal.toLocaleString('en-IN')}</span></div>
            <div className="mt-2 flex items-end justify-between gap-3"><span className="text-sm font-semibold text-neutral-900">Total</span><span className="text-2xl font-semibold tracking-tight tabular-nums text-neutral-950">₹{subtotal.toLocaleString('en-IN')}</span></div>

            {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-700">{error}</p>}

            <button type="submit" disabled={navigating} className="group mt-5 flex min-h-12 w-full items-center justify-between rounded-xl bg-indigo-600 px-4 py-3 text-left text-white shadow-[0_10px_24px_rgba(79,70,229,0.22)] transition hover:-translate-y-0.5 hover:bg-indigo-700 hover:shadow-[0_14px_30px_rgba(79,70,229,0.28)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:translate-y-0 disabled:cursor-wait disabled:opacity-60">
              <span><span className="block text-sm font-bold">{navigating ? 'Opening payment…' : 'Continue to payment'}</span><span className="mt-0.5 block text-[10px] text-indigo-100">Secure checkout with Razorpay</span></span>
              {!navigating && <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-0.5" />}
            </button>
            <div className="mt-4 flex items-start gap-2 text-[10px] leading-4 text-neutral-500"><LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /><p>Payment details are encrypted and handled securely.</p></div>
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-neutral-200/70 bg-white/60 px-3 py-2.5"><CreditCard className="h-4 w-4 text-neutral-500" /><span className="text-[10px] font-medium text-neutral-500">UPI · Cards · Netbanking · Wallets</span></div>
          </aside>
        </form>
      </div>
    </div>
  );
}
