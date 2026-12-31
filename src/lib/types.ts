import type { ShubyteCategory } from './categories';

export interface Product {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: ShubyteCategory;
  subcategory: string;
  price_inr: number;
  compare_at_inr?: number | null;
  stock: number;
  images: string[];
  attributes: Record<string, string | number | string[]>;
  is_featured: boolean;
  is_active: boolean;
}

export interface OrderItem {
  product_id: string;
  title: string;
  price_inr: number;
  quantity: number;
  image?: string;
}

export interface Order {
  id: string;
  order_code: string;
  user_id: string | null;
  customer_email: string;
  customer_phone: string | null;
  shipping_address: Record<string, string>;
  items: OrderItem[];
  total_inr: number;
  payment_method: 'upi_manual' | 'whatsapp_cod' | 'gateway_test' | 'gateway_live';
  payment_status: 'pending' | 'paid' | 'failed' | 'refunded';
  fulfillment_status:
    | 'confirmed'
    | 'packed'
    | 'shipped'
    | 'out_for_delivery'
    | 'delivered'
    | 'cancelled';
  courier_name: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  driver_tracking_token?: string | null;
  driver_latitude?: number | null;
  driver_longitude?: number | null;
  driver_accuracy_m?: number | null;
  driver_location_updated_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderEvent {
  id: string;
  order_id: string;
  status: string;
  location: string | null;
  note: string | null;
  created_at: string;
}
