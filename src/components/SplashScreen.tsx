'use client';

import { useEffect, useState } from 'react';
import { Sparkles, Zap } from 'lucide-react';

export default function SplashScreen() {
  const [visible, setVisible] = useState(true);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    let exitTimer = 0;
    let hideTimer = 0;
    let safetyTimer = 0;
    const startedAt = Date.now();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const finishLoading = () => {
      const minimumVisibleTime = reducedMotion ? 150 : 700;
      const remaining = Math.max(0, minimumVisibleTime - (Date.now() - startedAt));
      window.clearTimeout(safetyTimer);
      exitTimer = window.setTimeout(() => {
        setExiting(true);
        hideTimer = window.setTimeout(() => setVisible(false), reducedMotion ? 100 : 500);
      }, remaining);
    };

    const onWindowLoad = () => {
      void document.fonts.ready.then(finishLoading);
    };

    if (document.readyState === 'complete') onWindowLoad();
    else window.addEventListener('load', onWindowLoad, { once: true });

    // Avoid leaving the app covered forever if a third-party asset stalls.
    safetyTimer = window.setTimeout(finishLoading, 10_000);

    return () => {
      window.removeEventListener('load', onWindowLoad);
      window.clearTimeout(exitTimer);
      window.clearTimeout(hideTimer);
      window.clearTimeout(safetyTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-label="Loading Shubyte storefront"
      role="status"
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#171817] text-white transition duration-500 ease-in-out ${
        exiting ? 'pointer-events-none scale-[1.025] opacity-0' : 'scale-100 opacity-100'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_43%,rgba(124,58,237,0.26),transparent_38%),radial-gradient(ellipse_at_50%_100%,rgba(190,242,100,0.1),transparent_42%)]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[42%] h-[min(78vw,34rem)] w-[min(78vw,34rem)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.045]" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[42%] h-[min(60vw,26rem)] w-[min(60vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-violet-300/15 animate-[splash-orbit_18s_linear_infinite]"
      />

      <div className="relative flex w-full max-w-lg flex-col items-center px-8">
        <div className="relative mb-9 flex h-32 w-32 items-center justify-center sm:h-40 sm:w-40">
          <span className="absolute inset-0 rounded-[2.5rem] border border-violet-300/30 bg-violet-400/[0.06] shadow-[0_0_100px_rgba(139,92,246,0.2)] animate-[splash-core_1.5s_ease-in-out_infinite]" />
          <span className="absolute inset-3 rounded-[2rem] border border-lime-200/15" />
          <span className="relative flex h-20 w-20 items-center justify-center rounded-[1.7rem] border border-violet-300/40 bg-gradient-to-br from-violet-500/30 via-violet-400/10 to-lime-300/10 text-lime-200 shadow-[0_20px_65px_rgba(124,58,237,0.25)] animate-[splash-pop_700ms_cubic-bezier(0.16,1,0.3,1)_both] sm:h-24 sm:w-24">
            <Zap className="h-9 w-9 fill-lime-200/15 sm:h-11 sm:w-11" />
          </span>
          <Sparkles className="absolute -right-1 top-5 h-5 w-5 text-lime-200 animate-pulse" />
          <Sparkles className="absolute -bottom-1 left-1 h-4 w-4 text-violet-200/80 animate-pulse [animation-delay:350ms]" />
        </div>

        <div className="animate-[splash-wordmark_650ms_180ms_cubic-bezier(0.16,1,0.3,1)_both] text-center">
          <p className="text-4xl font-black tracking-[-0.07em] sm:text-5xl">
            Shu<span className="text-violet-300">byte</span>
            <span className="text-lime-300">.</span>
          </p>
          <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.3em] text-white/45 sm:text-[11px]">
            Good finds, coming right up
          </p>
        </div>

        <div className="mt-10 h-px w-48 overflow-hidden rounded-full bg-white/10 sm:w-56">
          <div className="h-full w-full origin-left scale-x-0 rounded-full bg-gradient-to-r from-violet-400 via-lime-300 to-lime-200 animate-[splash-progress_1.2s_cubic-bezier(0.45,0,0.55,1)_both]" />
        </div>
        <span className="mt-3 text-[10px] font-medium tracking-wide text-white/35">Opening the storefront</span>
        <span className="sr-only">Loading products</span>
      </div>
    </div>
  );
}
