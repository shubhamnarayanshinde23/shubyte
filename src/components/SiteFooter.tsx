'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  Copy,
  MessageCircle,
  Package,
  ShieldCheck,
  Sparkles,
  Truck,
  User,
  Zap,
} from 'lucide-react';

const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '919999999999';
const UPI_ID = process.env.NEXT_PUBLIC_UPI_ID || 'shubyte@upi';
const INSTAGRAM_URL = 'https://www.instagram.com/_shubyte_';
const COPYRIGHT_YEAR = 2026;

interface Props {
  compact?: boolean;
}

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export default function SiteFooter({ compact = false }: Props) {
  const [copiedUpi, setCopiedUpi] = useState(false);

  const supportChatUrl = useMemo(() => {
    const text =
      'Hi Shubyte team, I need quick help with an order or product selection.';
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
  }, []);

  const formattedWhatsappDisplay = useMemo(() => {
    const digits = WHATSAPP_NUMBER.replace(/\D/g, '');
    if (digits.startsWith('91') && digits.length === 12) {
      return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
    }
    return `+${digits}`;
  }, []);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      setCopiedUpi(false);
    }
  };

  return (
    <footer className="relative z-10 border-t border-white/[0.08] bg-zinc-950/90 text-zinc-300 backdrop-blur-2xl">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/45 to-transparent"
      />

      <div className="mx-auto max-w-7xl px-6 py-12">
        {/* Modern UI Feature Strip */}
        {!compact && (
          <div className="mb-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-3.5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15 text-indigo-300">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-semibold text-white">Atomic Stock Lock</div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Server-verified inventory with auto-restock on cancellation.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/15 text-emerald-300">
                <Truck className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-semibold text-white">Realtime Dispatch</div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Live status transitions and courier tracking in My Orders.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-500/15 text-amber-300">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-semibold text-white">Synced Checkout</div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Saved addresses and phone numbers pre-fill automatically.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/15 text-sky-300">
                <MessageCircle className="h-4 w-4" />
              </span>
              <div>
                <div className="text-sm font-semibold text-white">Direct Concierge</div>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Instant WhatsApp receipts and human support threads.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Main Footer Columns */}
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Brand + Socials */}
          <div className="space-y-4 lg:col-span-5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300 shadow-[0_0_24px_rgba(99,102,241,0.22)]">
                <Zap className="h-4 w-4" />
              </span>
              <span className="text-xl font-bold tracking-tight text-white">
                Shu<span className="text-indigo-400">byte</span>
              </span>
            </Link>

            <p className="max-w-sm text-sm leading-relaxed text-zinc-400">
              High-velocity storefront built for transparent INR pricing, variant-aware
              checkouts, and live order telemetry.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white transition hover:border-pink-400/40 hover:bg-pink-500/15"
              >
                <InstagramIcon className="h-3.5 w-3.5 text-pink-300" />
                <span>@_shubyte_</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
              </a>

              <button
                type="button"
                onClick={handleCopyUpi}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-2 font-mono text-xs text-zinc-300 transition hover:border-white/25 hover:text-white"
              >
                {copiedUpi ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>UPI Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-indigo-400" />
                    <span>{UPI_ID}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Navigation */}
          <div className="space-y-3 lg:col-span-3">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
              Navigation
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/" className="transition hover:text-white">
                  Storefront Catalog
                </Link>
              </li>
              <li>
                <Link href="/about" className="transition hover:text-white">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/terms" className="transition hover:text-white">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link
                  href="/orders"
                  className="inline-flex items-center gap-1.5 transition hover:text-white"
                >
                  <Package className="h-3.5 w-3.5 text-indigo-400" />
                  My Orders
                </Link>
              </li>
              <li>
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1.5 transition hover:text-white"
                >
                  <User className="h-3.5 w-3.5 text-indigo-400" />
                  Profile &amp; Address
                </Link>
              </li>
            </ul>
          </div>

          {/* Chat & WhatsApp Us Card */}
          <div className="space-y-3 lg:col-span-4">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
              Chat &amp; WhatsApp Us
            </h3>
            <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-zinc-900/55 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-zinc-400">Support Line</span>
                <span className="font-mono text-xs font-medium text-white tabular-nums">
                  {formattedWhatsappDisplay}
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <a
                  href={supportChatUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-3.5 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-300"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp Us
                </a>
                <a
                  href={`${supportChatUrl}%20(Live%20Chat)`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2.5 text-xs font-semibold text-white transition hover:border-indigo-400/40 hover:bg-indigo-500/15"
                >
                  <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
                  Chat Support
                </a>
              </div>

              <p className="text-[11px] leading-relaxed text-zinc-500">
                Includes pre-filled context for faster resolution. Update{' '}
                <code className="font-mono text-zinc-300">NEXT_PUBLIC_WHATSAPP_NUMBER</code>{' '}
                to change the store line.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/[0.07] pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center">
          <div>© {COPYRIGHT_YEAR} Shubyte. All rights reserved.</div>
          <div className="flex items-center gap-4">
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-zinc-200"
            >
              Instagram
            </a>
            <Link href="/about" className="transition hover:text-zinc-200">
              About
            </Link>
            <Link href="/terms" className="transition hover:text-zinc-200">
              Terms
            </Link>
            <Link href="/orders" className="transition hover:text-zinc-200">
              Order Tracking
            </Link>
            <Link href="/profile" className="transition hover:text-zinc-200">
              Privacy &amp; Profile
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}