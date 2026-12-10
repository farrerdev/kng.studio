import type { MouseEvent } from "react";
import { ChevronRight } from "lucide-react";
import type { Product, ProductType } from "../../../types/catalog";
import { getProductTitle, getProductTypeName } from "../../catalog/catalogUtils";
import { NumberInput } from "./FabricInputs";
import { formatMeters, type FabricSettings } from "./fabricPlan";
import type { FabricGarmentGroup } from "./FabricRollCard";

type FabricRatesViewProps = {
  products: Product[];
  productTypes: ProductType[];
  settings: FabricSettings;
  onChange: (recipe: (settings: FabricSettings) => FabricSettings) => void;
};

export const getTypeMetersInputId = (typeId: string) => `fabric-type-meters-${typeId}`;

// Plain clicks open in place; cmd/ctrl/shift/middle clicks keep the browser's own link behaviour.
const isPlainClick = (event: MouseEvent) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

type FabricRatesRowProps = {
  garmentGroups: FabricGarmentGroup[];
  settings: FabricSettings;
  href: string;
  onOpen: () => void;
};

/** One row on top of the batch list: the rates at a glance; tapping it opens them as a detail page. */
export function FabricRatesRow({ garmentGroups, settings, href, onOpen }: FabricRatesRowProps) {
  const withMeters = garmentGroups.filter((group) => settings.typeMeters[group.typeId] > 0);
  const missing = garmentGroups.length - withMeters.length;
  const summary =
    withMeters.length > 0
      ? withMeters.map((group) => `${group.typeName} ${formatMeters(settings.typeMeters[group.typeId])}m`).join(" · ")
      : "Số mét cho 1 bộ theo từng loại sản phẩm, và tên sản phẩm trong tin nhắn.";
  return (
    <a
      className="admin-card fabric-rates-row"
      href={href}
      onClick={(event) => {
        if (!isPlainClick(event)) return;
        event.preventDefault();
        onOpen();
      }}
    >
      <span className="fabric-rates-row-text">
        <strong>Định mức vải</strong>
        <span className="fabric-muted">{summary}</span>
      </span>
      {missing > 0 ? <span className="fabric-plan-flag">{missing} loại chưa có m/bộ</span> : null}
      <ChevronRight size={18} aria-hidden="true" />
    </a>
  );
}

/** "Định mức" page: metres per set for each product type, and the name each product goes by in the sewing message. */
export function FabricRatesView({ products, productTypes, settings, onChange }: FabricRatesViewProps) {
  const setTypeMeters = (typeId: string, meters: number) =>
    onChange((current) => ({ ...current, typeMeters: { ...current.typeMeters, [typeId]: meters } }));
  const setProductName = (productId: string, name: string) =>
    onChange((current) => ({ ...current, productNames: { ...current.productNames, [productId]: name } }));
  // A field left empty goes back to the web name.
  const restoreEmptyName = (productId: string) =>
    onChange((current) => {
      if ((current.productNames[productId] ?? "").trim()) return current;
      const productNames = { ...current.productNames };
      delete productNames[productId];
      return { ...current, productNames };
    });

  return (
    <div className="fabric-rates">
      <h2 className="fabric-detail-title">Định mức vải</h2>
      <p className="fabric-muted">
        Số mét cho 1 bộ theo loại sản phẩm, dùng chung cho mọi mẫu trong loại, size 1 và size 2 như nhau. Tên trong tin nhắn điền sẵn tên trên web,
        sửa nếu muốn gọi khác; xoá trống thì quay về tên web.
      </p>
      {productTypes.length === 0 ? <p className="fabric-muted">Chưa có loại sản phẩm nào trong web.</p> : null}
      <div className="fabric-rate-grid">
        {productTypes.map((productType) => {
          const typeProducts = products.filter((product) => product.productTypeId === productType.id);
          const meters = settings.typeMeters[productType.id] ?? 0;
          return (
            <section key={productType.id} className="admin-card fabric-rate-card">
              <div className="fabric-rate-head">
                <label htmlFor={getTypeMetersInputId(productType.id)}>{getProductTypeName(productType)}</label>
                <span className={`fabric-unit${meters <= 0 ? " is-empty" : ""}`}>
                  <NumberInput
                    id={getTypeMetersInputId(productType.id)}
                    value={meters}
                    label={`Số mét 1 bộ ${getProductTypeName(productType)}`}
                    onCommit={(value) => setTypeMeters(productType.id, value)}
                  />
                  <span>m/bộ</span>
                </span>
              </div>
              {typeProducts.length > 0 ? (
                <ul className="fabric-rate-names">
                  {typeProducts.map((product) => (
                    <li key={product.id}>
                      <label>
                        <span title={product.name}>{product.name.trim() || "Mẫu"}</span>
                        <input
                          value={settings.productNames[product.id] ?? getProductTitle(product, productTypes)}
                          placeholder={getProductTitle(product, productTypes)}
                          aria-label={`Tên trong tin nhắn cho ${getProductTitle(product, productTypes)}`}
                          onChange={(event) => setProductName(product.id, event.target.value)}
                          onBlur={() => restoreEmptyName(product.id)}
                        />
                      </label>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="fabric-muted">Chưa có mẫu nào.</p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
