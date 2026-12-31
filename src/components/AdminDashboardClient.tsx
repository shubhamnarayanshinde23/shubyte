'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Boxes,
  CheckCircle2,
  ClipboardList,
  IndianRupee,
  LocateFixed,
  Loader2,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { SHUBYTE_CATEGORIES, type ShubyteCategory } from '@/lib/categories';
import { getApiErrorMessage, readJsonOrText } from '@/lib/http/read-json-or-text';
import SiteFooter from '@/components/SiteFooter';
import type { Order, OrderItem, Product } from '@/lib/types';

interface Props {
  initialProducts?: Product[];
  initialOrders?: Order[];
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

type ShippingObject = {
  name?: unknown;
  address?: unknown;
  city?: unknown;
  pincode?: unknown;
};

type AdminOrder = Order & {
  status?: OrderStatus | string | null;
  tracking_code?: string | null;
  tracking_number?: string | null;
  driver_tracking_token?: string | null;
  order_code?: string | null;
  payment_method?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  shipping_address?: string | ShippingObject | null;
  shipping?: ShippingObject | null;
  city?: string | null;
  pincode?: string | number | null;
  total_inr?: number | null;
  items?: unknown;
};

const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '919999999999';
const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;
const TARGET_UPLOAD_BYTES = MAX_UPLOAD_BYTES - 256 * 1024;
const MAX_IMAGE_DIMENSION = 2048;

const ORDER_STATUS_OPTIONS: { value: OrderStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'packed', label: 'Packed' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'out_for_delivery', label: 'Out for Delivery' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];

const STATUS_BADGE_MAP: Record<OrderStatus, string> = {
  pending: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
  confirmed: 'border-indigo-400/30 bg-indigo-500/15 text-indigo-200',
  packed: 'border-violet-400/30 bg-violet-500/15 text-violet-200',
  shipped: 'border-sky-400/30 bg-sky-500/15 text-sky-200',
  out_for_delivery: 'border-cyan-400/30 bg-cyan-500/15 text-cyan-200',
  delivered: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  cancelled: 'border-rose-400/30 bg-rose-500/15 text-rose-200',
};

function asSafeText(value: unknown, fallback = ''): string {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }
  return fallback;
}

function normalizeStatusKey(raw: unknown): OrderStatus | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (key === 'out_for_delivary') return 'out_for_delivery';
  if (
    key === 'pending' ||
    key === 'confirmed' ||
    key === 'packed' ||
    key === 'shipped' ||
    key === 'out_for_delivery' ||
    key === 'delivered' ||
    key === 'cancelled'
  ) {
    return key;
  }
  return null;
}

function readOrderStatus(order: AdminOrder): OrderStatus {
  return normalizeStatusKey(order.status) ?? 'pending';
}

function readTrackingCode(order: AdminOrder): string | null {
  const val = order.tracking_code ?? order.tracking_number ?? null;
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

function readShippingInfo(order: AdminOrder) {
  const nested =
    order.shipping_address && typeof order.shipping_address === 'object'
      ? order.shipping_address
      : order.shipping && typeof order.shipping === 'object'
        ? order.shipping
        : undefined;

  return {
    name: asSafeText(order.customer_name ?? nested?.name, 'Customer'),
    address: asSafeText(
      typeof order.shipping_address === 'string'
        ? order.shipping_address
        : nested?.address,
      ''
    ),
    city: asSafeText(order.city ?? nested?.city, ''),
    pincode: asSafeText(order.pincode ?? nested?.pincode, ''),
  };
}

function slugifyTitle(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseCsvList(input: string): string[] {
  return Array.from(
    new Set(
      input
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
}

function parseOrderItems(raw: unknown): OrderItem[] {
  if (Array.isArray(raw)) return raw as OrderItem[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as OrderItem[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function formatAttrList(raw: unknown): string {
  if (Array.isArray(raw)) return raw.map(String).join(', ');
  if (typeof raw === 'string') return raw;
  return '';
}

async function decodeImageSource(
  file: File
): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup?: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall back to HTMLImageElement for formats createImageBitmap rejects.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Unable to decode "${file.name}".`));
    el.src = objectUrl;
  });

  return {
    source: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    cleanup: () => URL.revokeObjectURL(objectUrl),
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mimeType, quality));
}

async function prepareImageForUpload(file: File): Promise<File> {
  if (file.size <= TARGET_UPLOAD_BYTES) {
    return file;
  }

  const decoded = await decodeImageSource(file);
  try {
    if (!decoded.width || !decoded.height) {
      throw new Error(`"${file.name}" has invalid dimensions.`);
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas context is unavailable.');
    }

    const prefersWebp = file.type === 'image/webp' || file.type === 'image/avif';
    const outputMime = prefersWebp ? 'image/webp' : 'image/jpeg';
    const outputExt = prefersWebp ? 'webp' : 'jpg';
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'sku';

    const longestSide = Math.max(decoded.width, decoded.height);
    let scale =
      longestSide > MAX_IMAGE_DIMENSION ? MAX_IMAGE_DIMENSION / longestSide : 1;
    let bestBlob: Blob | null = null;

    for (let dimPass = 0; dimPass < 5; dimPass++) {
      const width = Math.max(1, Math.round(decoded.width * scale));
      const height = Math.max(1, Math.round(decoded.height * scale));
      canvas.width = width;
      canvas.height = height;

      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(decoded.source, 0, 0, width, height);

      for (const quality of [0.9, 0.82, 0.74, 0.65, 0.55]) {
        const blob = await canvasToBlob(canvas, outputMime, quality);
        if (!blob) continue;
        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
        }
        if (blob.size <= TARGET_UPLOAD_BYTES) {
          return new File([blob], `${baseName}.${outputExt}`, {
            type: outputMime,
            lastModified: Date.now(),
          });
        }
      }

      scale *= 0.78;
    }

    if (bestBlob && bestBlob.size <= MAX_UPLOAD_BYTES) {
      return new File([bestBlob], `${baseName}.${outputExt}`, {
        type: outputMime,
        lastModified: Date.now(),
      });
    }

    throw new Error(
      `"${file.name}" could not be compressed under 6 MB. Try cropping or exporting a smaller image.`
    );
  } finally {
    decoded.cleanup?.();
  }
}

export default function AdminDashboardClient({
  initialProducts = [],
  initialOrders = [],
}: Props) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [orders, setOrders] = useState<AdminOrder[]>(initialOrders as AdminOrder[]);

  const [activeTab, setActiveTab] = useState<'orders' | 'products'>('orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState<ShubyteCategory>(
    SHUBYTE_CATEGORIES[0]?.slug ?? 'electronics'
  );
  const [subcategory, setSubcategory] = useState('');
  const [description, setDescription] = useState('');
  const [priceInr, setPriceInr] = useState('999');
  const [compareAtInr, setCompareAtInr] = useState('');
  const [stock, setStock] = useState('10');
  const [images, setImages] = useState<string[]>([]);
  const [extraImageUrl, setExtraImageUrl] = useState('');
  const [sizesText, setSizesText] = useState('');
  const [colorsText, setColorsText] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!editorOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingProduct && !uploadingImages) {
        setEditorOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [editorOpen, savingProduct, uploadingImages]);

  const kpis = useMemo(() => {
    const revenueInr = orders
      .filter((o) => readOrderStatus(o) !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.total_inr ?? 0), 0);
    const activeSkus = products.filter((p) => p.is_active).length;
    const lowStockSkus = products.filter((p) => p.is_active && p.stock <= 5).length;
    const pendingOrders = orders.filter((o) => {
      const st = readOrderStatus(o);
      return st === 'pending' || st === 'confirmed' || st === 'packed';
    }).length;

    return { revenueInr, activeSkus, lowStockSkus, pendingOrders };
  }, [orders, products]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && readOrderStatus(order) !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const shipping = readShippingInfo(order);
      const tracking = readTrackingCode(order) ?? '';
      return (
        asSafeText(order.order_code).toLowerCase().includes(q) ||
        shipping.name.toLowerCase().includes(q) ||
        shipping.city.toLowerCase().includes(q) ||
        asSafeText(order.customer_email).toLowerCase().includes(q) ||
        asSafeText(order.customer_phone).toLowerCase().includes(q) ||
        tracking.toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, searchQuery]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        asSafeText(p.subcategory).toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setTitle('');
    setSlug('');
    setCategory(SHUBYTE_CATEGORIES[0]?.slug ?? 'electronics');
    setSubcategory('');
    setDescription('');
    setPriceInr('999');
    setCompareAtInr('');
    setStock('10');
    setImages([]);
    setExtraImageUrl('');
    setSizesText('');
    setColorsText('');
    setIsFeatured(false);
    setIsActive(true);
    setEditorOpen(true);
  };

  const openEditModal = (product: Product) => {
    const attrs = (product.attributes as Record<string, unknown> | null) ?? {};
    setEditingProduct(product);
    setTitle(product.title);
    setSlug(product.slug);
    setCategory(product.category as ShubyteCategory);
    setSubcategory(asSafeText(product.subcategory));
    setDescription(asSafeText(product.description));
    setPriceInr(String(product.price_inr));
    setCompareAtInr(product.compare_at_inr ? String(product.compare_at_inr) : '');
    setStock(String(product.stock));
    setImages(Array.isArray(product.images) ? product.images : []);
    setExtraImageUrl('');
    setSizesText(formatAttrList(attrs.sizes ?? attrs.size));
    setColorsText(formatAttrList(attrs.colors ?? attrs.color));
    setIsFeatured(Boolean(product.is_featured));
    setIsActive(Boolean(product.is_active));
    setEditorOpen(true);
  };

  const handleDevicePhotoUpload = async (filesList: FileList | null) => {
    if (!filesList || filesList.length === 0) return;

    const rawFiles = Array.from(filesList);

    setUploadingImages(true);
    setToast(null);
    try {
      const preparedFiles: File[] = [];
      let compressedCount = 0;

      for (const file of rawFiles) {
        const prepared = await prepareImageForUpload(file);
        if (prepared !== file) compressedCount += 1;
        preparedFiles.push(prepared);
      }

      const stillOversized = preparedFiles.find((f) => f.size > MAX_UPLOAD_BYTES);
      if (stillOversized) {
        setToast({
          type: 'err',
          text: `"${stillOversized.name}" is still over 6 MB after compression.`,
        });
        return;
      }

      const formData = new FormData();
      for (const file of preparedFiles) {
        formData.append('files', file);
      }

      const res = await fetch('/api/admin/uploads', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });

      const { data, rawText } = await readJsonOrText(res);
      if (!res.ok) {
        throw new Error(getApiErrorMessage(res, data, rawText, 'Photo upload failed'));
      }

      const uploadedUrls = Array.isArray(data?.urls)
        ? data.urls.filter((u): u is string => typeof u === 'string')
        : [];

      setImages((prev) => Array.from(new Set([...prev, ...uploadedUrls])));
      setToast({
        type: 'ok',
        text: `Uploaded ${uploadedUrls.length} photo${uploadedUrls.length === 1 ? '' : 's'}${
          compressedCount > 0 ? ` (${compressedCount} auto-resized under 6 MB)` : ''
        }.`,
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Photo upload failed.',
      });
    } finally {
      setUploadingImages(false);
    }
  };

  const handleAddExternalUrl = () => {
    const cleaned = extraImageUrl.trim();
    if (!cleaned) return;
    setImages((prev) => Array.from(new Set([...prev, cleaned])));
    setExtraImageUrl('');
  };

  const handlePromoteImage = (index: number) => {
    if (index <= 0) return;
    setImages((prev) => {
      const next = [...prev];
      const [picked] = next.splice(index, 1);
      next.unshift(picked);
      return next;
    });
  };

  const handleRemoveImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setToast(null);

    try {
      const attrs: Record<string, unknown> = {
        ...((editingProduct?.attributes as Record<string, unknown> | null) ?? {}),
      };
      const sizes = parseCsvList(sizesText);
      const colors = parseCsvList(colorsText);
      if (sizes.length > 0) attrs.sizes = sizes;
      else delete attrs.sizes;
      if (colors.length > 0) attrs.colors = colors;
      else delete attrs.colors;

      const finalImages = extraImageUrl.trim()
        ? Array.from(new Set([...images, extraImageUrl.trim()]))
        : images;

      const payload = {
        id: editingProduct?.id,
        title: title.trim(),
        slug: (slug.trim() || slugifyTitle(title)).toLowerCase(),
        category,
        subcategory: subcategory.trim() || null,
        description: description.trim() || null,
        price_inr: Math.max(0, Number(priceInr) || 0),
        compare_at_inr: compareAtInr.trim() ? Number(compareAtInr) : null,
        stock: Math.max(0, Math.floor(Number(stock) || 0)),
        images: finalImages,
        attributes: attrs,
        is_featured: isFeatured,
        is_active: isActive,
      };

      const method = editingProduct ? 'PATCH' : 'POST';
      const res = await fetch('/api/admin/products', {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const { data, rawText } = await readJsonOrText(res);
      if (!res.ok) {
        throw new Error(getApiErrorMessage(res, data, rawText, 'Failed to save product'));
      }

      const saved = (data?.product ?? data) as Product;
      setProducts((prev) =>
        editingProduct
          ? prev.map((p) => (p.id === saved.id ? saved : p))
          : [saved, ...prev]
      );
      setEditorOpen(false);
      setToast({
        type: 'ok',
        text: editingProduct ? `Updated "${saved.title}".` : `Created "${saved.title}".`,
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save product.',
      });
    } finally {
      setSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    setBusyProductId(product.id);
    setToast(null);
    try {
      const res = await fetch(
        `/api/admin/products?id=${encodeURIComponent(product.id)}`,
        { method: 'DELETE', credentials: 'include' }
      );
      const { data, rawText } = await readJsonOrText(res);
      if (!res.ok) {
        throw new Error(getApiErrorMessage(res, data, rawText, 'Failed to delete product'));
      }
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      const warning = typeof data?.warning === 'string' ? data.warning : '';
      setToast({
        type: 'ok',
        text: warning ? `Deleted "${product.title}" (${warning})` : `Deleted "${product.title}".`,
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete product.',
      });
    } finally {
      setBusyProductId(null);
    }
  };

  const handleOrderPatch = async (
    orderId: string,
    patch: { status?: OrderStatus; tracking_code?: string | null }
  ) => {
    setBusyOrderId(orderId);
    setToast(null);
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id: orderId, ...patch }),
      });
      const { data, rawText } = await readJsonOrText(res);
      if (!res.ok) {
        throw new Error(getApiErrorMessage(res, data, rawText, 'Failed to update order'));
      }

      const updated = (data?.order ?? data) as AdminOrder;
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o)));
      const nextStatus = readOrderStatus({
        ...updated,
        status: updated.status ?? patch.status,
      });
      const orderCode = asSafeText(updated.order_code) || orderId;
      const warnings = Array.isArray(data?.stock_warnings)
        ? data.stock_warnings.filter(
            (w): w is string => typeof w === 'string' && w.trim().length > 0
          )
        : [];
      const restoredCount = Array.isArray(data?.stock_restored)
        ? data.stock_restored.length
        : 0;

      let message = `Order ${orderCode} updated to ${nextStatus.replace(/_/g, ' ')}.`;
      if (restoredCount > 0) {
        message += ` Restored stock for ${restoredCount} SKU${restoredCount === 1 ? '' : 's'}.`;
      }
      if (warnings.length > 0) {
        message += ` Warning: ${warnings.join('; ')}`;
      }

      setToast({
        type: warnings.length > 0 ? 'err' : 'ok',
        text: message,
      });
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update order.',
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  const buildCustomerWhatsApp = (order: AdminOrder) => {
    const status = readOrderStatus(order).replace(/_/g, ' ');
    const tracking = readTrackingCode(order);
    const shipping = readShippingInfo(order);
    const phoneDigits = asSafeText(order.customer_phone, WHATSAPP_NUMBER).replace(
      /\D/g,
      ''
    );
    const code = asSafeText(order.order_code) || order.id;
    const text = `Hi ${shipping.name}, update on your Shubyte order ${code}: status is ${status}${
      tracking ? ` (Tracking: ${tracking})` : ''
    }.`;
    return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="relative min-h-screen overflow-x-clip bg-zinc-950 text-zinc-100 selection:bg-indigo-500/30 selection:text-indigo-200">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-[460px] bg-[radial-gradient(ellipse_65%_50%_at_50%_-10%,rgba(99,102,241,0.2),rgba(16,185,129,0.06)_45%,transparent_75%)]"
      />

      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-zinc-950/75 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 sm:py-3.5">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300">
                <Zap className="h-4 w-4" />
              </span>
              <span className="text-lg font-bold tracking-tight">
                Shu<span className="text-indigo-400">byte</span>
              </span>
            </Link>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
              <ShieldCheck className="h-3 w-3" />
              Admin
            </span>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Storefront
            </Link>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500 px-4 py-1.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(99,102,241,0.35)] transition hover:bg-indigo-400"
            >
              <Plus className="h-3.5 w-3.5" />
              New SKU
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl space-y-6 px-3 py-6 pb-16 sm:space-y-8 sm:px-6 sm:py-10 sm:pb-20">
        <section className="space-y-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-indigo-300">
                Operations Telemetry
              </p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Admin Console
              </h1>
            </div>

            <div className="grid w-full grid-cols-2 rounded-2xl border border-white/10 bg-zinc-900/60 p-1 sm:inline-grid sm:w-auto">
              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold transition sm:gap-2 sm:px-4 sm:text-xs ${
                  activeTab === 'orders'
                    ? 'bg-indigo-500 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Orders ({orders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('products')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-semibold transition sm:gap-2 sm:px-4 sm:text-xs ${
                  activeTab === 'products'
                    ? 'bg-indigo-500 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Boxes className="h-3.5 w-3.5" />
                Catalog ({products.length})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
            <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-zinc-900/50 p-3 backdrop-blur sm:rounded-3xl sm:p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Gross Revenue</span>
                <IndianRupee className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-2 truncate font-mono text-xl font-bold text-white tabular-nums sm:text-2xl">
                ₹{kpis.revenueInr.toLocaleString('en-IN')}
              </div>
              <div className="mt-1 text-[11px] text-zinc-500">Excludes cancelled orders</div>
            </div>

            <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-zinc-900/50 p-3 backdrop-blur sm:rounded-3xl sm:p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Active SKUs</span>
                <Package className="h-4 w-4 text-indigo-400" />
              </div>
              <div className="mt-2 truncate font-mono text-xl font-bold text-indigo-300 tabular-nums sm:text-2xl">
                {kpis.activeSkus}
              </div>
              <div className="mt-1 text-[11px] text-zinc-500">Visible on storefront</div>
            </div>

            <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-zinc-900/50 p-3 backdrop-blur sm:rounded-3xl sm:p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Low Stock (5 or fewer)</span>
                <Sparkles className="h-4 w-4 text-amber-400" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-amber-300 tabular-nums">
                {kpis.lowStockSkus}
              </div>
              <div className="mt-1 text-[11px] text-zinc-500">Restock recommended</div>
            </div>

            <div className="min-w-0 rounded-2xl border border-white/[0.08] bg-zinc-900/50 p-3 backdrop-blur sm:rounded-3xl sm:p-5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Actionable Orders</span>
                <Truck className="h-4 w-4 text-sky-400" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-sky-300 tabular-nums">
                {kpis.pendingOrders}
              </div>
              <div className="mt-1 text-[11px] text-zinc-500">Pending, confirmed &amp; packed</div>
            </div>
          </div>
        </section>

        {toast && (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-sm sm:px-5 ${
              toast.type === 'ok'
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                : 'border-rose-400/30 bg-rose-500/10 text-rose-100'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-xs opacity-70 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-zinc-900/40 p-2.5 sm:p-3 md:flex-row md:items-center md:justify-between">
          {activeTab === 'orders' ? (
            <div className="flex max-w-full items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                  statusFilter === 'all'
                    ? 'bg-indigo-500 text-white'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                All
              </button>
              {ORDER_STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                    statusFilter === opt.value
                      ? 'bg-indigo-500 text-white'
                      : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="px-2 text-xs text-zinc-400">
              Manage pricing, stock counts, product photos, and variant options.
            </div>
          )}

          <div className="relative w-full md:w-72">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'orders'
                  ? 'Search code, customer, tracking...'
                  : 'Search SKU title, slug, category...'
              }
              className="w-full rounded-xl border border-white/10 bg-zinc-950/80 py-2 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-indigo-400"
            />
          </div>
        </div>

        {activeTab === 'orders' ? (
          <div className="space-y-3 sm:space-y-4">
            {filteredOrders.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/30 py-14 text-center text-sm text-zinc-400">
                No orders match the current filter.
              </div>
            ) : (
              filteredOrders.map((order) => {
                const items = parseOrderItems(order.items);
                const currentStatus = readOrderStatus(order);
                const currentTracking = readTrackingCode(order);
                const shipping = readShippingInfo(order);
                const paymentMethod = asSafeText(order.payment_method);
                const customerEmail = asSafeText(order.customer_email);
                const customerPhone = asSafeText(order.customer_phone);
                const busy = busyOrderId === order.id;

                return (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-white/[0.08] bg-zinc-900/50 p-3.5 backdrop-blur sm:rounded-3xl sm:p-5"
                  >
                    <div className="flex flex-col gap-3 border-b border-white/[0.06] pb-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-mono text-sm font-bold text-white">
                            {asSafeText(order.order_code) || order.id.slice(0, 8)}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase ${STATUS_BADGE_MAP[currentStatus]}`}
                          >
                            {currentStatus.replace(/_/g, ' ')}
                          </span>
                          {paymentMethod && (
                            <span className="rounded-full border border-white/10 bg-zinc-950/70 px-2.5 py-0.5 font-mono text-[10px] text-zinc-400">
                              {paymentMethod}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 break-words text-xs text-zinc-400">
                          <strong className="text-zinc-200">{shipping.name}</strong>
                          {customerEmail ? ` · ${customerEmail}` : ''}
                          {customerPhone ? ` · ${customerPhone}` : ''}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {[shipping.address, shipping.city].filter(Boolean).join(', ')}
                          {shipping.pincode ? ` - ${shipping.pincode}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:block sm:text-right">
                        <div className="font-mono text-lg font-bold text-emerald-300 tabular-nums sm:text-xl">
                          ₹{Number(order.total_inr ?? 0).toLocaleString('en-IN')}
                        </div>
                        <a
                          href={buildCustomerWhatsApp(order)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-300 hover:underline"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Notify on WhatsApp
                        </a>
                      </div>
                    </div>

                    {items.length > 0 && (
                      <div className="mt-3.5 flex flex-wrap gap-2">
                        {items.map((item, idx) => (
                          <span
                            key={`${asSafeText(item.product_id)}-${idx}`}
                            className="rounded-xl border border-white/[0.07] bg-zinc-950/70 px-3 py-1.5 text-xs text-zinc-300"
                          >
                            {asSafeText(item.title)}{' '}
                            <span className="font-mono text-indigo-300">
                              x{Number(item.quantity ?? 1)}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                      <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
                        <select
                          disabled={busy}
                          value={currentStatus}
                          onChange={(e) => {
                            const next = normalizeStatusKey(e.target.value);
                            if (next) {
                              handleOrderPatch(order.id, { status: next });
                            }
                          }}
                          className="w-full rounded-xl border border-white/15 bg-zinc-950 px-3 py-2 text-xs font-medium text-white outline-none focus:border-indigo-400 sm:w-auto"
                        >
                          {ORDER_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <input
                          key={`${order.id}-${currentTracking ?? ''}`}
                          defaultValue={currentTracking ?? ''}
                          placeholder="Courier tracking ID"
                          onBlur={(e) => {
                            const nextVal = e.target.value.trim() || null;
                            if (nextVal !== currentTracking) {
                              handleOrderPatch(order.id, { tracking_code: nextVal });
                            }
                          }}
                          className="w-full min-w-0 rounded-xl border border-white/15 bg-zinc-950 px-3 py-2 font-mono text-xs text-white placeholder:text-zinc-600 outline-none focus:border-indigo-400 sm:w-48"
                        />
                      </div>

                      {busy && (
                        <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Saving...
                        </span>
                      )}
                    </div>

                    {currentStatus === 'out_for_delivery' && order.driver_tracking_token && (
                      <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-violet-400/20 bg-violet-500/[0.07] p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-2 text-xs text-zinc-300">
                          <LocateFixed className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
                          <span><strong className="text-white">Driver GPS link</strong><br />Share this private link with the delivery person.</span>
                        </div>
                        <div className="flex shrink-0 gap-2 pl-6 sm:pl-0">
                          <Link href={`/driver/${encodeURIComponent(order.driver_tracking_token)}`} target="_blank" rel="noopener noreferrer" className="rounded-full border border-white/10 bg-zinc-950/60 px-3 py-2 text-[11px] font-bold text-zinc-200 transition hover:border-violet-300/40 hover:text-white">Open</Link>
                          <button type="button" onClick={() => {
                            const shareUrl = `${window.location.origin}/driver/${encodeURIComponent(order.driver_tracking_token!)}`;
                            void navigator.clipboard.writeText(shareUrl).then(() => {
                              setToast({ type: 'ok', text: `Driver GPS link copied for ${asSafeText(order.order_code) || 'this order'}.` });
                            }).catch(() => {
                              setToast({ type: 'err', text: 'Could not copy the driver GPS link.' });
                            });
                          }} className="rounded-full bg-violet-500 px-3 py-2 text-[11px] font-bold text-white transition hover:bg-violet-400">Copy link</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredProducts.map((product) => {
              const thumb = product.images?.[0];
              const busy = busyProductId === product.id;

              return (
                <div
                  key={product.id}
                  className="flex flex-col justify-between overflow-hidden rounded-3xl border border-white/[0.08] bg-zinc-900/50"
                >
                  <div>
                    <div className="relative aspect-[16/10] bg-zinc-950">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={product.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-xs text-zinc-600">
                          No image
                        </div>
                      )}
                      <div className="absolute left-3 top-3 flex gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            product.is_active
                              ? 'bg-emerald-400 text-zinc-950'
                              : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {product.is_active ? 'Active' : 'Draft'}
                        </span>
                        {product.is_featured && (
                          <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-950">
                            Featured
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-3.5 pb-3 sm:p-5 sm:pb-3">
                      <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-zinc-400">
                        <span>{product.category}</span>
                        <span
                          className={`font-mono tabular-nums ${
                            product.stock <= 5 ? 'text-amber-300' : 'text-zinc-300'
                          }`}
                        >
                          {product.stock} stock
                        </span>
                      </div>
                      <h2 className="mt-1.5 truncate text-base font-semibold text-white">
                        {product.title}
                      </h2>
                      <div className="mt-1 font-mono text-sm font-bold text-indigo-300 tabular-nums">
                        ₹{product.price_inr.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-white/[0.06] px-3.5 py-3.5 sm:px-5">
                    <button
                      type="button"
                      onClick={() => openEditModal(product)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white transition hover:border-indigo-400/40 hover:bg-indigo-500/15"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDeleteProduct(product)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <SiteFooter compact />

      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!savingProduct && !uploadingImages) setEditorOpen(false);
          }}
          className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-black/80 p-3 sm:p-6 backdrop-blur-md"
        >
          <div className="flex min-h-full items-start justify-center sm:items-center">
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-zinc-950 shadow-2xl sm:max-h-[calc(100dvh-3rem)]"
            >
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-6 sm:py-4">
                <h2 className="text-lg font-bold text-white sm:text-xl">
                  {editingProduct ? 'Edit Product SKU' : 'Create Product SKU'}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form
                id="product-editor-form"
                onSubmit={handleSaveProduct}
                className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Title *</label>
                    <input
                      required
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (!editingProduct) setSlug(slugifyTitle(e.target.value));
                      }}
                      className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Slug *</label>
                    <input
                      required
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Category *</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as ShubyteCategory)}
                      className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                    >
                      {SHUBYTE_CATEGORIES.map((cat) => (
                        <option key={cat.slug} value={cat.slug}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Subcategory</label>
                    <input
                      value={subcategory}
                      onChange={(e) => setSubcategory(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Price (INR) *</label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={priceInr}
                      onChange={(e) => setPriceInr(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Compare At (INR)</label>
                    <input
                      type="number"
                      min={0}
                      value={compareAtInr}
                      onChange={(e) => setCompareAtInr(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Stock *</label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={stock}
                      onChange={(e) => setStock(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">
                      Sizes (comma-separated)
                    </label>
                    <input
                      value={sizesText}
                      onChange={(e) => setSizesText(e.target.value)}
                      placeholder="S, M, L, XL"
                      className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">
                      Colors (comma-separated)
                    </label>
                    <input
                      value={colorsText}
                      onChange={(e) => setColorsText(e.target.value)}
                      placeholder="Obsidian, Silver, Indigo"
                      className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                <div className="space-y-3 rounded-2xl border border-white/10 bg-zinc-900/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-200">
                        Product Photos
                      </label>
                      <p className="text-[11px] text-zinc-500">
                        JPEG, PNG, WebP, or AVIF up to 6 MB (auto-resized). First photo is cover.
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-500/20 px-3.5 py-2 text-xs font-semibold text-indigo-200 ring-1 ring-indigo-400/40 transition hover:bg-indigo-500/30">
                      {uploadingImages ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {uploadingImages ? 'Uploading...' : 'Upload from Device'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        multiple
                        disabled={uploadingImages}
                        onChange={(e) => {
                          handleDevicePhotoUpload(e.target.files);
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {images.length > 0 && (
                    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                      {images.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="group relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-zinc-950"
                        >
                          <img
                            src={url}
                            alt={`Product photo ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          {idx === 0 && (
                            <span className="absolute left-1.5 top-1.5 rounded-md bg-emerald-400 px-1.5 py-0.5 font-mono text-[9px] font-bold text-zinc-950">
                              COVER
                            </span>
                          )}
                          <div className="absolute inset-x-1 bottom-1 flex items-center justify-between gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                            {idx > 0 ? (
                              <button
                                type="button"
                                onClick={() => handlePromoteImage(idx)}
                                className="rounded-md bg-zinc-950/90 px-1.5 py-0.5 text-[10px] text-white hover:bg-indigo-500"
                              >
                                Make Cover
                              </button>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              aria-label="Remove photo"
                              onClick={() => handleRemoveImage(idx)}
                              className="rounded-md bg-rose-950/90 p-1 text-rose-200 hover:bg-rose-600 hover:text-white"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={extraImageUrl}
                      onChange={(e) => setExtraImageUrl(e.target.value)}
                      placeholder="Or paste an external image URL..."
                      className="min-w-0 flex-1 rounded-xl border border-white/10 bg-zinc-950/80 px-3 py-2 font-mono text-xs text-white placeholder:text-zinc-600 outline-none focus:border-indigo-400"
                    />
                    <button
                      type="button"
                      onClick={handleAddExternalUrl}
                      className="self-start rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-white/30 hover:text-white sm:self-auto"
                    >
                      Add URL
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Description</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-zinc-900/80 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-400"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-1 text-xs text-zinc-300">
                  <label className="inline-flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(e) => setIsFeatured(e.target.checked)}
                      className="rounded border-white/20 bg-zinc-900"
                    />
                    Featured (Shubyte TV &amp; Spotlight)
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="rounded border-white/20 bg-zinc-900"
                    />
                    Active in Catalog
                  </label>
                </div>
              </form>

              <div className="flex shrink-0 items-center justify-end gap-2 border-t border-white/[0.08] bg-zinc-950/95 px-4 py-3.5 sm:gap-3 sm:px-6 sm:py-4">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-2xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-zinc-300 transition hover:border-white/25 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="product-editor-form"
                  disabled={savingProduct || uploadingImages}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-500 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_0_28px_rgba(99,102,241,0.35)] transition hover:bg-indigo-400 disabled:opacity-50"
                >
                  {savingProduct && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingProduct ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
