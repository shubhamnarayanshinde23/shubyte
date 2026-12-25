'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Zap } from 'lucide-react';

const SPLASH_DURATION_MS = 700;

export default function SplashScreen() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), SPLASH_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  if (!visible) return null;

  return (
    <div
      aria-label="Loading Shubyte"
      role="status"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-950"
    >
      <div className="flex flex-col items-center gap-5">
        <div className="flex h-20 w-20 animate-[splash-pop_700ms_ease-out_both] motion-reduce:animate-none items-center justify-center rounded-[1.75rem] border border-indigo-400/30 bg-indigo-500/15 text-indigo-300 shadow-[0_0_70px_rgba(99,102,241,0.24)]">
          <Zap className="h-9 w-9 fill-indigo-300/10" />
        </div>
        <div className="animate-pulse text-2xl font-bold tracking-tight text-white">
          Shu<span className="text-indigo-400">byte</span>
        </div>
        <span className="sr-only">Loading page</span>
      </div>
    </div>
  );
}
