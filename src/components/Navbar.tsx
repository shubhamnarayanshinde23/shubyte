'use client';

import Link from 'next/link';
import { ShoppingBag, Package, ShieldCheck, User } from 'lucide-react';
import { motion, useScroll, useSpring } from 'framer-motion';

export default function Navbar({ cartCount = 0 }: { cartCount?: number }) {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 24, restDelta: 0.001 });

  return (
    <header className="sticky top-0 z-50 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-xl">
      <motion.div
        style={{ scaleX }}
        className="h-[2px] origin-left bg-gradient-to-r from-indigo-500 via-violet-500 to-amber-400"
      />
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <Link href="/" className="text-xl font-bold tracking-tight">
          Shu<span className="text-indigo-400">byte</span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm text-zinc-300 md:flex">
          <a href="#spotlight" className="transition hover:text-white">
            Spotlight
          </a>
          <a href="#catalog" className="transition hover:text-white">
            Catalog
          </a>
          <Link href="/orders" className="flex items-center gap-1.5 transition hover:text-white">
            <Package className="h-4 w-4" />
            Orders
          </Link>
          <Link href="/admin" className="flex items-center gap-1.5 transition hover:text-white">
            <ShieldCheck className="h-4 w-4" />
            Admin
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="flex items-center gap-1.5 rounded-full border border-zinc-800 px-3.5 py-1.5 text-sm text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-900"
          >
            <User className="h-4 w-4" />
            Sign In
          </Link>
          <button
            type="button"
            className="relative flex items-center gap-1.5 rounded-full bg-indigo-500 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-400"
          >
            <ShoppingBag className="h-4 w-4" />
            Cart
            {cartCount > 0 && (
              <span className="ml-1 rounded-full bg-zinc-950/30 px-1.5 py-0.5 text-xs">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}