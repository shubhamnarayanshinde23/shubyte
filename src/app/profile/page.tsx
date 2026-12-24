import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import ProfileClient from '@/components/ProfileClient';

export interface UserProfileData {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  shipping_address: string;
  city: string;
  pincode: string;
}

async function ProfileGate() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/profile');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, phone, shipping_address, city, pincode')
    .eq('id', user.id)
    .maybeSingle();

  const initialProfile: UserProfileData = {
    id: user.id,
    email: user.email ?? '',
    full_name: profile?.full_name ?? '',
    phone: profile?.phone ?? '',
    shipping_address: profile?.shipping_address ?? '',
    city: profile?.city ?? '',
    pincode: profile?.pincode ?? '',
  };

  return <ProfileClient initialProfile={initialProfile} />;
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 px-6 py-16 text-zinc-100">
          <div className="mx-auto max-w-3xl animate-pulse space-y-6">
            <div className="h-10 w-48 rounded-xl bg-zinc-900" />
            <div className="h-96 rounded-3xl bg-zinc-900" />
          </div>
        </div>
      }
    >
      <ProfileGate />
    </Suspense>
  );
}