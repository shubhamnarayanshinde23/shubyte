import Link from 'next/link';
import { FileText, Zap } from 'lucide-react';
import SiteFooter from '@/components/SiteFooter';

export const metadata = {
  title: 'Terms & Conditions · Shubyte',
  description:
    'Standard terms of sale, pricing, inventory reservation, shipping, returns, privacy, and dispute resolution for Shubyte.',
};

const SECTIONS = [
  {
    id: 'eligibility',
    title: '1. Account & Eligibility',
    body: 'By browsing or placing an order on Shubyte, you confirm you are legally capable of entering into a binding purchase agreement. You are responsible for keeping your sign-in credentials secure and ensuring your profile contact and shipping details are accurate.',
  },
  {
    id: 'pricing-inventory',
    title: '2. Pricing & Atomic Stock Locking',
    body: 'All listed prices are in Indian Rupees (INR) unless stated otherwise and are verified server-side during checkout. Orders are processed through atomic inventory checks; if a sudden stock discrepancy or payment failure occurs before dispatch, we will notify you and cancel or refund the affected line item.',
  },
  {
    id: 'payments',
    title: '3. Payments (Manual UPI & WhatsApp COD)',
    body: 'Shubyte supports Manual UPI transfers and Cash-on-Delivery / WhatsApp-confirmed orders where eligible. For UPI orders, include your order code (e.g., SB-XXXXXXXX) when sharing payment confirmation so verification is not delayed. Unverified or chargeback-flagged orders may be held.',
  },
  {
    id: 'shipping',
    title: '4. Shipping, Delivery & Risk of Loss',
    body: 'Estimated dispatch windows are targets, not strict guarantees, and may shift during peak drops, weather events, or courier disruptions. Tracking links are surfaced in My Orders once handed to the carrier. Risk of loss transfers upon verified delivery to the address provided at checkout.',
  },
  {
    id: 'returns-cancellations',
    title: '5. Cancellations, Returns & Replacements',
    body: 'Pre-dispatch cancellation requests are honored whenever possible and may restore reserved inventory. Once shipped, eligibility for return, exchange, or refund depends on product category, seal/hygiene status, and timely reporting of transit damage or wrong items (typically within 48 hours of delivery with unboxing proof).',
  },
  {
    id: 'ip-conduct',
    title: '6. Acceptable Use & Intellectual Property',
    body: 'Storefront branding, layouts, product copy, and media belong to Shubyte or their respective rights holders. Automated scraping, checkout abuse, rate-limit evasion, or fraudulent order submissions are prohibited.',
  },
  {
    id: 'liability-law',
    title: '7. Limitation of Liability & Governing Law',
    body: 'To the fullest extent permitted by law, Shubyte is not liable for indirect, incidental, or consequential damages, or for delays caused by third-party telecom, payment, or courier providers; direct liability is capped at the amount paid for the disputed order. These terms are governed by the laws of India, with courts in Karnataka having jurisdiction unless mandatory consumer law provides otherwise.',
  },
];

export default function TermsPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100 selection:bg-indigo-500/30 selection:text-indigo-200">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-[420px] bg-[radial-gradient(ellipse_65%_50%_at_50%_-10%,rgba(99,102,241,0.18),transparent_75%)]"
      />

      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-zinc-950/75 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300">
              <Zap className="h-4 w-4" />
            </span>
            <span className="text-lg font-bold tracking-tight">
              Shu<span className="text-indigo-400">byte</span>
            </span>
          </Link>

          <nav className="flex items-center gap-2 text-xs">
            <Link
              href="/about"
              className="rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 font-medium text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              About Us
            </Link>
            <Link
              href="/"
              className="rounded-full bg-white px-3.5 py-1.5 font-semibold text-zinc-950 transition hover:bg-indigo-100"
            >
              Storefront
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-5xl px-6 py-12">
        <div className="mb-10 space-y-3 border-b border-white/[0.08] pb-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/25 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium text-indigo-200">
            <FileText className="h-3.5 w-3.5" />
            Legal &amp; Store Policies
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Terms &amp; Conditions
          </h1>
          <p className="text-xs font-mono text-zinc-400">
            Last updated: December 21, 2026 · Standard E-Commerce Terms
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          <aside className="hidden space-y-1.5 lg:col-span-4 lg:block">
            <div className="sticky top-24 rounded-2xl border border-white/[0.08] bg-zinc-900/40 p-4">
              <div className="mb-2 font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                Contents
              </div>
              {SECTIONS.map((sec) => (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className="block rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-white/[0.05] hover:text-white"
                >
                  {sec.title}
                </a>
              ))}
            </div>
          </aside>

          <div className="space-y-5 lg:col-span-8">
            {SECTIONS.map((sec) => (
              <section
                key={sec.id}
                id={sec.id}
                className="scroll-mt-24 rounded-3xl border border-white/[0.08] bg-zinc-900/45 p-6"
              >
                <h2 className="text-base font-semibold text-white">{sec.title}</h2>
                <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">{sec.body}</p>
              </section>
            ))}

            <div className="rounded-2xl border border-amber-400/20 bg-amber-500/5 px-5 py-4 text-xs text-amber-100/90">
              Note: These terms are structured as standard e-commerce boilerplate for Shubyte.
              Have legal counsel review final warranty, tax, and consumer-redressal clauses
              before high-volume launch.
            </div>
          </div>
        </div>
      </main>

      <SiteFooter compact />
    </div>
  );
}