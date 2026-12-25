/**
 * Resolve the canonical public origin when one is configured. On deployments
 * without it (local development and preview URLs), keep the current origin.
 */
export function getSiteOrigin(fallbackOrigin: string): string {
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();

  if (!configuredSiteUrl) return fallbackOrigin;

  try {
    return new URL(configuredSiteUrl).origin;
  } catch {
    console.error('[site-url] NEXT_PUBLIC_SITE_URL must be an absolute URL');
    return fallbackOrigin;
  }
}
