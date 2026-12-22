// Public shopping rules: shown on the storefront (policy list, product page, modal) and in the
// 3D shop (policy board, shop owner answers). Edit here only. The "Vải … là gì?" sections come from
// the shop's fabrics (admin "Chất vải") and are slotted in before the care guide.
import type { Fabric } from "../../types/catalog";

export type PolicySection =
  | {
      id: string;
      title: string;
      body: string;
      items?: never;
    }
  | {
      id: string;
      title: string;
      body?: never;
      /** Optional lead-in sentence above the list. */
      intro?: string;
      items: string[];
    };

export const POLICY_SECTIONS: PolicySection[] = [
  {
    id: "gift",
    title: "Quà tặng",
    body: "Mỗi set được tặng kèm dây buộc tóc scrunchies cùng họa tiết với sản phẩm.",
  },
  {
    id: "shipping",
    title: "Phí vận chuyển",
    body: "Phí vận chuyển đồng giá 20k. Shop miễn phí vận chuyển cho đơn từ 2 bộ.",
  },
  {
    id: "discount",
    title: "Giảm giá",
    body: "Giảm 10.000đ cho mỗi bộ từ bộ thứ 3.",
  },
  {
    id: "payment",
    title: "Thanh toán",
    body: "Khách hàng vui lòng thanh toán trước để shop xác nhận và chuẩn bị đơn.",
  },
  {
    id: "returns",
    title: "Đổi hàng",
    items: [
      "Khách hàng vui lòng quay video khi nhận hàng và mở gói sản phẩm.",
      "Với sản phẩm lỗi do nhà sản xuất hoặc shop giao sai mẫu, KNG hỗ trợ đổi 1-1 và chịu toàn bộ chi phí đổi hàng.",
      "Với sản phẩm không ưng ý hoặc không vừa, khách có thể đổi sang sản phẩm khác giá thấp hơn hoặc bằng giá sản phẩm cũ trong vòng 3 ngày kể từ ngày nhận hàng.",
      "Khách hàng chịu 1 đầu phí vận chuyển đổi hàng, KNG hỗ trợ 1 đầu vận chuyển gửi lại.",
      "Lưu ý: shop chỉ hỗ trợ đổi 1 lần duy nhất.",
    ],
  },
  {
    id: "care",
    title: "Hướng dẫn bảo quản",
    items: [
      "Giặt máy ở chế độ nhẹ và không dùng chất tẩy.",
      "Phơi nơi thoáng mát, tránh nắng gắt.",
      "Hạn chế sấy nóng để vải không bị khô cứng hoặc co rút.",
      "Ưu tiên ủi hơi nước. Vải xô mềm hơn sau mỗi lần giặt.",
    ],
  },
];

export const RETURNS_POLICY_SECTION = POLICY_SECTIONS.find((section) => section.id === "returns");

/** The exchange rules' own page, linked from Google Merchant Center: don't change the slug. */
export const RETURNS_POLICY_PAGE = {
  slug: "chinh-sach-doi-tra",
  title: "Chính sách đổi hàng",
  description: "Chính sách đổi hàng của KNG.studio: điều kiện, thời hạn và phí vận chuyển khi đổi sản phẩm.",
};

/** "Vải xô muslin là gì?" for each fabric that has something to say. */
export function getFabricSections(fabrics: Fabric[]): PolicySection[] {
  return fabrics.flatMap((fabric) => {
    const items = fabric.items.map((item) => item.trim()).filter(Boolean);
    const intro = fabric.intro.trim();
    if (!fabric.name.trim() || (!intro && items.length === 0)) return [];
    return [{ id: fabric.id, title: `${fabric.name.trim()} là gì?`, intro: intro || undefined, items }];
  });
}

/** The rules with the fabric explainers before the care guide, as the storefront lists them. */
export function getPolicySections(fabrics: Fabric[]): PolicySection[] {
  const careIndex = POLICY_SECTIONS.findIndex((section) => section.id === "care");
  const at = careIndex === -1 ? POLICY_SECTIONS.length : careIndex;
  return [...POLICY_SECTIONS.slice(0, at), ...getFabricSections(fabrics), ...POLICY_SECTIONS.slice(at)];
}
