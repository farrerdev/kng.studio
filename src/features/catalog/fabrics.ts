import type { Fabric, Product, ProductFabric, ProductType } from "../../types/catalog";

// The shop's fabrics are declared once (admin "Chất vải": name + what the storefront says about it).
// A product type ticks the fabrics it is sewn in, each with its own price; a product picks one of its
// type's fabrics and its title ends with the fabric's name ("Tay ngắn quần dài - Cổ sen - Vải xô muslin").
// Keep in sync with lib/productPreview.mjs and migration 202612100001_product_fabrics.sql.

/** Everything sewn before fabrics could be chosen is xô muslin. */
export const DEFAULT_FABRIC_ID = "xo-muslin";

/** The seeded fabrics, used until the fabrics table exists (and by the offline mock catalog). */
export const DEFAULT_FABRICS: Fabric[] = [
  {
    id: DEFAULT_FABRIC_ID,
    name: "Vải xô muslin",
    intro: "Đây là vải 100% cotton, dệt 2 lớp, với các đặc điểm:",
    items: [
      "Thoáng khí và siêu nhẹ: cấu trúc dệt thưa giúp không khí lưu thông dễ dàng, mang lại cảm giác mát mẻ.",
      "Thấm hút tốt: hút ẩm nhanh, rất phù hợp với khí hậu nhiệt đới.",
      "Mềm mại: êm dịu với làn da và mềm hơn sau mỗi lần giặt.",
      "Lành tính: dịu nhẹ, không gây kích ứng, là lựa chọn phổ biến cho trẻ sơ sinh và da nhạy cảm.",
    ],
  },
  {
    id: "xo-cotton",
    name: "Vải xô cotton",
    intro: "Cũng là vải 100% cotton dệt kiểu xô, nhưng mặt vải phẳng và đanh hơn xô muslin:",
    items: [
      "Phẳng, ít nhăn: mặc lên gọn gàng, giữ form tốt.",
      "Thoáng mát, thấm hút tốt: dễ chịu cả những ngày nóng.",
      "Mềm, lành tính: êm với da và mềm dần sau mỗi lần giặt.",
    ],
  },
];

/**
 * A type's fabrics from its row ([{ id, price }]), named from the shop's fabric list. A type saved
 * before the fabrics migration is xô muslin at its own price.
 */
export function normalizeTypeFabrics(value: unknown, typePrice: string, fabrics: Fabric[]): ProductFabric[] {
  const entries = Array.isArray(value)
    ? value.flatMap((entry) =>
        entry && typeof entry === "object" && typeof entry.id === "string" && entry.id
          ? [{ id: entry.id as string, price: String(entry.price ?? ""), name: String(entry.name ?? "") }]
          : [],
      )
    : [];
  const list = entries.length > 0 ? entries : [{ id: DEFAULT_FABRIC_ID, price: typePrice, name: "" }];
  return list.map((entry) => ({
    id: entry.id,
    name: fabrics.find((fabric) => fabric.id === entry.id)?.name ?? entry.name ?? entry.id,
    price: entry.price,
  }));
}

/** What is stored in product_types.fabrics: ids and prices only, names live in the fabrics table. */
export function toStoredTypeFabrics(fabrics: ProductFabric[]) {
  return fabrics.map(({ id, price }) => ({ id, price }));
}

/** The fabric this product is sewn in, or null if its type no longer offers it. */
export function getProductFabric(product: Product, productTypes: ProductType[]): ProductFabric | null {
  const productType = productTypes.find((type) => type.id === product.productTypeId);
  return productType?.fabrics?.find((fabric) => fabric.id === product.fabricId) ?? null;
}

/** Shop fabrics that at least one of these products is sewn in, in the shop's order. */
export function getUsedFabrics(fabrics: Fabric[], products: Product[]) {
  const used = new Set(products.map((product) => product.fabricId));
  return fabrics.filter((fabric) => used.has(fabric.id));
}
