import { ChevronDown, Plus, Sparkles, Trash2, X } from "lucide-react";
import { sizeOptions } from "../../../data/mockCatalog";
import type { SizeId } from "../../../types/catalog";
import { DragHandle, NumberInput, QuantityStepper } from "./FabricInputs";
import type { useDragReorder } from "./useDragReorder";
import {
  formatMeters,
  getFabricGap,
  getFabricSummary,
  getLeftoverOptions,
  getLineSets,
  roundTo,
  type FabricGarment,
  type FabricLine,
  type FabricRoll,
} from "./fabricPlan";

export type FabricGarmentGroup = {
  typeId: string;
  typeName: string;
  garments: FabricGarment[];
};

type FabricRollCardProps = {
  fabric: FabricRoll;
  /** Order numbers as printed in the message, by fabric or line id (see getFabricNumbers). */
  numbers: Map<string, string>;
  garments: FabricGarment[];
  hiddenProductIds: Set<string>;
  onChange: (recipe: (fabric: FabricRoll) => FabricRoll) => void;
  /** Opens the product picker for a line, or for a new line when `lineId` is null. */
  onPickProduct: (lineId: string | null, trigger: HTMLElement) => void;
  onRemove: () => void;
  /** Drag and drop for this batch: the fabric's place among fabrics, and its lines among themselves. */
  reorder: ReturnType<typeof useDragReorder>;
  fabricIndex: number;
  fabricCount: number;
  onFit: () => void;
  onRemoveLine: (lineId: string) => void;
  onEditTypeMeters: (typeId: string) => void;
};

const SHORT_EPSILON = 0.005;

export const getFabricLabel = (fabric: FabricRoll) => fabric.name.trim() || "vải chưa đặt tên";

export function FabricRollCard({
  fabric,
  numbers,
  garments,
  hiddenProductIds,
  onChange,
  onPickProduct,
  onRemove,
  reorder,
  fabricIndex,
  fabricCount,
  onFit,
  onRemoveLine,
  onEditTypeMeters,
}: FabricRollCardProps) {
  const summary = getFabricSummary(fabric, garments);
  const isShort = summary.leftover < -SHORT_EPSILON;
  const gap = getFabricGap(summary);
  const usedPercent = fabric.meters > 0 ? Math.min(100, (summary.used / fabric.meters) * 100) : summary.used > 0 ? 100 : 0;
  const leftoverOptions = summary.sets > 0 && !isShort ? getLeftoverOptions(fabric, garments, summary.leftover) : [];
  const label = getFabricLabel(fabric);
  const fabricNumber = numbers.get(fabric.id);

  const updateLine = (lineId: string, recipe: (line: FabricLine) => FabricLine) =>
    onChange((item) => ({ ...item, lines: item.lines.map((line) => (line.id === lineId ? recipe(line) : line)) }));
  const setQuantity = (lineId: string, sizeId: SizeId, quantity: number) =>
    updateLine(lineId, (line) => ({ ...line, quantities: { ...line.quantities, [sizeId]: Math.max(0, quantity) } }));

  return (
    <article
      className={`admin-card fabric-roll${isShort ? " is-short" : ""}${gap?.isWarning ? " is-gap-warning" : ""}${reorder.getItemClass("fabrics", fabricIndex)}`}
      data-reorder="fabrics"
    >
      <div className={`fabric-roll-head${fabricCount > 1 ? " has-drag" : ""}`}>
        <span
          className={fabricNumber ? "fabric-roll-number" : "fabric-roll-number is-empty"}
          title={fabricNumber ? `Vải ${fabricNumber} trong tin nhắn` : "Chưa có trong tin nhắn: nhập tên vải hoặc số mét"}
        >
          {fabricNumber ? `${fabricNumber}.` : "–"}
        </span>
        <input
          id={`fabric-name-${fabric.id}`}
          className="fabric-roll-name"
          list="fabric-name-options"
          aria-label="Tên vải"
          value={fabric.name}
          placeholder="Tên vải, vd. cúc ban mai"
          onChange={(event) => onChange((item) => ({ ...item, name: event.target.value }))}
        />
        <span className="fabric-unit">
          <NumberInput value={fabric.meters} label={`Số mét ${label}`} onCommit={(meters) => onChange((item) => ({ ...item, meters }))} />
          <span>m</span>
        </span>
        <button className="icon-button danger" type="button" aria-label={`Xoá ${label}`} title="Xoá vải" onClick={onRemove}>
          <Trash2 size={16} aria-hidden="true" />
        </button>
        {fabricCount > 1 ? <DragHandle label={label} handleProps={reorder.getHandleProps("fabrics", fabricIndex, fabricCount)} /> : null}
      </div>

      <p className="fabric-meter-text">
        <strong>
          {formatMeters(roundTo(summary.used, 0.1))} / {formatMeters(fabric.meters)} m
        </strong>
        <span>{summary.sets} bộ</span>
        {gap ? (
          <span className={gap.isWarning ? "fabric-gap is-warning" : "fabric-gap"}>
            {gap.kind === "short" ? "thiếu" : "dư"} {formatMeters(gap.meters)} m
          </span>
        ) : null}
        <span className="fabric-meter" aria-hidden="true">
          <span style={{ width: `${usedPercent}%` }} />
        </span>
      </p>

      <ul className="fabric-lines">
        {fabric.lines.map((line, lineIndex) => {
          const garment = garments.find((item) => item.id === line.productId);
          const lineNumber = numbers.get(line.id);
          return (
            <li
              key={line.id}
              className={`${fabric.lines.length > 1 ? "has-drag" : ""}${reorder.getItemClass(`lines:${fabric.id}`, lineIndex)}`.trim() || undefined}
              data-reorder={`lines:${fabric.id}`}
            >
              <button
                type="button"
                className={garment ? "fabric-product-button" : "fabric-product-button is-empty"}
                aria-haspopup="dialog"
                aria-label={garment ? `Sản phẩm${lineNumber ? ` ${lineNumber}` : ""}: ${garment.name}. Bấm để đổi` : "Chọn sản phẩm"}
                onClick={(event) => onPickProduct(line.id, event.currentTarget)}
              >
                {/* Kept even when empty, so product names line up; a line gets its number once it has sets. */}
                <span className="fabric-line-number" aria-hidden="true">
                  {lineNumber}
                </span>
                <span className="fabric-product-name">
                  {garment
                    ? `${garment.name}${hiddenProductIds.has(garment.id) ? " (đang ẩn)" : ""}`
                    : line.productId
                      ? "Sản phẩm đã xoá, chọn lại"
                      : "Chọn sản phẩm"}
                </span>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
              <div className="fabric-line-sizes">
                {sizeOptions.map((size) => (
                  <QuantityStepper
                    key={size.id}
                    sizeLabel={size.label}
                    shortLabel={`S${size.id}`}
                    value={line.quantities[size.id]}
                    onChange={(quantity) => setQuantity(line.id, size.id, quantity)}
                  />
                ))}
              </div>
              <div className="fabric-line-total">
                <strong>{formatMeters(roundTo(summary.lineMeters[lineIndex], 0.1))} m</strong>
                {garment && garment.meters <= 0 ? (
                  <button className="fabric-link" type="button" onClick={() => onEditTypeMeters(garment.typeId)}>
                    nhập m/bộ
                  </button>
                ) : (
                  <span title={`${getLineSets(line)} bộ × ${formatMeters(garment?.meters ?? 0)} m`}>{getLineSets(line)} bộ</span>
                )}
              </div>
              <button className="icon-button" type="button" aria-label="Xoá dòng này" title="Xoá dòng" onClick={() => onRemoveLine(line.id)}>
                <X size={16} aria-hidden="true" />
              </button>
              {fabric.lines.length > 1 ? (
                <DragHandle
                  label={garment?.name ?? "dòng này"}
                  handleProps={reorder.getHandleProps(`lines:${fabric.id}`, lineIndex, fabric.lines.length)}
                />
              ) : null}
            </li>
          );
        })}
      </ul>

      {leftoverOptions.length > 0 ? (
        <div className="fabric-hints">
          <span>Dư {formatMeters(roundTo(summary.leftover, 0.1))} m, đủ thêm:</span>
          {leftoverOptions.map((option) => (
            <div key={option.line.id} className="fabric-hint">
              <span>
                {option.extraSets} bộ {option.garment.name}
              </span>
              <div>
                {sizeOptions.map((size) => (
                  <button
                    key={size.id}
                    className="admin-button small ghost"
                    type="button"
                    onClick={() => setQuantity(option.line.id, size.id, option.line.quantities[size.id] + 1)}
                  >
                    +1 S{size.id}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="fabric-roll-actions">
        <button className="admin-button small ghost" type="button" aria-haspopup="dialog" onClick={(event) => onPickProduct(null, event.currentTarget)}>
          <Plus size={15} aria-hidden="true" />
          Sản phẩm
        </button>
        <button className="admin-button small primary" type="button" disabled={fabric.meters <= 0 || fabric.lines.length === 0} onClick={onFit}>
          <Sparkles size={15} aria-hidden="true" />
          Vừa khít
        </button>
      </div>
    </article>
  );
}
