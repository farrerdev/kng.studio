import { supabase } from "../../../lib/supabase";
import { emptyFabricSettings, normalizeFabricRolls, type FabricPlan, type FabricSettings } from "./fabricPlan";

// Storage for the fabric planner: Supabase tables from 202612070001_fabric_planner.sql,
// or this browser's localStorage until that migration has been run.

export type FabricStorageMode = "db" | "local";

export type FabricData = {
  mode: FabricStorageMode;
  settings: FabricSettings;
  plans: FabricPlan[];
};

export const FABRIC_MIGRATION_FILE = "supabase/migrations/202612070001_fabric_planner.sql";

type FabricPlanRow = {
  id: string;
  title: string | null;
  note: string | null;
  spread_leftover: boolean | null;
  fabrics: unknown;
  created_at: string | null;
};

type FabricTypeRateRow = { product_type_id: string; meters: number | string | null };
type FabricProductNameRow = { product_id: string; name: string | null };

type SupabaseError = { code?: string; message?: string } | null;

const LOCAL_STORAGE_KEY = "kng.admin.fabric-planner.v2";
// First local-only version (sample garments, no products): nothing in it maps to the catalog, so it is dropped.
const LEGACY_LOCAL_STORAGE_KEY = "kng.admin.fabric-planner";
const PLAN_LIMIT = 100;

const isMissingTableError = (error: SupabaseError) =>
  !!error && (error.code === "42P01" || error.code === "PGRST205" || /does not exist|could not find the table/i.test(error.message ?? ""));

const rowToPlan = (row: FabricPlanRow): FabricPlan => ({
  id: row.id,
  title: row.title ?? "",
  note: row.note ?? "",
  spreadLeftover: row.spread_leftover !== false,
  fabrics: normalizeFabricRolls(row.fabrics),
  createdAt: row.created_at ?? new Date().toISOString(),
});

const planToRow = (plan: FabricPlan) => ({
  id: plan.id,
  title: plan.title,
  note: plan.note,
  spread_leftover: plan.spreadLeftover,
  fabrics: plan.fabrics,
  created_at: plan.createdAt,
  updated_at: new Date().toISOString(),
});

function readLocalFabricData(): FabricData {
  try {
    window.localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY);
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as { settings?: Partial<FabricSettings>; plans?: FabricPlanRow[] }) : null;
    if (parsed) {
      return {
        mode: "local",
        settings: {
          typeMeters: { ...(parsed.settings?.typeMeters ?? {}) },
          productNames: { ...(parsed.settings?.productNames ?? {}) },
        },
        plans: Array.isArray(parsed.plans) ? parsed.plans.filter((row) => typeof row?.id === "string").map(rowToPlan) : [],
      };
    }
  } catch {
    // Unreadable or blocked storage: start empty.
  }
  return { mode: "local", settings: emptyFabricSettings(), plans: [] };
}

export function saveLocalFabricData(settings: FabricSettings, plans: FabricPlan[]) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ settings, plans: plans.map(planToRow) }));
  } catch {
    // Storage blocked: the plan just lives in memory for this visit.
  }
}

export async function loadFabricData(): Promise<FabricData> {
  if (!supabase) return readLocalFabricData();

  const [ratesResult, namesResult, plansResult] = await Promise.all([
    supabase.from("fabric_type_rates").select("product_type_id, meters"),
    supabase.from("fabric_product_names").select("product_id, name"),
    supabase.from("fabric_plans").select("id, title, note, spread_leftover, fabrics, created_at").order("created_at", { ascending: false }).limit(PLAN_LIMIT),
  ]);

  if ([ratesResult.error, namesResult.error, plansResult.error].some(isMissingTableError)) return readLocalFabricData();
  if (ratesResult.error) throw ratesResult.error;
  if (namesResult.error) throw namesResult.error;
  if (plansResult.error) throw plansResult.error;

  const settings = emptyFabricSettings();
  ((ratesResult.data ?? []) as FabricTypeRateRow[]).forEach((row) => {
    const meters = Number(row.meters);
    if (Number.isFinite(meters) && meters > 0) settings.typeMeters[row.product_type_id] = meters;
  });
  ((namesResult.data ?? []) as FabricProductNameRow[]).forEach((row) => {
    if (row.name?.trim()) settings.productNames[row.product_id] = row.name;
  });

  return { mode: "db", settings, plans: ((plansResult.data ?? []) as FabricPlanRow[]).map(rowToPlan) };
}

export async function saveFabricPlanToDb(plan: FabricPlan) {
  if (!supabase) return;
  const { error } = await supabase.from("fabric_plans").upsert(planToRow(plan));
  if (error) throw error;
}

export async function deleteFabricPlanFromDb(planId: string) {
  if (!supabase) return;
  const { error } = await supabase.from("fabric_plans").delete().eq("id", planId);
  if (error) throw error;
}

/** Writes only what changed since `previous`: metres per product type, and message names (cleared names are deleted). */
export async function saveFabricSettingsToDb(next: FabricSettings, previous: FabricSettings) {
  if (!supabase) return;
  const updatedAt = new Date().toISOString();

  const rateRows = Object.entries(next.typeMeters)
    .filter(([typeId, meters]) => (previous.typeMeters[typeId] ?? 0) !== meters)
    .map(([typeId, meters]) => ({ product_type_id: typeId, meters: Math.round(meters * 100) / 100, updated_at: updatedAt }));

  const nameIds = new Set([...Object.keys(next.productNames), ...Object.keys(previous.productNames)]);
  const nameRows: { product_id: string; name: string; updated_at: string }[] = [];
  const clearedNameIds: string[] = [];
  nameIds.forEach((productId) => {
    const name = next.productNames[productId]?.trim() ?? "";
    if (name === (previous.productNames[productId]?.trim() ?? "")) return;
    if (name) nameRows.push({ product_id: productId, name, updated_at: updatedAt });
    else clearedNameIds.push(productId);
  });

  const results = await Promise.all([
    rateRows.length > 0 ? supabase.from("fabric_type_rates").upsert(rateRows) : null,
    nameRows.length > 0 ? supabase.from("fabric_product_names").upsert(nameRows) : null,
    clearedNameIds.length > 0 ? supabase.from("fabric_product_names").delete().in("product_id", clearedNameIds) : null,
  ]);
  const failed = results.find((result) => result?.error);
  if (failed?.error) throw failed.error;
}
