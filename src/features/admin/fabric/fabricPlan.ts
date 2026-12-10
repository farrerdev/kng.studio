import type { Product, ProductType, SizeId } from "../../../types/catalog";
import { getProductTitle, getProductTypeName } from "../../catalog/catalogUtils";

// Fabric planner ("Tính vải"): how many sets of each product a roll of fabric makes, per size.
// Pure data + maths only; storage is fabricApi.ts and the screen is FabricPlanner.tsx.

export const FABRIC_SIZE_IDS: SizeId[] = ["1", "2"];

export type SizeAmounts = Record<SizeId, number>;

/** One product cut from a fabric, with how many sets per size. */
export type FabricLine = {
  id: string;
  productId: string;
  quantities: SizeAmounts;
};

/** One fabric bought for the batch: its name, how many metres, and what is cut from it. */
export type FabricRoll = {
  id: string;
  name: string;
  meters: number;
  lines: FabricLine[];
};

/** One sewing batch (đợt may). */
export type FabricPlan = {
  id: string;
  title: string;
  /** Printed under the list, e.g. the sewing order for the seamstress. */
  note: string;
  /** Put the leftover metres into the lines so each fabric's lines add up to the whole roll. */
  spreadLeftover: boolean;
  fabrics: FabricRoll[];
  createdAt: string;
};

/** Saved per shop: metres one set takes for each product type, and the name a product goes by in the message. */
export type FabricSettings = {
  typeMeters: Record<string, number>;
  productNames: Record<string, string>;
};

/** A product as the planner sees it: message name and its type's metres per set (size 1 and 2 alike). */
export type FabricGarment = {
  id: string;
  name: string;
  webTitle: string;
  meters: number;
  typeId: string;
  typeName: string;
};

export const createFabricId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const emptySizeAmounts = (): SizeAmounts => ({ "1": 0, "2": 0 });

export const emptyFabricSettings = (): FabricSettings => ({ typeMeters: {}, productNames: {} });

// When a line has no sets yet, "Vừa khít vải" splits it like the shop usually does: 3 size 1 for every 2 size 2.
const DEFAULT_SIZE_WEIGHTS: SizeAmounts = { "1": 3, "2": 2 };

const EPSILON = 1e-6;

export const roundTo = (value: number, step = 0.1) => Math.round(value / step) * step;

/** "2.5", "54", "0.25": at most two decimals, a dot as separator like the shop writes it. */
export const formatMeters = (value: number) => String(Math.round(value * 100) / 100);

/** Accepts "2,5" as well as "2.5". Empty is 0; anything else unreadable is null. */
export function parseDecimal(raw: string) {
  const normalized = raw.trim().replace(",", ".");
  if (!normalized) return 0;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function buildFabricGarments(products: Product[], productTypes: ProductType[], settings: FabricSettings): FabricGarment[] {
  return productTypes.flatMap((productType) =>
    products
      .filter((product) => product.productTypeId === productType.id)
      .map((product) => {
        const webTitle = getProductTitle(product, productTypes);
        return {
          id: product.id,
          name: settings.productNames[product.id]?.trim() || webTitle,
          webTitle,
          meters: settings.typeMeters[productType.id] ?? 0,
          typeId: productType.id,
          typeName: getProductTypeName(productType),
        };
      }),
  );
}

const findGarment = (garments: FabricGarment[], productId: string) => garments.find((garment) => garment.id === productId);

export const getLineSets = (line: FabricLine) => FABRIC_SIZE_IDS.reduce((sum, sizeId) => sum + (line.quantities[sizeId] || 0), 0);

export const getLineMeters = (line: FabricLine, garment: FabricGarment | undefined) => (garment ? getLineSets(line) * garment.meters : 0);

/**
 * A fabric's leftover or shortage up to this many metres is normal (rates are estimates): shown only in soft grey
 * on its own card. Above it, the gap is written next to the fabric's name in the message, and a shortage is
 * also a red warning (card, batch page, batch list); a big leftover is not.
 */
export const FABRIC_GAP_LIMIT = 2;

export type FabricGap = { kind: "short" | "over"; meters: number; isNoted: boolean; isWarning: boolean } | null;

/** "thiếu"/"dư" of a fabric, rounded to 0.1 m; null when it uses the roll exactly. */
export function getFabricGap(summary: { leftover: number }): FabricGap {
  const meters = roundTo(Math.abs(summary.leftover), 0.1);
  if (meters < 0.05) return null;
  const kind = summary.leftover < 0 ? "short" : "over";
  const isNoted = meters > FABRIC_GAP_LIMIT + EPSILON;
  return { kind, meters, isNoted, isWarning: isNoted && kind === "short" };
}

export const formatFabricGap = (gap: NonNullable<FabricGap>) => `${gap.kind === "short" ? "thiếu" : "dư"} ${formatMeters(gap.meters)}m`;

export type FabricSummary = {
  used: number;
  leftover: number;
  sets: number;
  lineMeters: number[];
};

export function getFabricSummary(fabric: FabricRoll, garments: FabricGarment[]): FabricSummary {
  const lineMeters = fabric.lines.map((line) => getLineMeters(line, findGarment(garments, line.productId)));
  const used = lineMeters.reduce((sum, meters) => sum + meters, 0);
  return {
    used,
    leftover: fabric.meters - used,
    sets: fabric.lines.reduce((sum, line) => sum + getLineSets(line), 0),
    lineMeters,
  };
}

/** For each line, how many more sets the leftover still makes (only lines where at least one fits). */
export function getLeftoverOptions(fabric: FabricRoll, garments: FabricGarment[], leftover: number) {
  return fabric.lines.flatMap((line) => {
    const garment = findGarment(garments, line.productId);
    if (!garment || garment.meters <= 0) return [];
    const extraSets = Math.floor((leftover + EPSILON) / garment.meters);
    return extraSets > 0 ? [{ line, garment, extraSets }] : [];
  });
}

/**
 * Largest-remainder split of `total` into whole units (1 m, or 0.1 m when the roll is not a whole number),
 * proportional to `weights`, so the printed numbers add up exactly to the roll.
 */
function splitWhole(total: number, weights: number[]) {
  const unit = Number.isInteger(roundTo(total, 0.01)) ? 1 : 0.1;
  const units = Math.round(total / unit);
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  if (weightSum <= 0) return weights.map(() => 0);
  const raw = weights.map((weight) => (weight / weightSum) * units);
  const floors = raw.map((value) => Math.floor(value + EPSILON));
  let remaining = units - floors.reduce((sum, value) => sum + value, 0);
  const order = raw.map((value, index) => ({ index, rest: value - floors[index] })).sort((a, b) => b.rest - a.rest);
  for (const { index } of order) {
    if (remaining <= 0) break;
    floors[index] += 1;
    remaining -= 1;
  }
  return floors.map((value) => roundTo(value * unit, unit));
}

/**
 * Metres printed after each line: the exact need, or the whole roll spread over the lines when asked. Only a small
 * leftover (up to FABRIC_GAP_LIMIT) is spread: a big one stays out of the lines and is written next to the fabric
 * name instead ("100m … (dư 40m)" with a line of 60, not 100).
 */
export function getPrintedLineMeters(fabric: FabricRoll, summary: FabricSummary, spreadLeftover: boolean) {
  if (spreadLeftover && summary.used > 0 && summary.leftover >= -EPSILON && summary.leftover <= FABRIC_GAP_LIMIT + EPSILON) {
    return splitWhole(fabric.meters, summary.lineMeters);
  }
  return summary.lineMeters.map((meters) => roundTo(meters, 0.1));
}

/**
 * Scale the lines' current proportions (products and sizes) up or down to use as much of the roll as possible,
 * then top up one set at a time while anything still fits. Lines with no sets count as 3 size 1 : 2 size 2.
 */
export function fitFabricLines(fabric: FabricRoll, garments: FabricGarment[]): FabricLine[] {
  const items = fabric.lines.flatMap((line, lineIndex) => {
    const garment = findGarment(garments, line.productId);
    if (!garment || garment.meters <= 0) return [];
    const weights = getLineSets(line) > 0 ? line.quantities : DEFAULT_SIZE_WEIGHTS;
    return FABRIC_SIZE_IDS.filter((sizeId) => weights[sizeId] > 0).map((sizeId) => ({
      lineIndex,
      sizeId,
      weight: weights[sizeId],
      cost: garment.meters,
    }));
  });
  if (items.length === 0 || fabric.meters <= 0) return fabric.lines;

  // Biggest scale whose rounded set counts still fit the roll (cost only grows with the scale).
  const costAt = (scale: number) => items.reduce((sum, item) => sum + Math.round(item.weight * scale) * item.cost, 0);
  const costPerScale = items.reduce((sum, item) => sum + item.weight * item.cost, 0);
  let low = 0;
  let high = (fabric.meters / costPerScale) * 2 + 1;
  for (let step = 0; step < 60; step += 1) {
    const middle = (low + high) / 2;
    if (costAt(middle) <= fabric.meters + EPSILON) low = middle;
    else high = middle;
  }

  const counts = items.map((item) => Math.round(item.weight * low));
  let leftover = fabric.meters - counts.reduce((sum, count, index) => sum + count * items[index].cost, 0);
  // Top up: each round adds one set to whichever fitting item is furthest below its share.
  for (;;) {
    let best = -1;
    let bestGap = -Infinity;
    items.forEach((item, index) => {
      if (item.cost > leftover + EPSILON) return;
      const gap = item.weight / (counts[index] + 1);
      if (gap > bestGap) {
        bestGap = gap;
        best = index;
      }
    });
    if (best < 0) break;
    counts[best] += 1;
    leftover -= items[best].cost;
  }

  return fabric.lines.map((line, lineIndex) => {
    if (!items.some((item) => item.lineIndex === lineIndex)) return line;
    const quantities = emptySizeAmounts();
    items.forEach((item, index) => {
      if (item.lineIndex === lineIndex) quantities[item.sizeId] = counts[index];
    });
    return { ...line, quantities };
  });
}

// A fabric just added and not filled in yet stays out of the message instead of printing "0m".
const isFabricPrinted = (fabric: FabricRoll) =>
  Boolean(fabric.name.trim()) || fabric.meters > 0 || fabric.lines.some((line) => getLineSets(line) > 0);
// A line is printed once it has a product from the web and at least one set.
const isLinePrinted = (line: FabricLine, garments: FabricGarment[]) =>
  Boolean(findGarment(garments, line.productId)) && getLineSets(line) > 0;

/**
 * Order numbers as printed in the message and the Word file, by fabric or line id: "2" for the second fabric,
 * "2.3" for its third product. Only what is printed is counted, so the batch page shows the same numbers
 * the seamstress reads; a fabric or line left out of the message gets none.
 */
export function getFabricNumbers(plan: FabricPlan, garments: FabricGarment[]) {
  const numbers = new Map<string, string>();
  let fabricNumber = 0;
  plan.fabrics.forEach((fabric) => {
    if (!isFabricPrinted(fabric)) return;
    fabricNumber += 1;
    numbers.set(fabric.id, String(fabricNumber));
    let lineNumber = 0;
    fabric.lines.forEach((line) => {
      if (!isLinePrinted(line, garments)) return;
      lineNumber += 1;
      numbers.set(line.id, `${fabricNumber}.${lineNumber}`);
    });
  });
  return numbers;
}

/**
 * The batch written out in the shop's message format, kept in parts so the Word file can style the fabric lines:
 * "1. 150m cúc ban mai" / "1.1 Cổ sen tay dài quần dài: 38 bộ, 22 size1, 16 size2 (96)".
 */
export type FabricPlanText = {
  title: string;
  blocks: { heading: string; lines: string[] }[];
  note: string;
};

export function getFabricPlanText(plan: FabricPlan, garments: FabricGarment[]): FabricPlanText {
  const numbers = getFabricNumbers(plan, garments);
  const blocks = plan.fabrics.filter(isFabricPrinted).map((fabric) => {
    const summary = getFabricSummary(fabric, garments);
    const printed = getPrintedLineMeters(fabric, summary, plan.spreadLeftover);
    const lines = fabric.lines.flatMap((line, index) => {
      const garment = findGarment(garments, line.productId);
      if (!garment || !isLinePrinted(line, garments)) return [];
      const sizes = FABRIC_SIZE_IDS.filter((sizeId) => line.quantities[sizeId] > 0);
      const sizeText = sizes.map((sizeId) => `${line.quantities[sizeId]} size${sizeId}`).join(", ");
      const setsText = sizes.length > 1 ? `${getLineSets(line)} bộ, ` : "";
      return [`${numbers.get(line.id)} ${garment.name}: ${setsText}${sizeText} (${formatMeters(printed[index])})`];
    });
    // Only a gap worth mentioning to mẹ goes next to the fabric name: "1. 100m Hoa xanh baby (dư 3m)".
    const gap = getFabricGap(summary);
    const gapText = gap?.isNoted ? ` (${formatFabricGap(gap)})` : "";
    return { heading: `${numbers.get(fabric.id)}. ${`${formatMeters(fabric.meters)}m ${fabric.name.trim()}`.trim()}${gapText}`, lines };
  });
  return { title: plan.title.trim(), blocks, note: plan.note.trim() };
}

export function createFabricPlanMessage(plan: FabricPlan, garments: FabricGarment[]) {
  const { title, blocks, note } = getFabricPlanText(plan, garments);
  return [title, ...blocks.flatMap((block) => [block.heading, ...block.lines]), ...(note ? ["–", note] : [])].filter(Boolean).join("\n");
}

/** Sets of each product and size across every fabric of the batch, in catalog order. */
export function getBatchTotals(plan: FabricPlan, garments: FabricGarment[]) {
  return garments
    .map((garment) => {
      const quantities = emptySizeAmounts();
      for (const fabric of plan.fabrics) {
        for (const line of fabric.lines) {
          if (line.productId !== garment.id) continue;
          FABRIC_SIZE_IDS.forEach((sizeId) => {
            quantities[sizeId] += line.quantities[sizeId] || 0;
          });
        }
      }
      const sets = FABRIC_SIZE_IDS.reduce((sum, sizeId) => sum + quantities[sizeId], 0);
      return { garment, quantities, sets };
    })
    .filter((row) => row.sets > 0);
}

export type BatchProductRow = {
  fabricName: string;
  quantities: SizeAmounts;
  sets: number;
};

export type BatchProductGroup = {
  garment: FabricGarment;
  quantities: SizeAmounts;
  sets: number;
  rows: BatchProductRow[];
};

/**
 * The batch by product (each neck style on its own): which fabrics (colours) it is sewn in, with sets per size. Products in catalog order, fabrics in the batch's order; the same fabric twice is one row.
 */
export function getBatchProductBreakdown(plan: FabricPlan, garments: FabricGarment[]): BatchProductGroup[] {
  const groups = new Map<string, BatchProductGroup>();
  garments.forEach((garment) => groups.set(garment.id, { garment, quantities: emptySizeAmounts(), sets: 0, rows: [] }));
  plan.fabrics.forEach((fabric) => {
    const fabricName = fabric.name.trim() || "vải chưa đặt tên";
    fabric.lines.forEach((line) => {
      const group = groups.get(line.productId);
      const sets = getLineSets(line);
      if (!group || sets <= 0) return;
      let row = group.rows.find((item) => item.fabricName === fabricName);
      if (!row) {
        row = { fabricName, quantities: emptySizeAmounts(), sets: 0 };
        group.rows.push(row);
      }
      FABRIC_SIZE_IDS.forEach((sizeId) => {
        row!.quantities[sizeId] += line.quantities[sizeId] || 0;
        group.quantities[sizeId] += line.quantities[sizeId] || 0;
      });
      row.sets += sets;
      group.sets += sets;
    });
  });
  return [...groups.values()].filter((group) => group.sets > 0);
}

/** Product types used in the batch that still have no metres per set. */
export function getTypesMissingMeters(plan: FabricPlan, garments: FabricGarment[]) {
  const usedIds = new Set(plan.fabrics.flatMap((fabric) => fabric.lines.map((line) => line.productId)));
  const missing = new Map<string, string>();
  garments.forEach((garment) => {
    if (usedIds.has(garment.id) && garment.meters <= 0) missing.set(garment.typeId, garment.typeName);
  });
  return [...missing].map(([id, name]) => ({ id, name }));
}

/** The list with the item at `from` taken out and put back at `to` (drag and drop, or one step with the arrow keys). */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export const createFabricLine = (productId = ""): FabricLine => ({
  id: createFabricId("line"),
  productId,
  quantities: emptySizeAmounts(),
});

// A new fabric starts with two empty product lines, ready to pick.
export const createFabricRoll = (productId = ""): FabricRoll => ({
  id: createFabricId("fabric"),
  name: "",
  meters: 0,
  lines: [createFabricLine(productId), createFabricLine()],
});

export function createFabricPlan(note = "", productId = ""): FabricPlan {
  const today = new Date();
  return {
    id: createFabricId("plan"),
    title: `Chi tiết may đợt ${today.getDate()}/${today.getMonth() + 1}`,
    note,
    spreadLeftover: true,
    fabrics: [createFabricRoll(productId)],
    createdAt: today.toISOString(),
  };
}

const toCount = (value: unknown) => {
  const number = Math.floor(Number(value));
  return Number.isFinite(number) && number > 0 ? number : 0;
};

const toMeters = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

/** Reads fabrics saved as JSON (DB or browser) defensively: bad entries become empty values, never a crash. */
export function normalizeFabricRolls(value: unknown): FabricRoll[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((fabric): fabric is Record<string, unknown> => !!fabric && typeof fabric === "object")
    .map((fabric) => ({
      id: typeof fabric.id === "string" && fabric.id ? fabric.id : createFabricId("fabric"),
      name: typeof fabric.name === "string" ? fabric.name : "",
      meters: toMeters(fabric.meters),
      lines: (Array.isArray(fabric.lines) ? fabric.lines : [])
        .filter((line): line is Record<string, unknown> => !!line && typeof line === "object")
        .map((line) => {
          const quantities = (line.quantities ?? {}) as Record<string, unknown>;
          return {
            id: typeof line.id === "string" && line.id ? line.id : createFabricId("line"),
            productId: typeof line.productId === "string" ? line.productId : "",
            quantities: { "1": toCount(quantities["1"]), "2": toCount(quantities["2"]) },
          };
        }),
    }));
}
