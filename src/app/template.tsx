import type { ReactNode } from 'react';
import SplashScreen from '@/components/SplashScreen';

export default function Template({ children }: { children: ReactNode }) {
  return (
    <>
      <SplashScreen />
      {children}
    </>
  );
}
