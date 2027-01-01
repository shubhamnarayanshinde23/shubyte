'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Package,
  Save,
  ShieldCheck,
  User,
  Zap,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { UserProfileData } from '@/app/profile/page';

interface Props {
  initialProfile: UserProfileData;
}

interface SessionMeta {
  provider: string;
  lastSignInAt: string | null;
}

export default function ProfileClient({ initialProfile }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [fullName, setFullName] = useState(initialProfile.full_name);
  const [phone, setPhone] = useState(initialProfile.phone);
  const [shippingAddress, setShippingAddress] = useState(initialProfile.shipping_address);
  const [city, setCity] = useState(initialProfile.city);
  const [pincode, setPincode] = useState(initialProfile.pincode);
  const [email, setEmail] = useState(initialProfile.email);

  const [sessionMeta, setSessionMeta] = useState<SessionMeta>({
    provider: 'email',
    lastSignInAt: null,
  });
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!active || !user) return;
      const provider =
        typeof user.app_metadata?.provider === 'string'
          ? user.app_metadata.provider
          : 'email';
      setSessionMeta({
        provider,
        lastSignInAt: user.last_sign_in_at ?? null,
      });
    });

    return () => {
      active = false;
    };
  }, [supabase]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim().replace(/[\s()-]/g, '');
    const localPhone = normalizedPhone.startsWith('+91')
      ? normalizedPhone.slice(3)
      : normalizedPhone.length === 12 && normalizedPhone.startsWith('91')
        ? normalizedPhone.slice(2)
        : normalizedPhone;
    const normalizedPincode = pincode.trim();
    const normalizedAddress = shippingAddress.trim();

    if (!normalizedEmail || !normalizedPhone || !normalizedPincode || !normalizedAddress) {
      setNotice({
        type: 'err',
        text: 'Email, mobile number, PIN code, and shipping address are required.',
      });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setNotice({ type: 'err', text: 'Enter a valid email address, such as you@example.com.' });
      return;
    }
    if (!/^[6-9]\d{9}$/.test(localPhone)) {
      setNotice({ type: 'err', text: 'Enter a valid 10-digit Indian mobile number, optionally starting with +91.' });
      return;
    }
    if (!/^\d{6}$/.test(normalizedPincode)) {
      setNotice({ type: 'err', text: 'Enter a valid 6-digit Indian PIN code.' });
      return;
    }

    setSaving(true);

    try {
      const emailChanged =
        normalizedEmail !== initialProfile.email.trim().toLowerCase();

      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim() || null,
          phone: phone.trim() || null,
          shipping_address: normalizedAddress,
          city: city.trim() || null,
          pincode: pincode.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', initialProfile.id);

      if (profileError) throw profileError;

      if (emailChanged) {
        const { error: authError } = await supabase.auth.updateUser({
          email: normalizedEmail,
        });

        if (authError) throw authError;

        setNotice({
          type: 'ok',
          text: 'Shipping details saved. A confirmation link has been sent to your new email address to finish updating it.',
        });
      } else {
        setNotice({
          type: 'ok',
          text: 'Profile updated. Your details will now auto-fill during checkout.',
        });
      }
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    setNotice(null);

    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      router.replace('/');
      router.refresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not sign out.',
      });
      setSigningOut(false);
    }
  };

  const shortUserId =
    initialProfile.id.length > 14
      ? `${initialProfile.id.slice(0, 8)}...${initialProfile.id.slice(-4)}`
      : initialProfile.id;

  const formattedLastSignIn = sessionMeta.lastSignInAt
    ? new Date(sessionMeta.lastSignInAt).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Current session';

  return (
    <div className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100 selection:bg-indigo-500/30 selection:text-indigo-200">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-[420px] bg-[radial-gradient(ellipse_65%_50%_at_50%_-10%,rgba(99,102,241,0.2),rgba(16,185,129,0.05)_45%,transparent_75%)]"
      />

      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-zinc-950/75 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300">
                <Zap className="h-4 w-4" />
              </span>
              <span className="text-lg font-bold tracking-tight">
                Shu<span className="text-indigo-400">byte</span>
              </span>
            </Link>
            <span className="hidden text-zinc-700 sm:inline">/</span>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Storefront
            </Link>
          </div>

          <Link
            href="/orders"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/20 hover:text-white"
          >
            <Package className="h-3.5 w-3.5 text-indigo-400" />
            My Orders
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-3xl space-y-6 px-6 py-10">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-indigo-300">
            Account &amp; Delivery
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">Your Profile</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Save your contact and shipping address once for faster checkout on Shubyte.
          </p>
        </div>

        {/* Active Session Summary Card */}
        <section className="flex flex-col gap-4 rounded-3xl border border-white/[0.08] bg-zinc-900/50 p-5 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                <ShieldCheck className="h-3 w-3" />
                Active Session
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] uppercase text-zinc-300">
                {sessionMeta.provider}
              </span>
            </div>

            <div>
              <div className="text-sm font-semibold text-white">{initialProfile.email}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-zinc-400">
                <span>ID: {shortUserId}</span>
                <span>·</span>
                <span>Signed in: {formattedLastSignIn}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-rose-200 transition hover:border-rose-400/50 hover:bg-rose-500/20 disabled:opacity-50"
          >
            {signingOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            Sign Out
          </button>
        </section>

        {notice && (
          <div
            className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm ${
              notice.type === 'ok'
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                : 'border-rose-400/30 bg-rose-500/10 text-rose-100'
            }`}
          >
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${
                notice.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
              }`}
            />
            <span>{notice.text}</span>
          </div>
        )}

        <form
          onSubmit={handleSaveProfile}
          className="space-y-6 rounded-3xl border border-white/[0.08] bg-zinc-900/50 p-6 backdrop-blur sm:p-8"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs text-zinc-400">
                <User className="h-3.5 w-3.5 text-indigo-400" />
                Full Name
              </label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Shubham Shinde"
                className="w-full rounded-xl border border-white/10 bg-zinc-950/80 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-indigo-400"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs text-zinc-400">
                <span className="text-indigo-400">Tel</span>
                Phone / WhatsApp
              </label>
              <input
                type="tel"
                inputMode="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                autoComplete="tel-national"
                className="w-full rounded-xl border border-white/10 bg-zinc-950/80 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-indigo-400"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs text-zinc-400">
              <Mail className="h-3.5 w-3.5 text-indigo-400" />
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="w-full rounded-xl border border-white/10 bg-zinc-950/80 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-indigo-400"
            />
            <p className="mt-1.5 text-[11px] text-zinc-500">
              Changing your email sends a verification link before the new address takes effect.
            </p>
          </div>

          <div className="border-t border-white/[0.07] pt-5">
            <div className="mb-4 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <MapPin className="h-3.5 w-3.5 text-emerald-400" />
              Default Shipping Address
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs text-zinc-400">Street Address</label>
                <input
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="House / Flat, Street, Landmark"
                  className="w-full rounded-xl border border-white/10 bg-zinc-950/80 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-indigo-400"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs text-zinc-400">City</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Hubballi"
                    className="w-full rounded-xl border border-white/10 bg-zinc-950/80 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-indigo-400"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs text-zinc-400">PIN Code</label>
                  <input
                    required
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder="580020"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={6}
                    className="w-full rounded-xl border border-white/10 bg-zinc-950/80 px-3.5 py-2.5 text-sm font-mono text-white outline-none transition focus:border-indigo-400"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-2xl bg-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_0_24px_rgba(99,102,241,0.3)] transition hover:bg-indigo-400 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Changes
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
