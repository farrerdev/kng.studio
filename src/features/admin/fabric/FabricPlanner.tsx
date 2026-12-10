import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, ChevronLeft, FileDown, Loader2, Undo2, X } from "lucide-react";
import { getFabricPath, getFabricRouteFromPath, type FabricRoute } from "../../../app/routes";
import { LoadingPanel } from "../../../shared/components/LoadingPanel";
import type { Product, ProductType } from "../../../types/catalog";
import { getProductTitle, getProductTypeName } from "../../catalog/catalogUtils";
import {
  deleteFabricPlanFromDb,
  FABRIC_MIGRATION_FILE,
  loadFabricData,
  saveFabricPlanToDb,
  saveFabricSettingsToDb,
  saveLocalFabricData,
  type FabricStorageMode,
} from "./fabricApi";
import { downloadFabricPlanDocx } from "./fabricDocx";
import { buildFabricGarments, createFabricId, createFabricPlan, emptyFabricSettings, type FabricGarment, type FabricPlan, type FabricSettings } from "./fabricPlan";
import { FabricPlanEditor } from "./FabricPlanEditor";
import { FabricPlansList } from "./FabricPlansList";
import { FabricRatesRow, FabricRatesView } from "./FabricRatesView";
import type { FabricGarmentGroup } from "./FabricRollCard";
import "../../../styles/admin-fabric.css";

type FabricPlannerProps = {
  products: Product[];
  productTypes: ProductType[];
};

type LoadState = { status: "loading" } | { status: "ready" } | { status: "error"; message: string };
type UndoState = { message: string; plan: FabricPlan };

/**
 * What an open detail page is editing. Nothing is written until "Lưu"; Back throws the draft away.
 * A batch page carries the settings too, because metres per set can be filled in from inside a batch.
 */
type FabricDraft =
  | { kind: "plan"; plan: FabricPlan; settings: FabricSettings; isNew: boolean; basePlanJson: string; baseSettings: FabricSettings }
  | { kind: "rates"; settings: FabricSettings; baseSettings: FabricSettings };

// Same timing as the product detail page closing.
const DETAIL_CLOSE_MS = 190;
const SAVED_FEEDBACK_MS = 1600;
const DEFAULT_NOTE = "Thứ tự may: tay dài quần dài -> tay ngắn quần dài -> tay ngắn quần đùi nha mẹ";
const LEAVE_CONFIRM = "Bạn có thay đổi chưa lưu. Bấm OK để bỏ thay đổi và quay lại.";
const LEAVE_NEW_CONFIRM = "Bỏ tạo mới? Dữ liệu vừa nhập sẽ không được lưu.";

const errorMessage = (error: unknown) => (error as { message?: string } | null)?.message || "Lỗi không rõ.";

const uniqueNames = (names: string[]) => {
  const seen = new Set<string>();
  return names.filter((name) => {
    const key = name.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** Same rates and names, ignoring key order and a 0 rate vs no rate. */
function isSameSettings(a: FabricSettings, b: FabricSettings) {
  const typeIds = new Set([...Object.keys(a.typeMeters), ...Object.keys(b.typeMeters)]);
  for (const typeId of typeIds) if ((a.typeMeters[typeId] ?? 0) !== (b.typeMeters[typeId] ?? 0)) return false;
  const productIds = new Set([...Object.keys(a.productNames), ...Object.keys(b.productNames)]);
  for (const productId of productIds) if ((a.productNames[productId] ?? "").trim() !== (b.productNames[productId] ?? "").trim()) return false;
  return true;
}

function groupGarments(garments: FabricGarment[], productTypes: ProductType[]): FabricGarmentGroup[] {
  return productTypes
    .map((productType) => ({
      typeId: productType.id,
      typeName: getProductTypeName(productType),
      garments: garments.filter((garment) => garment.typeId === productType.id),
    }))
    .filter((group) => group.garments.length > 0);
}

/**
 * "Tính vải" page: the rates row and the list of sewing batches. A batch, and the rates, open over it as a
 * full-screen detail page like a product does, each on its own URL, and keep their changes only on "Lưu".
 */
export function FabricPlanner({ products, productTypes }: FabricPlannerProps) {
  const [loadState, setLoadState] = useState<LoadState>({ status: "loading" });
  const [mode, setMode] = useState<FabricStorageMode>("db");
  // What is saved (DB, or this browser until the tables exist).
  const [settings, setSettings] = useState<FabricSettings>(emptyFabricSettings);
  const [plans, setPlans] = useState<FabricPlan[]>([]);
  const [route, setRoute] = useState<FabricRoute>(getFabricRouteFromPath);
  const [draft, setDraft] = useState<FabricDraft | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoState | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoadState({ status: "loading" });
    loadFabricData()
      .then((data) => {
        setMode(data.mode);
        setSettings(data.settings);
        setPlans(data.plans);
        setLoadState({ status: "ready" });
      })
      .catch((error: unknown) => setLoadState({ status: "error", message: errorMessage(error) }));
  }, []);

  useEffect(load, [load]);

  // A name that is just the web title is not stored, so it keeps following the web when the product is renamed.
  const normalizeSettings = (value: FabricSettings): FabricSettings => {
    const productNames: Record<string, string> = {};
    Object.entries(value.productNames).forEach(([productId, name]) => {
      const trimmed = name.trim();
      const product = products.find((item) => item.id === productId);
      if (trimmed && (!product || trimmed !== getProductTitle(product, productTypes))) productNames[productId] = trimmed;
    });
    return { typeMeters: { ...value.typeMeters }, productNames };
  };

  const draftSettings = draft ? normalizeSettings(draft.settings) : settings;
  const isSettingsDirty = draft ? !isSameSettings(draftSettings, draft.baseSettings) : false;
  const isDirty = !draft ? false : draft.kind === "plan" ? JSON.stringify(draft.plan) !== draft.basePlanJson || isSettingsDirty : isSettingsDirty;
  const isNewPlan = draft?.kind === "plan" && draft.isNew;
  const canSave = !!draft && !isSaving && (isDirty || isNewPlan);

  const needsLeaveConfirmRef = useRef(false);
  needsLeaveConfirmRef.current = isDirty || isSaving;
  const currentPathRef = useRef(getFabricPath(route));
  currentPathRef.current = getFabricPath(route);

  // Closing or reloading the browser tab with changes not saved yet: ask first.
  useEffect(() => {
    if (!isDirty && !isSaving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, isSaving]);

  // Back/forward and the side menu move between the list and a detail page through the URL.
  // Leaving a detail page with changes not saved asks first, as its Back button does.
  useEffect(() => {
    const sync = () => {
      if (needsLeaveConfirmRef.current && !window.confirm(LEAVE_CONFIRM)) {
        window.history.pushState(window.history.state, "", currentPathRef.current);
        return;
      }
      setRoute(getFabricRouteFromPath());
      setIsClosing(false);
      setUndo(null);
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  // A page reached by URL (link, reload, back/forward) starts its draft from what is saved.
  // Runs only when the page changes or the data first arrives; a save updates the draft itself.
  useEffect(() => {
    if (loadState.status !== "ready") return;
    if (route.view === "plans") {
      setDraft(null);
      return;
    }
    if (route.view === "rates") {
      setDraft((current) => (current?.kind === "rates" ? current : { kind: "rates", settings, baseSettings: settings }));
      return;
    }
    setDraft((current) => {
      if (current?.kind === "plan" && current.plan.id === route.planId) return current;
      const saved = plans.find((item) => item.id === route.planId);
      return saved ? { kind: "plan", plan: saved, settings, isNew: false, basePlanJson: JSON.stringify(saved), baseSettings: settings } : null;
    });
  }, [route, loadState.status]);

  const isDetailOpen = route.view !== "plans";
  // The list stays put under a detail page, like it does under a product.
  useEffect(() => {
    if (!isDetailOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isDetailOpen]);

  useEffect(() => {
    setSaveError(null);
    setJustSaved(false);
  }, [route]);
  useEffect(() => {
    if (isDirty) setJustSaved(false);
  }, [isDirty]);
  useEffect(() => {
    if (!justSaved) return;
    const timer = window.setTimeout(() => setJustSaved(false), SAVED_FEEDBACK_MS);
    return () => window.clearTimeout(timer);
  }, [justSaved]);

  useEffect(() => {
    if (!focusId) return;
    const element = document.getElementById(focusId);
    element?.scrollIntoView({ block: "center", behavior: "smooth" });
    element?.focus({ preventScroll: true });
    setFocusId(null);
  }, [focusId]);

  const go = (next: FabricRoute, replace = false) => {
    const path = getFabricPath(next);
    // A detail opened from the list remembers it, so Back can step back in history instead of stacking entries.
    const state = next.view !== "plans" && route.view === "plans" ? { fabricFromList: true } : null;
    if (window.location.pathname !== path) window.history[replace ? "replaceState" : "pushState"](state, "", path);
    setRoute(next);
    setUndo(null);
  };

  const closeDetail = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => {
      setDraft(null);
      if ((window.history.state as { fabricFromList?: boolean } | null)?.fabricFromList) {
        // Already confirmed (or nothing to lose): the history step must not ask again.
        needsLeaveConfirmRef.current = false;
        window.history.back();
      } else {
        go({ view: "plans" }, true);
        setIsClosing(false);
      }
    }, DETAIL_CLOSE_MS);
  };

  const backFromDetail = () => {
    if (isSaving) return;
    if (isDirty && !window.confirm(isNewPlan ? LEAVE_NEW_CONFIRM : LEAVE_CONFIRM)) return;
    closeDetail();
  };

  const saveDraft = async () => {
    if (!draft || !canSave) return;
    const nextSettings = normalizeSettings(draft.settings);
    const settingsChanged = !isSameSettings(nextSettings, settings);
    const planChanged = draft.kind === "plan" && (draft.isNew || JSON.stringify(draft.plan) !== draft.basePlanJson);
    const nextPlans =
      draft.kind !== "plan"
        ? plans
        : plans.some((item) => item.id === draft.plan.id)
          ? plans.map((item) => (item.id === draft.plan.id ? draft.plan : item))
          : [draft.plan, ...plans];
    setIsSaving(true);
    setSaveError(null);
    try {
      if (mode === "db") {
        if (draft.kind === "plan" && planChanged) await saveFabricPlanToDb(draft.plan);
        if (settingsChanged) await saveFabricSettingsToDb(nextSettings, settings);
      } else {
        saveLocalFabricData(nextSettings, nextPlans);
      }
      setPlans(nextPlans);
      setSettings(nextSettings);
      setDraft(
        draft.kind === "plan"
          ? { ...draft, settings: nextSettings, isNew: false, basePlanJson: JSON.stringify(draft.plan), baseSettings: nextSettings }
          : { ...draft, settings: nextSettings, baseSettings: nextSettings },
      );
      setJustSaved(true);
    } catch (error) {
      setSaveError(`Chưa lưu được: ${errorMessage(error)}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Saved figures for the list; the open page's own (maybe unsaved) rates and names for the detail.
  const garments = useMemo(() => buildFabricGarments(products, productTypes, settings), [products, productTypes, settings]);
  const garmentGroups = useMemo(() => groupGarments(garments, productTypes), [garments, productTypes]);
  const draftSettingsKey = JSON.stringify(draftSettings);
  const draftGarments = useMemo(
    () => buildFabricGarments(products, productTypes, draftSettings),
    // Keyed on the settings' content: the draft's settings object is rebuilt on every render.
    [products, productTypes, draftSettingsKey],
  );
  const draftGarmentGroups = useMemo(() => groupGarments(draftGarments, productTypes), [draftGarments, productTypes]);
  const hiddenProductIds = useMemo(() => new Set(products.filter((product) => product.active === false).map((product) => product.id)), [products]);
  const fabricNameOptions = useMemo(
    () =>
      uniqueNames([
        ...plans.flatMap((item) => item.fabrics.map((fabric) => fabric.name)),
        ...products.flatMap((product) => product.patterns.map((pattern) => pattern.name)),
      ]),
    [plans, products],
  );

  const updateDraftPlan = (recipe: (current: FabricPlan) => FabricPlan, undoMessage?: string) => {
    if (draft?.kind !== "plan") return;
    setUndo(undoMessage ? { message: undoMessage, plan: draft.plan } : null);
    setDraft((current) => (current?.kind === "plan" ? { ...current, plan: recipe(current.plan) } : current));
  };

  const updateDraftSettings = (recipe: (current: FabricSettings) => FabricSettings) =>
    setDraft((current) => (current ? { ...current, settings: recipe(current.settings) } : current));

  const openPlan = (plan: FabricPlan, isNew: boolean) => {
    setDraft({ kind: "plan", plan, settings, isNew, basePlanJson: JSON.stringify(plan), baseSettings: settings });
    go({ view: "plan", planId: plan.id });
  };

  const createPlan = () => {
    const next = createFabricPlan(plans[0]?.note ?? DEFAULT_NOTE);
    openPlan(next, true);
    setFocusId(`fabric-name-${next.fabrics[0].id}`);
  };

  // A copy opens as a new batch: it is only kept once saved.
  const duplicatePlan = (source: FabricPlan) => {
    const next = createFabricPlan(source.note);
    openPlan(
      {
        ...next,
        title: `${source.title.trim() || "Chưa đặt tên"} (bản sao)`,
        spreadLeftover: source.spreadLeftover,
        fabrics: source.fabrics.map((fabric) => ({
          ...fabric,
          id: createFabricId("fabric"),
          lines: fabric.lines.map((line) => ({ ...line, id: createFabricId("line"), quantities: { ...line.quantities } })),
        })),
      },
      true,
    );
    setFocusId("fabric-plan-title");
  };

  const deletePlan = async (target: FabricPlan) => {
    // A batch never saved has nothing to delete: it is just dropped, as Back does.
    if (!plans.some((item) => item.id === target.id)) {
      backFromDetail();
      return;
    }
    if (!window.confirm(`Xoá đợt "${target.title.trim() || "chưa đặt tên"}"? Không hoàn tác được.`)) return;
    const rest = plans.filter((item) => item.id !== target.id);
    try {
      if (mode === "db") await deleteFabricPlanFromDb(target.id);
      else saveLocalFabricData(settings, rest);
    } catch (error) {
      window.alert(`Chưa xoá được: ${errorMessage(error)}`);
      return;
    }
    setUndo(null);
    setPlans(rest);
    if (route.view === "plan" && route.planId === target.id) {
      needsLeaveConfirmRef.current = false;
      closeDetail();
    }
  };

  if (loadState.status === "loading") return <LoadingPanel variant="admin" />;

  if (loadState.status === "error") {
    return (
      <section className="fabric-page">
        <div className="admin-card fabric-state">
          <h3>Không tải được dữ liệu tính vải</h3>
          <p className="fabric-warning">{loadState.message}</p>
          <button className="admin-button primary" type="button" onClick={load}>
            Thử lại
          </button>
        </div>
      </section>
    );
  }

  const planDraft = route.view === "plan" && draft?.kind === "plan" && draft.plan.id === route.planId ? draft : null;
  const ratesDraft = route.view === "rates" && draft?.kind === "rates" ? draft : null;
  const showSaved = justSaved && !isDirty;

  return (
    <section className="fabric-page">
      <header className="fabric-page-head">
        <h2>Tính vải</h2>
      </header>

      {mode === "local" ? (
        <p className="fabric-warning fabric-notice">
          Chưa có bảng tính vải trong Supabase nên đang tạm lưu trên trình duyệt này. Chạy {FABRIC_MIGRATION_FILE} trong SQL editor của Supabase rồi tải lại trang
          để lưu lên DB.
        </p>
      ) : null}

      <FabricRatesRow garmentGroups={garmentGroups} settings={settings} href={getFabricPath({ view: "rates" })} onOpen={() => go({ view: "rates" })} />

      <FabricPlansList
        plans={plans}
        garments={garments}
        onOpen={(planId) => {
          const saved = plans.find((item) => item.id === planId);
          if (saved) openPlan(saved, false);
        }}
        onCreate={createPlan}
        onDuplicate={duplicatePlan}
        onExport={(target) => downloadFabricPlanDocx(target, garments)}
        onDelete={(target) => void deletePlan(target)}
      />

      {isDetailOpen ? (
        <div
          className={`admin-detail-overlay fabric-detail${isClosing ? " closing" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label={route.view === "rates" ? "Định mức vải" : planDraft ? planDraft.plan.title.trim() || "Đợt may" : "Đợt may"}
        >
          <div className="admin-detail-topbar">
            <button className="admin-button ghost" type="button" disabled={isSaving} onClick={backFromDetail}>
              <ChevronLeft size={17} aria-hidden="true" />
              Back
            </button>
            <div className="fabric-detail-actions">
              {planDraft ? (
                <button className="admin-button" type="button" onClick={() => downloadFabricPlanDocx(planDraft.plan, draftGarments)}>
                  <FileDown size={16} aria-hidden="true" />
                  File Word
                </button>
              ) : null}
              {planDraft || ratesDraft ? (
                <button className="admin-button primary" type="button" disabled={!canSave} onClick={() => void saveDraft()}>
                  {isSaving ? (
                    <Loader2 size={16} aria-hidden="true" className="fabric-spin" />
                  ) : showSaved ? (
                    <Check size={16} aria-hidden="true" />
                  ) : null}
                  {isSaving ? "Đang lưu…" : showSaved ? "Đã lưu" : "Lưu"}
                </button>
              ) : null}
            </div>
          </div>
          {saveError ? (
            <p className="fabric-save-error" role="alert">
              <AlertCircle size={15} aria-hidden="true" />
              {saveError}
            </p>
          ) : null}
          <div className="admin-detail-sheet">
            {ratesDraft ? (
              <FabricRatesView products={products} productTypes={productTypes} settings={ratesDraft.settings} onChange={updateDraftSettings} />
            ) : planDraft ? (
              <FabricPlanEditor
                key={planDraft.plan.id}
                plan={planDraft.plan}
                garments={draftGarments}
                garmentGroups={draftGarmentGroups}
                hiddenProductIds={hiddenProductIds}
                settings={planDraft.settings}
                onChangePlan={updateDraftPlan}
                onSetTypeMeters={(typeId, meters) =>
                  updateDraftSettings((current) => ({ ...current, typeMeters: { ...current.typeMeters, [typeId]: meters } }))
                }
                onDelete={() => void deletePlan(planDraft.plan)}
              />
            ) : isClosing || route.view === "rates" ? null : (
              <section className="admin-empty compact">
                <h2>Không tìm thấy đợt may này</h2>
                <p>Đợt có thể đã bị xoá, chưa được lưu, hoặc đường dẫn không đúng.</p>
                <button className="admin-button ghost" type="button" onClick={closeDetail}>
                  <ChevronLeft size={17} aria-hidden="true" />
                  Về danh sách đợt
                </button>
              </section>
            )}
          </div>
        </div>
      ) : null}

      <datalist id="fabric-name-options">
        {fabricNameOptions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {undo ? (
        <div className="fabric-undo" role="status">
          <span>{undo.message}</span>
          <button
            className="admin-button small"
            type="button"
            onClick={() => {
              const snapshot = undo.plan;
              setDraft((current) => (current?.kind === "plan" && current.plan.id === snapshot.id ? { ...current, plan: snapshot } : current));
              setUndo(null);
            }}
          >
            <Undo2 size={15} aria-hidden="true" />
            Hoàn tác
          </button>
          <button className="icon-button" type="button" aria-label="Đóng" onClick={() => setUndo(null)}>
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </section>
  );
}
