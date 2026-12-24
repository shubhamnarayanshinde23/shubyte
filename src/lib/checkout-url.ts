'use client';

export function setCheckoutQueryParam(open: boolean): void {
  if (typeof window === 'undefined') return;

  const url = new URL(window.location.href);
  if (open) {
    url.searchParams.set('checkout', '1');
  } else {
    url.searchParams.delete('checkout');
  }

  const next = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState(window.history.state, '', next);
}

export function hasCheckoutQueryParam(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('checkout') === '1';
}