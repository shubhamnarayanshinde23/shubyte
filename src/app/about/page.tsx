import Link from 'next/link';
import {
  ArrowUpRight,
  Cpu,
  MessageCircle,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Truck,
  Zap,
} from 'lucide-react';
import SiteFooter from '@/components/SiteFooter';

export const metadata = {
  title: 'About Us · Shubyte',
  description:
    'How Shubyte builds transparent INR commerce with atomic stock locking, variant-aware checkout, and live order tracking.',
};

const HIGHLIGHTS = [
  {
    icon: Cpu,
    title: 'Atomic Inventory Engine',
    description:
      'Stock is locked at order creation so overselling stays rare, and cancelled orders automatically return units to the catalog.',
  },
  {
    icon: PackageCheck,
    title: 'Variant-Aware PDP & Bag',
    description:
      'Pick sizes, finishes, and quantities on product pages, or jump straight into Express Checkout with Buy Now.',
  },
  {
    icon: Truck,
    title: 'Transparent Dispatch',
    description:
      'Follow every order from confirmation to courier handoff in My Orders, backed by instant WhatsApp receipts.',
  },
  {
    icon: ShieldCheck,
    title: 'Profile-Synced Checkout',
    description:
      'Row-level protected customer profiles auto-fill saved shipping addresses and sync updates after successful orders.',
  },
];

export default function AboutPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100 selection:bg-indigo-500/30 selection:text-indigo-200">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-[480px] bg-[radial-gradient(ellipse_65%_50%_at_50%_-10%,rgba(99,102,241,0.22),rgba(16,185,129,0.06)_45%,transparent_75%)]"
      />

      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-zinc-950/75 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300 shadow-[0_0_24px_rgba(99,102,241,0.25)]">
              <Zap className="h-4 w-4" />
            </span>
            <span className="text-lg font-bold tracking-tight">
              Shu<span className="text-indigo-400">byte</span>
            </span>
          </Link>

          <nav className="flex items-center gap-2 text-xs">
            <Link
              href="/"
              className="rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 font-medium text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              Catalog
            </Link>
            <Link
              href="/orders"
              className="rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 font-medium text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              My Orders
            </Link>
            <Link
              href="/terms"
              className="rounded-full bg-white px-3.5 py-1.5 font-semibold text-zinc-950 transition hover:bg-indigo-100"
            >
              Terms
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl space-y-14 px-6 py-14">
        <section className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="space-y-4 lg:col-span-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/25 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium text-indigo-200">
              <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
              About Shubyte
            </div>
            <h1 className="text-4xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
              Built for fast, honest{' '}
              <span className="bg-gradient-to-r from-indigo-300 via-white to-emerald-200 bg-clip-text text-transparent">
                everyday commerce.
              </span>
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
              Shubyte pairs curated hardware, accessories, and daily essentials with a
              low-latency shopping flow. No bloated checkout steps, unclear INR totals, or
              guesswork after you place an order.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:col-span-4">
            <div className="rounded-2xl border border-white/[0.08] bg-zinc-900/50 p-4">
              <div className="font-mono text-xl font-bold text-white">INR</div>
              <div className="mt-1 text-[11px] uppercase tracking-wider text-zinc-400">
                UPI &amp; COD Ready
              </div>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-zinc-900/50 p-4">
              <div className="font-mono text-xl font-bold text-emerald-300">24–48h</div>
              <div className="mt-1 text-[11px] uppercase tracking-wider text-zinc-400">
                Dispatch Target
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {HIGHLIGHTS.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-3xl border border-white/[0.08] bg-zinc-900/45 p-6 backdrop-blur"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-indigo-400/25 bg-indigo-500/15 text-indigo-300">
                <Icon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-base font-semibold text-white">{title}</h2>
              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{description}</p>
            </div>
          ))}
        </section>

        <section className="grid gap-6 rounded-3xl border border-white/[0.08] bg-zinc-900/40 p-6 backdrop-blur lg:grid-cols-12 lg:items-center lg:p-8">
          <div className="space-y-2 lg:col-span-8">
            <h2 className="text-xl font-bold text-white">Need help with sizing, stock, or an order?</h2>
            <p className="text-sm text-zinc-400">
              Reach us on Instagram (<span className="font-mono text-zinc-200">@_shubyte_</span>)
              or open a pre-filled WhatsApp thread with your order code.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
            <a
              href="https://www.instagram.com/_shubyte_"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white transition hover:border-pink-400/40 hover:bg-pink-500/15"
            >
              Instagram
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <Link
              href="/orders"
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-400"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Track Orders
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter compact />
    </div>
  );
}