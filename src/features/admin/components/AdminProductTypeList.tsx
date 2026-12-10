import { ChevronRight, Plus } from "lucide-react";
import type { Product, ProductType } from "../../../types/catalog";
import { formatPrice } from "../../../shared/utils/money";

type AdminProductTypeListProps = {
  productTypes: ProductType[];
  products: Product[];
  onOpenProductType: (productType: ProductType) => void;
  onAddProductType: () => void;
};

/**
 * Side-menu page "Loại sản phẩm": every type with its fabrics and prices at a glance. A row opens the
 * same type page as in "Sản phẩm" (name, size chart, fabrics and prices, delete); Back returns here.
 */
export function AdminProductTypeList({ productTypes, products, onOpenProductType, onAddProductType }: AdminProductTypeListProps) {
  return (
    <>
      <section className="admin-panel-heading flat">
        <h2>Loại sản phẩm ({productTypes.length})</h2>
      </section>

      <div className="admin-type-list">
        {productTypes.map((productType) => {
          const productCount = products.filter((product) => product.productTypeId === productType.id).length;
          return (
            <button className="admin-card admin-type-list-row" type="button" key={productType.id} onClick={() => onOpenProductType(productType)}>
              <span className="admin-type-list-main">
                <strong>{productType.name || "Chưa đặt tên"}</strong>
                <span className="admin-type-list-fabrics">
                  {productType.fabrics.map((fabric) => (
                    <span key={fabric.id}>
                      {fabric.name || "Chưa đặt tên"} <em>{formatPrice(fabric.price || productType.price) || "chưa có giá"}</em>
                    </span>
                  ))}
                </span>
                <small>{productCount} sản phẩm</small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          );
        })}
      </div>

      <button className="admin-button primary full-width" type="button" onClick={onAddProductType}>
        <Plus size={16} aria-hidden="true" />
        Thêm loại
      </button>
    </>
  );
}
