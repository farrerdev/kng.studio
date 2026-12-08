import { Copy, FileDown, FilePlus, Trash2 } from "lucide-react";
import { FABRIC_GAP_LIMIT, formatMeters, getFabricGap, getFabricSummary, roundTo, type FabricGarment, type FabricPlan } from "./fabricPlan";

type FabricPlansListProps = {
  plans: FabricPlan[];
  garments: FabricGarment[];
  onOpen: (planId: string) => void;
  onCreate: () => void;
  onDuplicate: (plan: FabricPlan) => void;
  onExport: (plan: FabricPlan) => void;
  onDelete: (plan: FabricPlan) => void;
};

export const formatPlanDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
};

/** Every sewing batch, newest first, with its fabrics and totals at a glance. */
export function FabricPlansList({ plans, garments, onOpen, onCreate, onDuplicate, onExport, onDelete }: FabricPlansListProps) {
  return (
    <div className="fabric-plans">
      <div className="fabric-section-head">
        <div>
          <h3>Đợt may</h3>
          <p className="fabric-muted">
            {plans.length > 0 ? `${plans.length} đợt, mới nhất trước.` : "Chưa có đợt may nào. Tạo đợt mới để nhập vải và chia số bộ."}
          </p>
        </div>
        <button className="admin-button primary" type="button" onClick={onCreate}>
          <FilePlus size={16} aria-hidden="true" />
          Tạo đợt mới
        </button>
      </div>

      {plans.length > 0 ? (
        <ul className="fabric-plan-list">
          {plans.map((plan) => {
            const summaries = plan.fabrics.map((fabric) => getFabricSummary(fabric, garments));
            const totalMeters = plan.fabrics.reduce((sum, fabric) => sum + fabric.meters, 0);
            const used = summaries.reduce((sum, summary) => sum + summary.used, 0);
            const sets = summaries.reduce((sum, summary) => sum + summary.sets, 0);
            const shortCount = summaries.filter((summary) => getFabricGap(summary)?.isWarning).length;
            const fabricNames = plan.fabrics.map((fabric) => fabric.name.trim()).filter(Boolean);
            const title = plan.title.trim() || "Chưa đặt tên";
            return (
              <li key={plan.id}>
                <button className="fabric-plan-open" type="button" onClick={() => onOpen(plan.id)}>
                  <strong>{title}</strong>
                  <span className="fabric-muted">
                    Tạo {formatPlanDate(plan.createdAt)} · {plan.fabrics.length} loại vải
                    {fabricNames.length > 0 ? `: ${fabricNames.join(", ")}` : ""}
                  </span>
                </button>
                <dl className="fabric-plan-stats">
                  <div>
                    <dt>Vải</dt>
                    <dd>{formatMeters(roundTo(totalMeters, 0.1))}m</dd>
                  </div>
                  <div>
                    <dt>Dùng</dt>
                    <dd>{formatMeters(roundTo(used, 0.1))}m</dd>
                  </div>
                  <div>
                    <dt>Bộ</dt>
                    <dd>{sets}</dd>
                  </div>
                </dl>
                {shortCount > 0 ? (
                  <span className="fabric-plan-flag" title={`Số vải thiếu hơn ${FABRIC_GAP_LIMIT}m`}>
                    Thiếu vải {shortCount}
                  </span>
                ) : (
                  <span />
                )}
                <div className="fabric-plan-actions">
                  <button className="icon-button" type="button" aria-label={`Tải file Word ${title}`} title="Tải file Word" onClick={() => onExport(plan)}>
                    <FileDown size={15} aria-hidden="true" />
                  </button>
                  <button className="icon-button" type="button" aria-label={`Nhân bản ${title}`} title="Nhân bản" onClick={() => onDuplicate(plan)}>
                    <Copy size={15} aria-hidden="true" />
                  </button>
                  <button className="icon-button danger" type="button" aria-label={`Xoá ${title}`} title="Xoá đợt" onClick={() => onDelete(plan)}>
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
