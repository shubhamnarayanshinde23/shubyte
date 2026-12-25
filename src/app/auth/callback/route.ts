import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSiteOrigin } from '@/lib/site-url';

export async function GET(request: Request) {
  const { searchParams, origin: requestOrigin } = new URL(request.url);
  const origin = getSiteOrigin(requestOrigin);
  const code = searchParams.get('code');
  const rawNext = searchParams.get('next') || '/';
  const nextPath = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/';

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const metadata = user.user_metadata ?? {};
        const fullName =
          (typeof metadata.full_name === 'string' && metadata.full_name) ||
          (typeof metadata.name === 'string' && metadata.name) ||
          null;

        const { error: profileError } = await supabase.from('profiles').upsert(
          { id: user.id, full_name: fullName },
          { onConflict: 'id', ignoreDuplicates: true }
        );

        if (profileError) {
          console.error('[auth/callback] Could not save Google profile', {
            code: profileError.code,
            message: profileError.message,
          });
        }
      }

      // Keep the host that initiated OAuth (for example, the Netlify domain)
      // instead of sending the user to a stale deployment URL.
      return NextResponse.redirect(new URL(nextPath, origin));
    }
  }

  return NextResponse.redirect(new URL('/login?error=oauth_callback_failed', origin));
}
