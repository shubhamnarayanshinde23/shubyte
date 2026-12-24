'use client';

import { useCheckout } from '@/components/CheckoutProvider';
import type { CheckoutCartItem } from '@/lib/checkout';

type CartDrawerProps = {
  open: boolean;
  onClose: () => void;
  items: CheckoutCartItem[];
};

export function CartDrawer({ open, onClose, items }: CartDrawerProps) {
  const { openCartCheckout } = useCheckout();

  if (!open) return null;

  const subtotal = items.reduce(
    (sum, item) =>
      sum + Number(item.price_inr ?? 0) * Number(item.quantity ?? item.qty ?? 1),
    0
  );

  function handleCheckoutClick() {
    openCartCheckout(items);
    onClose();
  }

  return (
    <aside
      aria-label="Shopping Cart"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-neutral-200 bg-white shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-4">
        <h2 className="text-base font-semibold text-neutral-950">Your Bag</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full px-2.5 py-1 text-sm text-neutral-500 hover:bg-neutral-100"
        >
          ✕
        </button>
      </div>

      <div className="flex-1 divide-y divide-neutral-100 overflow-y-auto px-5">
        {items.length === 0 ? (
          <p className="py-12 text-center text-sm text-neutral-500">Your bag is empty.</p>
        ) : (
          items.map((item, idx) => (
            <div
              key={`${item.product_id ?? item.id ?? 'item'}-${item.size ?? ''}-${idx}`}
              className="flex items-center justify-between py-3.5 text-sm"
            >
              <div>
                <p className="font-medium text-neutral-900">{item.title || item.product_id}</p>
                <p className="text-xs text-neutral-500">
                  Qty {item.quantity ?? item.qty ?? 1}
                  {item.size ? ` · ${item.size}` : ''}
                  {item.color ? ` · ${item.color}` : ''}
                </p>
              </div>
              <span className="font-medium text-neutral-900">
                ₹
                {(
                  Number(item.price_inr ?? 0) * Number(item.quantity ?? item.qty ?? 1)
                ).toLocaleString('en-IN')}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="space-y-3 border-t border-neutral-200 p-5">
        <div className="flex items-center justify-between text-sm">
          <span className="text-neutral-600">Subtotal</span>
          <span className="font-semibold text-neutral-950">
            ₹{subtotal.toLocaleString('en-IN')}
          </span>
        </div>
        <button
          type="button"
          disabled={items.length === 0}
          onClick={handleCheckoutClick}
          className="w-full rounded-xl bg-neutral-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-40"
        >
          Checkout
        </button>
      </div>
    </aside>
  );
}