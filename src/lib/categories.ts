export const SHUBYTE_CATEGORIES = [
  { slug: 'electronics', label: 'Electronics' },
  { slug: 'clothing', label: 'Clothing' },
  { slug: 'footwear', label: 'Footwear' },
  { slug: 'lifestyle', label: 'Lifestyle' },
  { slug: 'kitchenware', label: 'Kitchenware' },
  { slug: 'kids', label: 'Kids' },
] as const;

export type ShubyteCategory = (typeof SHUBYTE_CATEGORIES)[number]['slug'];