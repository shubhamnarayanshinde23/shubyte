export async function readJsonOrText(res: Response): Promise<{
  data: Record<string, unknown> | null;
  rawText: string;
}> {
  const rawText = await res.text();
  if (!rawText) {
    return { data: null, rawText: '' };
  }

  try {
    return {
      data: JSON.parse(rawText) as Record<string, unknown>,
      rawText,
    };
  } catch {
    return { data: null, rawText };
  }
}

export function getApiErrorMessage(
  res: Response,
  data: Record<string, unknown> | null,
  rawText: string,
  fallback: string
): string {
  if (data && typeof data.error === 'string' && data.error.trim()) {
    return data.error;
  }
  const snippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 140);
  return snippet ? `${fallback} (${res.status}): ${snippet}` : `${fallback} (${res.status})`;
}