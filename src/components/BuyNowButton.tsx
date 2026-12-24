'use client';

import { useCheckout } from '@/components/CheckoutProvider';
import type { CheckoutCartItem } from '@/lib/checkout';

type BuyNowButtonProps = {
  product: {
    id: string;
    title: string;
    price_inr: number;
    image?: string | null;
  };
  quantity?: number;
  size?: string | null;
  color?: string | null;
  className?: string;
};

export function BuyNowButton({
  product,
  quantity = 1,
  size = null,
  color = null,
  className = '',
}: BuyNowButtonProps) {
  const { openBuyNowCheckout } = useCheckout();

  function handleClick() {
    const item: CheckoutCartItem = {
      product_id: product.id,
      title: product.title,
      quantity,
      size,
      color,
      price_inr: product.price_inr,
    };
    openBuyNowCheckout(item);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`rounded-xl bg-neutral-950 px-5 py-3 text-sm font-medium text-white transition hover:bg-neutral-800 ${className}`}
    >
      Buy Now
    </button>
  );
}