import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/require-admin';

const BUCKET = 'product-images';
const MAX_BYTES = 6 * 1024 * 1024; // 6 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

function sanitizeBaseName(filename: string): string {
  const cleaned = filename
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  return cleaned || 'sku';
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.response;

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json(
      { error: 'Invalid multipart form data' },
      { status: 400 }
    );
  }

  const files = formData
    .getAll('files')
    .filter((entry): entry is File => entry instanceof File);

  if (files.length === 0) {
    return NextResponse.json(
      { error: 'No image files provided' },
      { status: 400 }
    );
  }

  if (files.length > 12) {
    return NextResponse.json(
      { error: 'You can upload up to 12 photos at a time' },
      { status: 400 }
    );
  }

  const uploadedUrls: string[] = [];
  const uploadedPaths: string[] = [];

  for (const file of files) {
    const ext = MIME_TO_EXT[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: `Unsupported file type: ${file.type || 'unknown'}` },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: `"${file.name}" exceeds the 6 MB limit` },
        { status: 400 }
      );
    }

    const safeBase = sanitizeBaseName(file.name);
    const path = `${guard.user.id}/${crypto.randomUUID()}-${safeBase}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const { error: uploadError } = await guard.supabase.storage
      .from(BUCKET)
      .upload(path, bytes, {
        contentType: file.type,
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      if (uploadedPaths.length > 0) {
        await guard.supabase.storage.from(BUCKET).remove(uploadedPaths);
      }

      const rawStatus = Number(
        (uploadError as { statusCode?: string | number }).statusCode ?? 500
      );
      const status =
        Number.isFinite(rawStatus) && rawStatus >= 400 && rawStatus < 600
          ? rawStatus
          : 500;

      return NextResponse.json(
        {
          error: `Upload failed for ${file.name}: ${uploadError.message}`,
          code: (uploadError as { error?: string }).error ?? null,
          path,
        },
        { status }
      );
    }

    const {
      data: { publicUrl },
    } = guard.supabase.storage.from(BUCKET).getPublicUrl(path);

    uploadedPaths.push(path);
    uploadedUrls.push(publicUrl);
  }

  return NextResponse.json(
    {
      urls: uploadedUrls,
      paths: uploadedPaths,
    },
    { status: 201 }
  );
}