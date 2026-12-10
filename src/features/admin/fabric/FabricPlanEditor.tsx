import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Copy, Plus, Sparkles, Trash2, X } from "lucide-react";
import { sizeOptions } from "../../../data/mockCatalog";
import { copyTextToClipboard } from "../../../shared/utils/clipboard";
import { AutoGrowTextarea, NumberInput } from "./FabricInputs";
import {
  createFabricLine,
  createFabricPlanMessage,
  createFabricRoll,
  FABRIC_GAP_LIMIT,
  fitFabricLines,
  formatMeters,
  getBatchTotals,
  getBatchProductBreakdown,
  formatFabricGap,
  getFabricGap,
  getFabricNumbers,
  getFabricSummary,
  getTypesMissingMeters,
  moveItem,
  roundTo,
  type FabricGarment,
  type FabricPlan,
  type FabricRoll,
  type FabricSettings,
} from "./fabricPlan";
import { FabricProductPicker } from "./FabricProductPicker";
import { useDragReorder } from "./useDragReorder";
import { FabricRollCard, getFabricLabel, type FabricGarmentGroup } from "./FabricRollCard";

/** Which line the product picker is choosing for (`lineId` null = a new line), and where focus goes back after. */
type PickerTarget = { fabricId: string; lineId: string | null; trigger: HTMLElement | null };

type FabricPlanEditorProps = {
  plan: FabricPlan;
  garments: FabricGarment[];
  garmentGroups: FabricGarmentGroup[];
  hiddenProductIds: Set<string>;
  settings: FabricSettings;
  onChangePlan: (recipe: (plan: FabricPlan) => FabricPlan, undoMessage?: string) => void;
  onSetTypeMeters: (typeId: string, meters: number) => void;
  onDelete: () => void;
};


// "S1/S2" column: size 1 sets for every size 2 set, one decimal (97 and 57 → 1.7). No size 2 → "–".
const getSizeRatio = (quantities: Record<string, number>) =>
  (quantities["2"] || 0) > 0 ? (quantities["1"] || 0) / quantities["2"] : (quantities["1"] || 0) > 0 ? Infinity : 0;
const formatSizeRatio = (quantities: Record<string, number>) => {
  const ratio = getSizeRatio(quantities);
  return Number.isFinite(ratio) && ratio > 0 ? (Math.round(ratio * 10) / 10).toFixed(1) : "–";
};

/** Column the "Tổng theo sản phẩm" table is sorted by; null keeps catalog order. */
type TotalsSortKey = "name" | "1" | "2" | "sets" | "ratio";
type TotalsSort = { key: TotalsSortKey; direction: "asc" | "desc" } | null;

// Each click on a header: name A→Z (numbers biggest first), then the other way, then back to catalog order.
function nextTotalsSort(current: TotalsSort, key: TotalsSortKey): TotalsSort {
  const first = key === "name" ? "asc" : "desc";
  if (current?.key !== key) return { key, direction: first };
  return current.direction === first ? { key, direction: first === "asc" ? "desc" : "asc" } : null;
}

function selectText(element: HTMLElement | null) {
  if (!element) return;
  const range = document.createRange();
  range.selectNodeContents(element);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

/** One batch, opened as a detail page: only its fabrics on the left and the message preview on the right. */
export function FabricPlanEditor({
  plan,
  garments,
  garmentGroups,
  hiddenProductIds,
  settings,
  onChangePlan,
  onSetTypeMeters,
  onDelete,
}: FabricPlanEditorProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [focusId, setFocusId] = useState<string | null>(null);
  // Types asked for metres stay listed until closed, so the field does not vanish after the first digit.
  const [askedTypeIds, setAskedTypeIds] = useState<string[]>([]);
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [totalsSort, setTotalsSort] = useState<TotalsSort>(null);
  // Fabrics move within the batch ("fabrics"), product lines within their fabric ("lines:<fabricId>").
  const reorder = useDragReorder((group, from, to) =>
    onChangePlan((current) =>
      group === "fabrics"
        ? { ...current, fabrics: moveItem(current.fabrics, from, to) }
        : {
            ...current,
            fabrics: current.fabrics.map((fabric) =>
              group === `lines:${fabric.id}` ? { ...fabric, lines: moveItem(fabric.lines, from, to) } : fabric,
            ),
          },
    ),
  );
  const messageRef = useRef<HTMLPreElement>(null);

  const message = useMemo(() => createFabricPlanMessage(plan, garments), [plan, garments]);
  const numbers = useMemo(() => getFabricNumbers(plan, garments), [plan, garments]);
  useEffect(() => setCopyState("idle"), [message]);

  const missingTypes = getTypesMissingMeters(plan, garments);
  const missingKey = missingTypes.map((type) => type.id).join("|");
  useEffect(() => {
    if (!missingKey) return;
    setAskedTypeIds((current) => [...new Set([...current, ...missingKey.split("|")])]);
  }, [missingKey]);
  const askedTypes = askedTypeIds
    .map((typeId) => garments.find((garment) => garment.typeId === typeId))
    .filter((garment): garment is FabricGarment => !!garment)
    .map((garment) => ({ id: garment.typeId, name: garment.typeName }));

  useEffect(() => {
    if (!focusId) return;
    const element = document.getElementById(focusId);
    element?.scrollIntoView({ block: "center", behavior: "smooth" });
    element?.focus({ preventScroll: true });
    setFocusId(null);
  }, [focusId]);

  const summaries = plan.fabrics.map((fabric) => getFabricSummary(fabric, garments));
  const totalMeters = plan.fabrics.reduce((sum, fabric) => sum + fabric.meters, 0);
  const totalUsed = summaries.reduce((sum, summary) => sum + summary.used, 0);
  const totalSets = summaries.reduce((sum, summary) => sum + summary.sets, 0);
  // Spare metres across fabrics; a fabric that runs short is called out in the warning, not netted off here.
  const totalLeftover = summaries.reduce((sum, summary) => sum + Math.max(0, summary.leftover), 0);
  // Only a shortage over 2m is a warning; smaller gaps show in grey on the fabric's own card.
  const gapWarnings = plan.fabrics.flatMap((fabric, index) => {
    const gap = getFabricGap(summaries[index]);
    return gap?.isWarning ? [`${numbers.get(fabric.id) ?? ""}. ${getFabricLabel(fabric)} (${formatFabricGap(gap)})`.replace(/^\. /, "")] : [];
  });
  const batchTotals = getBatchTotals(plan, garments);
  const productBreakdown = getBatchProductBreakdown(plan, garments);
  const sortedTotals = totalsSort
    ? [...batchTotals].sort((a, b) => {
        const order =
          totalsSort.key === "name"
            ? a.garment.name.localeCompare(b.garment.name, "vi")
            : totalsSort.key === "sets"
              ? a.sets - b.sets
              : totalsSort.key === "ratio"
                ? getSizeRatio(a.quantities) - getSizeRatio(b.quantities) || 0
              : a.quantities[totalsSort.key] - b.quantities[totalsSort.key];
        return totalsSort.direction === "asc" ? order : -order;
      })
    : batchTotals;
  const renderTotalsHeader = (key: TotalsSortKey, label: string) => {
    const active = totalsSort?.key === key ? totalsSort.direction : null;
    return (
      <th aria-sort={active === "asc" ? "ascending" : active === "desc" ? "descending" : "none"}>
        <button type="button" className="fabric-sort" onClick={() => setTotalsSort((current) => nextTotalsSort(current, key))}>
          {label}
          {active === "asc" ? <ArrowUp size={11} aria-hidden /> : active === "desc" ? <ArrowDown size={11} aria-hidden /> : null}
        </button>
      </th>
    );
  };

  const updateFabric = (fabricId: string, recipe: (fabric: FabricRoll) => FabricRoll, undoMessage?: string) =>
    onChangePlan((current) => ({ ...current, fabrics: current.fabrics.map((fabric) => (fabric.id === fabricId ? recipe(fabric) : fabric)) }), undoMessage);

  const addFabric = () => {
    const fabric = createFabricRoll();
    onChangePlan((current) => ({ ...current, fabrics: [...current.fabrics, fabric] }));
    setFocusId(`fabric-name-${fabric.id}`);
  };

  const closePicker = () => {
    const trigger = picker?.trigger;
    setPicker(null);
    // Back to the button that opened it, if it is still on the page.
    window.setTimeout(() => {
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    }, 0);
  };

  const chooseProduct = (productId: string) => {
    if (!picker) return;
    const { fabricId, lineId } = picker;
    updateFabric(fabricId, (fabric) => ({
      ...fabric,
      lines:
        lineId === null
          ? [...fabric.lines, createFabricLine(productId)]
          : fabric.lines.map((line) => (line.id === lineId ? { ...line, productId } : line)),
    }));
    closePicker();
  };

  const pickerFabric = picker ? plan.fabrics.find((fabric) => fabric.id === picker.fabricId) : undefined;
  const pickerLine = picker?.lineId ? pickerFabric?.lines.find((line) => line.id === picker.lineId) : undefined;

  const copyMessage = async () => {
    const copied = await copyTextToClipboard(message);
    setCopyState(copied ? "copied" : "failed");
    if (!copied) selectText(messageRef.current);
  };

  return (
    <div className="fabric-editor">
      <div className="fabric-editor-head">
        <input
          id="fabric-plan-title"
          className="fabric-editor-title"
          aria-label="Tiêu đề đợt may"
          placeholder="Tiêu đề, vd. Chi tiết may đợt 15/10"
          value={plan.title}
          onChange={(event) => onChangePlan((current) => ({ ...current, title: event.target.value }))}
        />
        <button className="icon-button danger" type="button" aria-label="Xoá đợt này" title="Xoá đợt này" onClick={onDelete}>
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>

      <div className="fabric-editor-body">
        <div className="fabric-editor-main">
          <div className="fabric-main-bar">
            <h3>Vải trong đợt · {plan.fabrics.length}</h3>
            <button
              className="admin-button small ghost"
              type="button"
              disabled={plan.fabrics.length === 0}
              onClick={() =>
                onChangePlan(
                  (current) => ({ ...current, fabrics: current.fabrics.map((fabric) => ({ ...fabric, lines: fitFabricLines(fabric, garments) })) }),
                  "Đã chia vừa khít tất cả vải",
                )
              }
            >
              <Sparkles size={15} aria-hidden="true" />
              Vừa khít tất cả
            </button>
          </div>

          {askedTypes.length > 0 ? (
            <div className={missingTypes.length > 0 ? "fabric-warning fabric-missing" : "fabric-missing is-done"} role="status">
              <span>{missingTypes.length > 0 ? "Chưa có số mét/bộ, nhập luôn ở đây:" : "Đã có đủ số mét/bộ."}</span>
              {askedTypes.map((type) => (
                <label key={type.id}>
                  <span>{type.name}</span>
                  <span className="fabric-unit">
                    <NumberInput value={settings.typeMeters[type.id] ?? 0} label={`Số mét 1 bộ ${type.name}`} onCommit={(meters) => onSetTypeMeters(type.id, meters)} />
                    <span>m</span>
                  </span>
                </label>
              ))}
              <button className="icon-button" type="button" aria-label="Đóng" title="Đóng" onClick={() => setAskedTypeIds([])}>
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <div className="fabric-rolls">
            {plan.fabrics.length === 0 ? <p className="admin-card fabric-muted">Chưa có vải nào trong đợt này.</p> : null}
            {plan.fabrics.map((fabric, fabricIndex) => (
              <FabricRollCard
                key={fabric.id}
                fabric={fabric}
                numbers={numbers}
                garments={garments}
                hiddenProductIds={hiddenProductIds}
                onChange={(recipe) => updateFabric(fabric.id, recipe)}
                onPickProduct={(lineId, trigger) => setPicker({ fabricId: fabric.id, lineId, trigger })}
                onRemove={() =>
                  onChangePlan((current) => ({ ...current, fabrics: current.fabrics.filter((item) => item.id !== fabric.id) }), `Đã xoá ${getFabricLabel(fabric)}`)
                }
                reorder={reorder}
                fabricIndex={fabricIndex}
                fabricCount={plan.fabrics.length}
                onFit={() => updateFabric(fabric.id, (item) => ({ ...item, lines: fitFabricLines(item, garments) }), `Đã chia vừa khít ${getFabricLabel(fabric)}`)}
                onRemoveLine={(lineId) =>
                  updateFabric(fabric.id, (item) => ({ ...item, lines: item.lines.filter((line) => line.id !== lineId) }), `Đã xoá 1 dòng của ${getFabricLabel(fabric)}`)
                }
                onEditTypeMeters={(typeId) => {
                  setAskedTypeIds((current) => [...new Set([...current, typeId])]);
                }}
              />
            ))}
            <button className="admin-button small fabric-add" type="button" onClick={addFabric}>
              <Plus size={15} aria-hidden="true" />
              Thêm vải
            </button>
            <p className="fabric-muted">
              "Vừa khít" giữ tỉ lệ sản phẩm và size đang nhập rồi tăng/giảm cho dùng hết vải nhiều nhất; dòng chưa nhập số chia 3 size 1 : 2 size 2.
            </p>
          </div>
        </div>

        <aside className="admin-card fabric-preview" aria-label="Xem trước tin nhắn">
          <div className="fabric-card-header">
            <h3>Xem trước tin nhắn</h3>
            <button className="admin-button small primary" type="button" disabled={!message} onClick={copyMessage}>
              {copyState === "copied" ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              {copyState === "copied" ? "Đã copy" : "Copy"}
            </button>
          </div>
          <dl className="fabric-figures">
            <div>
              <dt>Vải</dt>
              <dd>{formatMeters(roundTo(totalMeters, 0.1))}m</dd>
            </div>
            <div>
              <dt>Dùng</dt>
              <dd>{formatMeters(roundTo(totalUsed, 0.1))}m</dd>
            </div>
            <div>
              <dt>Dư</dt>
              <dd>{formatMeters(roundTo(totalLeftover, 0.1))}m</dd>
            </div>
            <div>
              <dt>Bộ</dt>
              <dd>{totalSets}</dd>
            </div>
          </dl>
          {gapWarnings.length > 0 ? (
            <p className="fabric-warning" role="status">
              Thiếu hơn {FABRIC_GAP_LIMIT}m: {gapWarnings.join(", ")}. Sửa số bộ hoặc bấm "Vừa khít".
            </p>
          ) : null}
          <pre ref={messageRef} className="fabric-preview-message">
            {message || "Tin nhắn hiện ở đây khi có vải và số bộ."}
          </pre>
          {copyState === "failed" ? (
            <p className="fabric-muted" role="status">
              Không copy tự động được, tin nhắn đã được bôi đen, hãy copy thủ công.
            </p>
          ) : null}
          <label className="fabric-check" title="Số mét trong ngoặc cộng lại bằng cả cây vải khi chỉ dư tới 2m; tắt để in đúng số cần. Dư hoặc thiếu trên 2m không chia, ghi cạnh tên vải.">
            <input
              type="checkbox"
              checked={plan.spreadLeftover}
              onChange={(event) => onChangePlan((current) => ({ ...current, spreadLeftover: event.target.checked }))}
            />
            <span>Chia hết vải vào từng dòng</span>
          </label>
          <AutoGrowTextarea
            id="fabric-plan-note"
            aria-label="Ghi chú cuối tin nhắn"
            placeholder="Ghi chú cuối, vd. thứ tự may"
            value={plan.note}
            onChange={(event) => onChangePlan((current) => ({ ...current, note: event.target.value }))}
          />
          {productBreakdown.length > 0 ? (
            <details className="fabric-batch-totals" open>
              <summary>
                <h3>Chi tiết theo sản phẩm</h3>
                <span className="fabric-muted">{productBreakdown.length} mẫu</span>
              </summary>
              <div className="fabric-table-wrap">
                <table className="fabric-totals fabric-type-totals">
                  <thead>
                    <tr>
                      <th>Sản phẩm · vải</th>
                      {sizeOptions.map((size) => (
                        <th key={size.id}>S{size.id}</th>
                      ))}
                      <th>Bộ</th>
                      <th>S1/S2</th>
                    </tr>
                  </thead>
                  {productBreakdown.map((group) => (
                    <tbody key={group.garment.id}>
                      <tr className="fabric-type-row">
                        <td>
                          {group.garment.name}
                          <span className="fabric-muted"> · {group.rows.length} vải</span>
                        </td>
                        {sizeOptions.map((size) => (
                          <td key={size.id}>{group.quantities[size.id]}</td>
                        ))}
                        <td>{group.sets}</td>
                        <td>{formatSizeRatio(group.quantities)}</td>
                      </tr>
                      {group.rows.map((row) => (
                        <tr key={row.fabricName} className="fabric-type-detail">
                          <td>{row.fabricName}</td>
                          {sizeOptions.map((size) => (
                            <td key={size.id}>{row.quantities[size.id] || "–"}</td>
                          ))}
                          <td>{row.sets}</td>
                          <td className="fabric-muted">{formatSizeRatio(row.quantities)}</td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                </table>
              </div>
            </details>
          ) : null}
          {batchTotals.length > 0 ? (
            <details className="fabric-batch-totals" open>
              <summary>
                <h3>Tổng theo sản phẩm</h3>
                <span className="fabric-muted">{batchTotals.length} mẫu</span>
              </summary>
              <div className="fabric-table-wrap">
                <table className="fabric-totals">
                  <thead>
                    <tr>
                      {renderTotalsHeader("name", "Sản phẩm")}
                      {sizeOptions.map((size) => (
                        <Fragment key={size.id}>{renderTotalsHeader(size.id as TotalsSortKey, `S${size.id}`)}</Fragment>
                      ))}
                      {renderTotalsHeader("sets", "Bộ")}
                      {renderTotalsHeader("ratio", "S1/S2")}
                    </tr>
                  </thead>
                  <tbody>
                    {sortedTotals.map((row) => (
                      <tr key={row.garment.id}>
                        <td>{row.garment.name}</td>
                        {sizeOptions.map((size) => (
                          <td key={size.id}>{row.quantities[size.id]}</td>
                        ))}
                        <td>{row.sets}</td>
                        <td className="fabric-muted">{formatSizeRatio(row.quantities)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>Cả đợt</td>
                      {sizeOptions.map((size) => (
                        <td key={size.id}>{batchTotals.reduce((sum, row) => sum + row.quantities[size.id], 0)}</td>
                      ))}
                      <td>{batchTotals.reduce((sum, row) => sum + row.sets, 0)}</td>
                      <td>
                        {formatSizeRatio({
                          "1": batchTotals.reduce((sum, row) => sum + row.quantities["1"], 0),
                          "2": batchTotals.reduce((sum, row) => sum + row.quantities["2"], 0),
                        })}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </details>
          ) : null}
        </aside>
      </div>

      {picker && pickerFabric ? (
        <FabricProductPicker
          garmentGroups={garmentGroups}
          hiddenProductIds={hiddenProductIds}
          selectedId={pickerLine?.productId ?? ""}
          usedIds={new Set(pickerFabric.lines.filter((line) => line.id !== picker.lineId).map((line) => line.productId))}
          onChoose={chooseProduct}
          onClose={closePicker}
        />
      ) : null}
    </div>
  );
}
