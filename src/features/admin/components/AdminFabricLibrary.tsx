import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { Fabric, Product, ProductType } from "../../../types/catalog";
import { saveFabricLibrary } from "../../catalog/catalogApi";
import { slugify } from "../../catalog/catalogUtils";

type AdminFabricLibraryProps = {
  fabrics: Fabric[];
  productTypes: ProductType[];
  products: Product[];
  /** Reloads the catalog after a save, so product titles pick up renamed fabrics. */
  onSaved: () => Promise<unknown>;
  onDirtyChange: (isDirty: boolean) => void;
};

const NEW_ID_PREFIX = "new-fabric-";
const MIGRATION_FILE = "supabase/migrations/202612100001_product_fabrics.sql";

/**
 * The shop's fabrics, declared once: the name ends product titles, the intro and qualities become the
 * storefront's "Vải … là gì?" section. Product types tick these and set a price for each.
 * Edits stay a draft until "Lưu", like the product pages.
 */
export function AdminFabricLibrary({ fabrics, productTypes, products, onSaved, onDirtyChange }: AdminFabricLibraryProps) {
  const [draft, setDraft] = useState<Fabric[]>(fabrics);
  const [baseline, setBaseline] = useState<Fabric[]>(fabrics);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");

  const isDirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  // How many types and products use each fabric: a fabric in use can't be deleted.
  const usage = useMemo(() => {
    const counts = new Map<string, { types: number; products: number }>();
    draft.forEach((fabric) =>
      counts.set(fabric.id, {
        types: productTypes.filter((type) => type.fabrics.some((entry) => entry.id === fabric.id)).length,
        products: products.filter((product) => product.fabricId === fabric.id).length,
      }),
    );
    return counts;
  }, [draft, productTypes, products]);

  const updateFabric = (fabricId: string, patch: Partial<Fabric>) =>
    setDraft((current) => current.map((fabric) => (fabric.id === fabricId ? { ...fabric, ...patch } : fabric)));

  const moveFabric = (index: number, offset: number) =>
    setDraft((current) => {
      const next = [...current];
      const [fabric] = next.splice(index, 1);
      next.splice(index + offset, 0, fabric);
      return next;
    });

  const addFabric = () =>
    setDraft((current) => [...current, { id: `${NEW_ID_PREFIX}${Date.now().toString(36)}`, name: "", intro: "", items: [] }]);

  const save = async () => {
    const unnamed = draft.find((fabric) => !fabric.name.trim());
    if (unnamed) {
      setMessage("Chất vải nào cũng cần có tên.");
      return;
    }
    // A new fabric gets an id from its name ("Vải xô linen" → "vai-xo-linen"), kept when renamed later.
    const takenIds = new Set(draft.filter((fabric) => !fabric.id.startsWith(NEW_ID_PREFIX)).map((fabric) => fabric.id));
    const toSave = draft.map((fabric) => {
      if (!fabric.id.startsWith(NEW_ID_PREFIX)) return fabric;
      const base = slugify(fabric.name);
      let id = base;
      for (let suffix = 2; takenIds.has(id); suffix += 1) id = `${base}-${suffix}`;
      takenIds.add(id);
      return { ...fabric, id };
    });

    setIsSaving(true);
    setMessage("Đang lưu...");
    try {
      await saveFabricLibrary(toSave, baseline);
      const cleaned = toSave.map((fabric) => ({
        ...fabric,
        name: fabric.name.trim(),
        intro: fabric.intro.trim(),
        items: fabric.items.map((item) => item.trim()).filter(Boolean),
      }));
      setDraft(cleaned);
      setBaseline(cleaned);
      await onSaved();
      setMessage("Đã lưu chất vải.");
    } catch (error) {
      const text = (error as { message?: string } | null)?.message ?? "";
      setMessage(
        /fabrics/.test(text) && /(does not exist|schema cache|not find)/i.test(text)
          ? `Chưa có bảng chất vải: chạy migration ${MIGRATION_FILE} trên Supabase rồi lưu lại.`
          : text || "Không lưu được chất vải.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <section className="admin-panel-heading flat">
        <h2>Chất vải ({draft.length})</h2>
        <button className="admin-button primary" type="button" disabled={!isDirty || isSaving} onClick={save}>
          Lưu
        </button>
      </section>
      {message ? (
        <p className="admin-fabric-message" role="status">
          {message}
        </p>
      ) : null}

      <div className="admin-fabric-list">
        {draft.map((fabric, index) => {
          const used = usage.get(fabric.id) ?? { types: 0, products: 0 };
          const isUsed = used.types > 0;
          return (
            <section className="admin-card admin-fabric-card" key={fabric.id} aria-label={fabric.name || "Chất vải mới"}>
              <div className="admin-fabric-card-head">
                <span>
                  <strong>{fabric.name.trim() || "Chất vải mới"}</strong>
                  <small>
                    {isUsed ? `Dùng ở ${used.types} loại · ${used.products} sản phẩm` : "Chưa loại nào dùng"}
                  </small>
                </span>
                <span className="admin-fabric-card-actions">
                  <button className="icon-button" type="button" disabled={index === 0} aria-label={`Đưa ${fabric.name || "chất vải"} lên`} onClick={() => moveFabric(index, -1)}>
                    <ArrowUp size={15} aria-hidden="true" />
                  </button>
                  <button
                    className="icon-button"
                    type="button"
                    disabled={index === draft.length - 1}
                    aria-label={`Đưa ${fabric.name || "chất vải"} xuống`}
                    onClick={() => moveFabric(index, 1)}
                  >
                    <ArrowDown size={15} aria-hidden="true" />
                  </button>
                  <button
                    className="icon-button"
                    type="button"
                    disabled={isUsed}
                    title={isUsed ? "Bỏ chất vải này khỏi các loại đang dùng trước khi xóa" : "Xóa chất vải"}
                    aria-label={`Xóa ${fabric.name || "chất vải"}`}
                    onClick={() => setDraft((current) => current.filter((candidate) => candidate.id !== fabric.id))}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </span>
              </div>
              <div className="admin-form-grid">
                <label className="full-row">
                  <span>Tên (cuối tên sản phẩm)</span>
                  <input value={fabric.name} placeholder="Ví dụ: Vải xô cotton" onChange={(event) => updateFabric(fabric.id, { name: event.target.value })} />
                </label>
                <label className="full-row">
                  <span>Giới thiệu</span>
                  <input
                    value={fabric.intro}
                    placeholder="Ví dụ: Đây là vải 100% cotton, dệt 2 lớp, với các đặc điểm:"
                    onChange={(event) => updateFabric(fabric.id, { intro: event.target.value })}
                  />
                </label>
                <label className="full-row">
                  <span>Đặc tính (mỗi dòng một ý)</span>
                  <textarea
                    rows={Math.max(3, fabric.items.length + 1)}
                    value={fabric.items.join("\n")}
                    placeholder={"Thoáng mát: ...\nMềm mại: ..."}
                    onChange={(event) => updateFabric(fabric.id, { items: event.target.value.split("\n") })}
                  />
                </label>
              </div>
              <small className="admin-fabric-hint">
                Ngoài web hiện mục “{fabric.name.trim() || "Tên chất vải"} là gì?”
                {fabric.intro.trim() || fabric.items.some((item) => item.trim()) ? "" : " (đang trống nên chưa hiện)"}
              </small>
            </section>
          );
        })}
      </div>

      <button className="admin-button primary full-width" type="button" onClick={addFabric}>
        <Plus size={16} aria-hidden="true" />
        Thêm chất vải
      </button>
    </>
  );
}
