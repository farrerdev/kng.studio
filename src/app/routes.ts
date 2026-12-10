export function getStorefrontSlugFromPath() {
  if (typeof window === "undefined") return null;
  const path = decodeURIComponent(window.location.pathname).replace(/^\/+|\/+$/g, "");
  if (!path || path === "admin" || path.startsWith("admin/")) return null;
  return path.split("/")[0] || null;
}

export type AdminScreen = "catalog" | "stats" | "order" | "fabric" | "materials" | "types";

// Admin tabs have their own URLs; any other /admin/<slug> is a product type inside "Sản phẩm".
export const ADMIN_SCREEN_PATHS: Record<AdminScreen, string> = {
  stats: "/admin",
  catalog: "/admin/san-pham",
  order: "/admin/tao-don",
  fabric: "/admin/tinh-vai",
  materials: "/admin/chat-vai",
  types: "/admin/loai-san-pham",
};

const ADMIN_RESERVED_SEGMENTS = new Set(["san-pham", "tao-don", "tinh-vai", "chat-vai", "loai-san-pham"]);

function getAdminSegment() {
  if (typeof window === "undefined") return null;
  const path = decodeURIComponent(window.location.pathname).replace(/^\/+|\/+$/g, "");
  if (path === "admin" || !path.startsWith("admin/")) return null;
  return path.split("/")[1] || null;
}

export function getAdminProductTypeSlugFromPath() {
  const segment = getAdminSegment();
  return segment && !ADMIN_RESERVED_SEGMENTS.has(segment) ? segment : null;
}

export function getAdminScreenFromPath(): AdminScreen {
  const segment = getAdminSegment();
  if (!segment) return "stats";
  if (segment === "tao-don") return "order";
  if (segment === "tinh-vai") return "fabric";
  if (segment === "chat-vai") return "materials";
  if (segment === "loai-san-pham") return "types";
  return "catalog";
}

// "Tính vải" lists the sewing batches; a batch and the rates open over the list as detail pages.
//   /admin/tinh-vai            → rates row + list of sewing batches
//   /admin/tinh-vai/dinh-muc   → detail: metres per product type + message names
//   /admin/tinh-vai/<planId>   → detail: one batch, fabrics + message preview
export type FabricRoute = { view: "plans" } | { view: "rates" } | { view: "plan"; planId: string };

const FABRIC_RATES_SEGMENT = "dinh-muc";

export function getFabricRouteFromPath(): FabricRoute {
  if (typeof window === "undefined") return { view: "plans" };
  const parts = decodeURIComponent(window.location.pathname).replace(/^\/+|\/+$/g, "").split("/");
  if (parts[0] !== "admin" || parts[1] !== "tinh-vai" || !parts[2]) return { view: "plans" };
  if (parts[2] === FABRIC_RATES_SEGMENT) return { view: "rates" };
  return { view: "plan", planId: parts[2] };
}

export function getFabricPath(route: FabricRoute) {
  if (route.view === "rates") return `${ADMIN_SCREEN_PATHS.fabric}/${FABRIC_RATES_SEGMENT}`;
  if (route.view === "plan") return `${ADMIN_SCREEN_PATHS.fabric}/${encodeURIComponent(route.planId)}`;
  return ADMIN_SCREEN_PATHS.fabric;
}
