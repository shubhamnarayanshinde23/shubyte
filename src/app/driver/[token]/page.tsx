import { Suspense } from 'react';
import DriverLocationClient from '@/components/DriverLocationClient';

async function DriverLocationContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <DriverLocationClient token={token} />;
}

export default function DriverLocationPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-screen animate-pulse bg-[#f4f3ef]" />}>
      <DriverLocationContent params={params} />
    </Suspense>
  );
}
