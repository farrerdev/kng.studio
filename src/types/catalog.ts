export type SizeId = "1" | "2";

export type SizeOption = {
  id: SizeId;
  label: string;
  range: string;
};

export type ProductImage = {
  id: string;
  src: string;
  alt: string;
};

export type ProductPattern = {
  id: string;
  name: string;
  accent: string;
  image: ProductImage;
  availableSizes: SizeId[];
};

/** One of the shop's fabrics, with what the storefront says about it ("Vải xô muslin là gì?"). */
export type Fabric = {
  id: string;
  name: string;
  intro: string;
  /** Qualities, one per bullet. */
  items: string[];
};

/** A fabric a product type is sewn in (name from the shop's fabric list), with the price of one set in it. */
export type ProductFabric = {
  id: string;
  /** Ends product titles: "Vải xô muslin". */
  name: string;
  /** Empty = the type's price. */
  price: string;
};

export type ProductType = {
  id: string;
  name: string;
  /** The first fabric's price; kept for products without a fabric. */
  price: string;
  /** At least one; the first is the default for new products. */
  fabrics: ProductFabric[];
  coverImage: ProductImage;
  sizeChartImage: ProductImage;
};

export type Product = {
  id: string;
  productTypeId: string;
  /** One of its type's fabrics (ProductFabric.id). */
  fabricId?: string | null;
  name: string;
  price: string;
  fit: string;
  material: string;
  shopeeUrl?: string;
  /** Đồng taken off the product type's price for this product only (0 or missing = no discount). */
  discount?: number;
  /** false = hidden from the storefront by the admin (independent of stock). */
  active?: boolean;
  patterns: ProductPattern[];
  modelImages: ProductImage[];
  sizeChartImage: ProductImage;
};
