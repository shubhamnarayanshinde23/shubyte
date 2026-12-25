const SAFE_BASE = 'https://shubyte.invalid';

/** Accept only local absolute paths for post-authentication navigation. */
export function getSafeNextPath(rawPath: string | null | undefined): string {
  if (!rawPath?.startsWith('/')) return '/';

  try {
    const parsed = new URL(rawPath, SAFE_BASE);
    if (parsed.origin !== SAFE_BASE) return '/';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
}
