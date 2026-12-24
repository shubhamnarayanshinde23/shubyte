'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useCheckout } from '@/components/CheckoutProvider';
import { saveCheckoutDraft } from '@/lib/checkout-draft';

export function CheckoutModalHost() {
  const router = useRouter();
  const { isOpen, activeItems, defaultCustomer, closeCheckout } = useCheckout();

  const [customerName, setCustomerName] = useState(defaultCustomer?.name ?? '');
  const [customerPhone, setCustomerPhone] = useState(defaultCustomer?.phone ?? '');
  const [customerEmail, setCustomerEmail] = useState(defaultCustomer?.email ?? '');
  const [shippingAddress, setShippingAddress] = useState(defaultCustomer?.address ?? '');
  const [city, setCity] = useState(defaultCustomer?.city ?? '');
  const [pincode, setPincode] = useState(defaultCustomer?.pincode ?? '');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const subtotal = activeItems.reduce(
    (sum, item) =>
      sum + Number(item.price_inr ?? 0) * Number(item.quantity ?? item.qty ?? 1),
    0
  );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!activeItems.length) {
      setError('Your bag is empty.');
      return;
    }
    if (!shippingAddress.trim()) {
      setError('Please enter a delivery address.');
      return;
    }

    const draft = saveCheckoutDraft({
      items: activeItems,
      customer_name: customerName,
      customer_email: customerEmail,
      customer_phone: customerPhone,
      shipping_address: shippingAddress,
      city,
      pincode,
      notes,
    });

    if (!draft) {
      setError('Unable to save checkout draft.');
      return;
    }

    setSubmitting(true);
    closeCheckout();
    window.setTimeout(() => {
      router.push('/checkout/pay');
    }, 0);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Express Checkout"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
          <h2 className="text-lg font-semibold text-neutral-950">Express Checkout</h2>
          <button
            type="button"
            onClick={closeCheckout}
            className="rounded-full px-2.5 py-1 text-sm text-neutral-500 hover:bg-neutral-100"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Full name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
            <input
              type="tel"
              placeholder="Phone number"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <input
            type="email"
            placeholder="Email (optional)"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            required
            placeholder="Delivery address"
            value={shippingAddress}
            onChange={(e) => setShippingAddress(e.target.value)}
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Pincode"
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              className="rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
          <input
            type="text"
            placeholder="Notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />

          <div className="flex items-center justify-between rounded-xl bg-neutral-50 px-4 py-3 text-sm">
            <span className="text-neutral-600">Subtotal</span>
            <span className="font-semibold text-neutral-950">
              ₹{subtotal.toLocaleString('en-IN')}
            </span>
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-neutral-950 px-4 py-3 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {submitting ? 'Opening Razorpay Checkout...' : 'Place Order'}
          </button>
        </form>
      </div>
    </div>
  );
}