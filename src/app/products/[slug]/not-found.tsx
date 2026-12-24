import Link from 'next/link';
import { ArrowLeft, PackageSearch, Package } from 'lucide-react';

export default function ProductNotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="text-xl font-bold tracking-tight">
            Shu<span className="text-indigo-400">byte</span>
          </Link>
          <Link
            href="/orders"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 px-3.5 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-white"
          >
            <Package className="h-3.5 w-3.5" />
            My Orders
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl border border-zinc-800 bg-zinc-900/70 text-indigo-400">
          <PackageSearch className="h-8 w-8" />
        </div>

        <p className="mt-6 font-mono text-xs uppercase tracking-widest text-zinc-500">
          404 · Product Not Found
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
          This drop isn&apos;t on the shelf.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">
          The product link may be outdated, inactive, or removed from the Shubyte catalog.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-indigo-500 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Storefront
          </Link>
          <Link
            href="/admin"
            className="rounded-full border border-zinc-800 bg-zinc-900/60 px-5 py-3 text-sm font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
          >
            Manage Catalog
          </Link>
        </div>
      </main>
    </div>
  );
}