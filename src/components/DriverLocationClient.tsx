'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, CircleAlert, LocateFixed, MapPin, Navigation, ShieldCheck, Square, Truck, Zap } from 'lucide-react';

type DeliverySnapshot = {
  order_code: string;
  status: string;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  updated_at: string | null;
};

export default function DriverLocationClient({ token }: { token: string }) {
  const [delivery, setDelivery] = useState<DeliverySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [linkActive, setLinkActive] = useState(true);
  const [message, setMessage] = useState('');
  const watchIdRef = useRef<number | null>(null);
  const shareIntervalRef = useRef<number | null>(null);
  const latestPositionRef = useRef<GeolocationPosition | null>(null);
  const lastSentAtRef = useRef(0);
  const postingRef = useRef(false);
  const endpoint = `/api/delivery/${encodeURIComponent(token)}`;

  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (shareIntervalRef.current !== null) {
      window.clearInterval(shareIntervalRef.current);
      shareIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch(endpoint, { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error ?? 'This delivery link is unavailable.');
        if (active) setDelivery(data as DeliverySnapshot);
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : 'Could not open delivery link.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      stopWatching();
    };
  }, [endpoint, stopWatching]);

  const publishPosition = useCallback(async (position: GeolocationPosition) => {
    const now = Date.now();
    if (postingRef.current || now - lastSentAtRef.current < 12_000) return;
    postingRef.current = true;
    lastSentAtRef.current = now;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 404 || response.status === 410) setLinkActive(false);
        throw new Error(data.error ?? 'Could not share your location.');
      }

      setDelivery((current) => current ? {
        ...current,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        updated_at: data.updated_at ?? new Date().toISOString(),
      } : current);
      setMessage('Your live location is being shared with the customer.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not share your location.');
      setSharing(false);
      stopWatching();
    } finally {
      postingRef.current = false;
    }
  }, [endpoint, stopWatching]);

  const startSharing = () => {
    setMessage('Waiting for a GPS fix…');
    latestPositionRef.current = null;
    lastSentAtRef.current = 0;
    if (!('geolocation' in navigator)) {
      setMessage('This browser does not support location sharing.');
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        setSharing(true);
        latestPositionRef.current = position;
        void publishPosition(position);
      },
      (error) => {
        const reason = error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied. Allow location access in your browser settings and try again.'
          : error.code === error.POSITION_UNAVAILABLE
            ? 'GPS location is unavailable. Check location services and try again.'
            : 'GPS took too long to respond. Try again where the phone has a clearer signal.';
        setMessage(reason);
        setSharing(false);
        stopWatching();
      },
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 }
    );
    shareIntervalRef.current = window.setInterval(() => {
      if (latestPositionRef.current) void publishPosition(latestPositionRef.current);
    }, 15_000);
  };

  const stopSharing = async () => {
    stopWatching();
    setSharing(false);
    setMessage('Stopping location sharing…');
    try {
      const response = await fetch(endpoint, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? 'Could not stop sharing.');
      setLinkActive(false);
      setDelivery((current) => current ? { ...current, latitude: null, longitude: null, updated_at: null } : current);
      setMessage('Location sharing stopped. This link can no longer send updates.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not stop sharing.');
    }
  };

  const canShare = linkActive && delivery?.status === 'out_for_delivery';

  return (
    <main className="min-h-screen bg-[#f4f3ef] px-4 py-8 text-[#171817] sm:px-6 sm:py-12">
      <div className="mx-auto max-w-xl">
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm font-black tracking-[-0.04em]">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#171817] text-lime-300"><Zap className="h-4 w-4 fill-current" /></span>
          sh<span className="text-violet-700">ubyte</span><span className="text-lime-600">.</span>
        </Link>

        <section className="overflow-hidden rounded-[2rem] border border-black/[0.07] bg-white shadow-[0_24px_70px_-44px_rgba(23,24,23,0.35)]">
          <div className="bg-[#171817] p-6 text-white sm:p-8">
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-lime-300"><Truck className="h-4 w-4" /> Delivery location</div>
            <h1 className="mt-3 text-3xl font-black tracking-[-0.06em]">Share your route.</h1>
            <p className="mt-2 text-sm leading-6 text-white/60">Start GPS sharing while this order is out for delivery. The customer can see the latest location on their order page.</p>
          </div>

          <div className="space-y-5 p-5 sm:p-7">
            {loading ? (
              <div className="h-24 animate-pulse rounded-2xl bg-[#f4f3ef]" />
            ) : delivery ? (
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-black/[0.07] bg-[#f7f6f2] p-4">
                <div className="min-w-0"><p className="text-[10px] font-black uppercase tracking-[0.16em] text-black/40">Order</p><p className="mt-1 truncate font-mono text-lg font-black">{delivery.order_code}</p></div>
                <span className={`shrink-0 rounded-full px-3 py-1.5 text-[10px] font-bold capitalize ${delivery.status === 'out_for_delivery' ? 'bg-lime-100 text-lime-900' : 'bg-black/5 text-black/45'}`}>{delivery.status.replace(/_/g, ' ')}</span>
              </div>
            ) : (
              <div role="alert" className="flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"><CircleAlert className="h-5 w-5 shrink-0" /><span>{message || 'This delivery link is invalid or has expired.'}</span></div>
            )}

            {delivery && canShare && (
              <>
                <div className="rounded-2xl border border-violet-100 bg-violet-50 p-4 text-xs leading-5 text-violet-950">
                  <div className="flex items-start gap-2.5"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-violet-700" /><p>Sharing is off until you start it. Your phone will send a location update about every 15 seconds while this page stays open.</p></div>
                </div>

                {delivery.latitude !== null && delivery.longitude !== null && (
                  <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white"><MapPin className="h-4 w-4" /></span>
                    <span><strong className="block">Last position sent</strong>{delivery.updated_at ? new Date(delivery.updated_at).toLocaleTimeString() : 'Just now'}{delivery.accuracy ? ` · ±${Math.round(delivery.accuracy)} m` : ''}</span>
                  </div>
                )}

                {sharing ? (
                  <button type="button" onClick={() => void stopSharing()} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-rose-600 px-5 text-sm font-bold text-white transition hover:bg-rose-700"><Square className="h-4 w-4 fill-current" /> Stop and revoke sharing link</button>
                ) : (
                  <button type="button" onClick={startSharing} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#171817] px-5 text-sm font-bold text-white transition hover:bg-violet-700"><LocateFixed className="h-4 w-4 text-lime-300" /> Start sharing location</button>
                )}
              </>
            )}

            {delivery && !canShare && <div className="flex items-center gap-2 rounded-2xl bg-[#f4f3ef] px-4 py-3 text-sm font-semibold text-black/55"><CheckCircle2 className="h-4 w-4 text-violet-700" />Location sharing is unavailable for this order.</div>}
            {message && delivery && <p role="status" className="flex items-start gap-2 px-1 text-xs leading-5 text-black/55"><Navigation className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-700" />{message}</p>}
          </div>
        </section>
        <p className="mt-4 text-center text-[11px] leading-5 text-black/40">Keep this page open while you’re sharing. Location sharing uses the browser’s GPS permission and stops when you revoke the link.</p>
      </div>
    </main>
  );
}
