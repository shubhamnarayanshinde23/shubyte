'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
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
      aria-label="Express Checkout"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-neutral-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-neutral-950">Express Checkout</h2>
            <p className="text-xs text-neutral-500">
              Confirm delivery details to continue to the payment gateway.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-2.5 py-1 text-sm text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handlePlaceOrder} className="mt-4 space-y-3">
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
            placeholder="Email for receipt (optional)"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />

          <textarea
            rows={2}
            required
            placeholder="House/flat, street, landmark"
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
            placeholder="Delivery notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />

          <div className="flex items-center justify-between rounded-xl bg-neutral-50 px-4 py-3 text-sm">
            <span className="text-neutral-600">Subtotal ({items.length} item{items.length === 1 ? '' : 's'})</span>
            <span className="font-semibold text-neutral-950">
              ₹{subtotal.toLocaleString('en-IN')}
            </span>
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}

          {/* Single action only: Manual UPI and WhatsApp/COD panels removed */}
          <button
            type="submit"
            disabled={navigating}
            className="w-full rounded-xl bg-neutral-950 px-4 py-3 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
          >
            {navigating ? 'Opening Payment Gateway...' : 'Place Order'}
          </button>
        </form>
      </div>
    </div>
  );
}
