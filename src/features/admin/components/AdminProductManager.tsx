import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  Link2,
  type LucideIcon,
  MessageSquareText,
  Plus,
  Shirt,
  ShoppingBag,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { sizeOptions } from "../../../data/mockCatalog";
import {
  getAvailablePatternCount,
  getProductCoverImage,
  getProductDiscount,
  getProductListPrice,
  getProductPrice,
  getProductSlug,
  getProductTitle,
  getProductTypeName,
  isProductInStock,
} from "../../catalog/catalogUtils";
import { getProductFabric } from "../../catalog/fabrics";
import { IMAGE_WIDTHS } from "../../storefront/storefrontConstants";
import { formatMoney, formatPrice, getPriceValue } from "../../../shared/utils/money";
import { copyTextToClipboard } from "../../../shared/utils/clipboard";
import { getSupabaseImageSrc } from "../../../shared/utils/image";
import type { Fabric, Product, ProductFabric, ProductImage, ProductPattern, ProductType, SizeId } from "../../../types/catalog";
import type { GalleryImage } from "../../storefront/storefrontTypes";
import { AdminImageActionField } from "./AdminImageActionField";
import { getShopeeUrl } from "../../catalog/shopeeUrl";
import { createPriceLinkMessage } from "../priceLinkMessage";

type AdminProductManagerProps = {
  adminMessage: string;
  adminProductTypeSlug: string | null;
  expandedProductId: string | null;
  hasProductDetailChanges: boolean;
  hasTypeDetailChanges: boolean;
  hiddenDraftProductId: string | null;
  hiddenDraftProductTypeId: string | null;
  isProductDetailClosing: boolean;
  isProductDetailVisible: boolean;
  isHomeSorting: boolean;
  isTypeDetailClosing: boolean;
  isTypeDetailVisible: boolean;
  isSavingDetail: boolean;
  /** The shop's fabrics (admin "Chất vải"); a type ticks the ones it is sewn in. */
  fabrics: Fabric[];
  productTypes: ProductType[];
  products: Product[];
  selectedAdminProductType: ProductType | null;
  selectedTypeProducts: Product[];
  onAddModelImages: (productId: string, urls: string[]) => void;
  onAddPatterns: (productId: string, urls: string[]) => void;
  onAddProduct: (productTypeId?: string) => void;
  onAddProductType: () => void;
  onBackFromProductDetail: () => void;
  onBackFromTypeDetail: () => void;
  onCloseProductType: () => void;
  onEditProductPatterns: (productId: string) => void;
  onOpenProductType: (productType: ProductType) => void;
  onPreviewImage: (image: GalleryImage) => void;
  onRemoveModelImage: (productId: string, imageId: string) => void;
  onRemovePattern: (productId: string, patternId: string) => void;
  onRemoveProduct: (product: Product) => void;
  onRemoveProductType: (productTypeId: string) => void;
  onReorderModelImage: (productId: string, imageId: string, direction: -1 | 1) => void;
  onReorderPattern: (productId: string, patternId: string, direction: -1 | 1) => void;
  onReorderProductType: (productTypeId: string, direction: -1 | 1) => void;
  onReorderProductWithinType: (productId: string, direction: -1 | 1) => void;
  onSelectProductFromHome: (productId: string) => void;
  /** A product opened from its type's page: Back returns to the type. */
  onSelectProductFromType: (productId: string, mode?: "full" | "patterns") => void;
  /** Replaces the product list, for the side-menu page "Loại sản phẩm" (same detail pages over it). */
  listView?: ReactNode;
  onSaveProductDetail: () => void;
  onSaveTypeDetail: () => void;
  onSetPatternAsCover: (productId: string, patternId: string) => void;
  onTogglePatternSize: (productId: string, pattern: ProductPattern, sizeId: SizeId) => void;
  onUpdateModelImage: (productId: string, imageId: string, patch: Partial<ProductImage>) => void;
  onUpdatePattern: (productId: string, patternId: string, patch: Partial<ProductPattern>) => void;
  onUpdateProduct: (productId: string, patch: Partial<Product>) => void;
  onUpdateProductType: (productTypeId: string, patch: Partial<ProductType>) => void;
  onUploadImage: (file: File, folder: string, onUploaded: (url: string) => void) => void;
  onUploadImages: (files: File[], folder: string, onUploaded: (urls: string[]) => void) => Promise<void> | void;
  productDetailMode: "full" | "patterns";
  productTypeCount: number;
  /** "Sắp xếp trang chủ" (or its Huỷ / Lưu pair), shown beside the list heading. */
  sortActions: ReactNode;
};

export function AdminProductManager({
  adminMessage,
  adminProductTypeSlug,
  expandedProductId,
  hasProductDetailChanges,
  hasTypeDetailChanges,
  hiddenDraftProductId,
  hiddenDraftProductTypeId,
  isProductDetailClosing,
  isProductDetailVisible,
  isHomeSorting,
  isTypeDetailClosing,
  isTypeDetailVisible,
  isSavingDetail,
  fabrics,
  productTypes,
  products,
  selectedAdminProductType,
  selectedTypeProducts,
  onAddModelImages,
  onAddPatterns,
  onAddProduct,
  onAddProductType,
  onBackFromProductDetail,
  onBackFromTypeDetail,
  onCloseProductType,
  onEditProductPatterns,
  onOpenProductType,
  onPreviewImage,
  onRemoveModelImage,
  onRemovePattern,
  onRemoveProduct,
  onRemoveProductType,
  onReorderModelImage,
  onReorderPattern,
  onReorderProductType,
  onReorderProductWithinType,
  onSelectProductFromHome,
  onSelectProductFromType,
  listView,
  onSaveProductDetail,
  onSaveTypeDetail,
  onSetPatternAsCover,
  onTogglePatternSize,
  onUpdateModelImage,
  onUpdatePattern,
  onUpdateProduct,
  onUpdateProductType,
  onUploadImage,
  onUploadImages,
  productDetailMode,
  productTypeCount,
  sortActions,
}: AdminProductManagerProps) {
  const selectedProduct = products.find((product) => product.id === expandedProductId) ?? null;

  return (
    <>
      {adminMessage ? (
        <div className="admin-status-row">
          <p className="admin-status-text">{adminMessage}</p>
        </div>
      ) : null}

      <div className="admin-product-list-full">
        {listView ?? (
        <AdminProductTypeList
          productTypes={productTypes}
          products={products}
          hiddenDraftProductId={hiddenDraftProductId}
          hiddenDraftProductTypeId={hiddenDraftProductTypeId}
          isHomeSorting={isHomeSorting}
          onAddProduct={onAddProduct}
          onEditProductPatterns={onEditProductPatterns}
          onReorderProductType={onReorderProductType}
          onReorderProductWithinType={onReorderProductWithinType}
          onSelectProduct={onSelectProductFromHome}
          sortActions={sortActions}
        />
        )}
      </div>

      {isTypeDetailVisible && adminProductTypeSlug ? (
        <div className={`admin-detail-overlay type-detail${isTypeDetailClosing ? " closing" : ""}`} role="dialog" aria-modal="true">
          <div className="admin-detail-topbar">
            <button className="admin-button ghost" type="button" onClick={onBackFromTypeDetail}>
              <ChevronLeft size={17} aria-hidden="true" />
              Back
            </button>
            <button className="admin-button primary" type="button" disabled={isSavingDetail || !hasTypeDetailChanges} onClick={onSaveTypeDetail}>
              Lưu
            </button>
          </div>
          <div className="admin-detail-sheet">
            {selectedAdminProductType ? (
              <AdminProductTypeDetail
                productType={selectedAdminProductType}
                productTypeCount={productTypeCount}
                products={selectedTypeProducts}
                allProducts={products}
                productTypes={productTypes}
                onAddProduct={() => onAddProduct(selectedAdminProductType.id)}
                onSelectProduct={(productId) => onSelectProductFromType(productId)}
                onEditProductPatterns={(productId) => onSelectProductFromType(productId, "patterns")}
                fabrics={fabrics}
                onPreviewImage={onPreviewImage}
                onRemoveProductType={onRemoveProductType}
                onUpdateProductType={onUpdateProductType}
                onUploadImage={onUploadImage}
              />
            ) : (
              <section className="admin-empty compact">
                <h2>Không tìm thấy loại sản phẩm</h2>
                <p>Loại sản phẩm này có thể đã đổi tên hoặc đã bị xóa.</p>
                <button className="admin-button ghost" type="button" onClick={onCloseProductType}>
                  <ChevronLeft size={17} aria-hidden="true" />
                  Về danh sách loại
                </button>
              </section>
            )}
          </div>
        </div>
      ) : isTypeDetailClosing ? (
        <div className="admin-detail-overlay type-detail closing" aria-hidden="true" />
      ) : null}

      {isProductDetailVisible && selectedProduct && productDetailMode === "patterns" ? (
        // Backdrop tap = Huỷ (asks first when there are unsaved changes).
        <div
          className={`admin-pattern-popup${isProductDetailClosing ? " closing" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label={`Hoạ tiết và size ${getProductTitle(selectedProduct, productTypes)}`}
          onClick={(event) => {
            if (event.target === event.currentTarget) onBackFromProductDetail();
          }}
        >
          <div className="admin-pattern-popup-panel">
            <header>
              <strong>{getProductTitle(selectedProduct, productTypes)}</strong>
              <button className="icon-button" type="button" aria-label="Đóng" onClick={onBackFromProductDetail}>
                <X size={17} aria-hidden="true" />
              </button>
            </header>
            <div className="admin-pattern-popup-body">
              <AdminPatternEditor
                product={selectedProduct}
                onReorderPattern={onReorderPattern}
                onAddPatterns={onAddPatterns}
                onPreviewImage={onPreviewImage}
                onRemovePattern={onRemovePattern}
                onSetPatternAsCover={onSetPatternAsCover}
                onTogglePatternSize={onTogglePatternSize}
                onUpdatePattern={onUpdatePattern}
                onUploadImage={onUploadImage}
                onUploadImages={onUploadImages}
              />
            </div>
            <footer>
              <button className="admin-button ghost" type="button" onClick={onBackFromProductDetail}>
                Huỷ
              </button>
              <button className="admin-button primary" type="button" disabled={isSavingDetail || !hasProductDetailChanges} onClick={onSaveProductDetail}>
                Lưu
              </button>
            </footer>
          </div>
        </div>
      ) : isProductDetailVisible && selectedProduct ? (
        <div className={`admin-detail-overlay product-detail-overlay${isProductDetailClosing ? " closing" : ""}`} role="dialog" aria-modal="true">
          <div className="admin-detail-topbar">
            <button className="admin-button ghost" type="button" onClick={onBackFromProductDetail}>
              <ChevronLeft size={17} aria-hidden="true" />
              Back
            </button>
            <button className="admin-button primary" type="button" disabled={isSavingDetail || !hasProductDetailChanges} onClick={onSaveProductDetail}>
              Lưu
            </button>
          </div>
          <div className="admin-detail-sheet">
            <AdminProductDetail
              product={selectedProduct}
              productTypes={productTypes}
              onAddModelImages={onAddModelImages}
              onAddPatterns={onAddPatterns}
              onPreviewImage={onPreviewImage}
              onRemoveModelImage={onRemoveModelImage}
              onRemovePattern={onRemovePattern}
              onRemoveProduct={onRemoveProduct}
              onReorderModelImage={onReorderModelImage}
              onReorderPattern={onReorderPattern}
              onSetPatternAsCover={onSetPatternAsCover}
              onTogglePatternSize={onTogglePatternSize}
              onUpdateModelImage={onUpdateModelImage}
              onUpdatePattern={onUpdatePattern}
              onUpdateProduct={onUpdateProduct}
              onUploadImage={onUploadImage}
              onUploadImages={onUploadImages}
            />
          </div>
        </div>
      ) : isProductDetailClosing && productDetailMode === "full" ? (
        <div className="admin-detail-overlay product-detail-overlay closing" aria-hidden="true" />
      ) : null}
    </>
  );
}

const COPIED_FEEDBACK_MS = 1600;

function getStorefrontProductUrl(product: Product, productTypes: ProductType[]) {
  if (!isProductInStock(product) || typeof window === "undefined") return "";
  return `${window.location.origin}/${getProductSlug(product, productTypes)}`;
}

// Small icon + text button that copies `value` and briefly confirms it.
function CopyChipButton({
  Icon,
  className = "",
  emptyTitle,
  text,
  value,
}: {
  Icon: LucideIcon;
  className?: string;
  emptyTitle: string;
  text: string;
  value: string;
}) {
  const [isCopied, setIsCopied] = useState(false);
  const resetTimeoutRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetTimeoutRef.current !== null) window.clearTimeout(resetTimeoutRef.current);
    },
    [],
  );

  const handleCopy = async () => {
    if (!value) return;
    const copied = await copyTextToClipboard(value);
    if (!copied) return;
    setIsCopied(true);
    if (resetTimeoutRef.current !== null) window.clearTimeout(resetTimeoutRef.current);
    resetTimeoutRef.current = window.setTimeout(() => {
      setIsCopied(false);
      resetTimeoutRef.current = null;
    }, COPIED_FEEDBACK_MS);
  };

  return (
    <button
      className={`admin-chip-button ${className}${isCopied ? " copied" : ""}`}
      type="button"
      disabled={!value}
      title={value || emptyTitle}
      onClick={() => void handleCopy()}
    >
      {isCopied ? <Check size={14} aria-hidden="true" /> : <Icon size={14} aria-hidden="true" />}
      {isCopied ? "Đã copy" : text}
    </button>
  );
}

function AdminProductTypeList({
  hiddenDraftProductId,
  hiddenDraftProductTypeId,
  isHomeSorting,
  productTypes,
  products,
  onAddProduct,
  onEditProductPatterns,
  onReorderProductType,
  onReorderProductWithinType,
  onSelectProduct,
  sortActions,
}: Pick<
  AdminProductManagerProps,
  | "hiddenDraftProductId"
  | "hiddenDraftProductTypeId"
  | "isHomeSorting"
  | "productTypes"
  | "products"
  | "onAddProduct"
  | "onEditProductPatterns"
  | "onReorderProductType"
  | "onReorderProductWithinType"
  | "sortActions"
> & {
  onSelectProduct: (productId: string) => void;
}) {
  const visibleProductTypes = productTypes.filter((productType) => productType.id !== hiddenDraftProductTypeId);
  const visibleProducts = products.filter((product) => product.id !== hiddenDraftProductId);
  // Hidden and sold-out products get their own tab so the selling list stays short.
  const [listTab, setListTab] = useState<"selling" | "off">("selling");
  const isOffShelf = (product: Product) => product.active === false || !isProductInStock(product);
  const offShelfCount = visibleProducts.filter(isOffShelf).length;
  // Sorting moves products among all their siblings, so it always shows the whole list.
  const activeTab = isHomeSorting ? null : listTab;

  return (
    <>
      <section className="admin-panel-heading flat">
        <h2>Sản phẩm ({visibleProducts.length})</h2>
        {sortActions}
      </section>

      {activeTab ? (
        <div className="admin-list-tabs" role="tablist" aria-label="Lọc sản phẩm">
          <button type="button" role="tab" aria-selected={activeTab === "selling"} className={activeTab === "selling" ? "active" : undefined} onClick={() => setListTab("selling")}>
            Đang bán ({visibleProducts.length - offShelfCount})
          </button>
          <button type="button" role="tab" aria-selected={activeTab === "off"} className={activeTab === "off" ? "active" : undefined} onClick={() => setListTab("off")}>
            Ẩn / hết hàng ({offShelfCount})
          </button>
        </div>
      ) : null}

      {activeTab === "off" && offShelfCount === 0 ? <p className="admin-type-empty-text">Không có sản phẩm nào đang ẩn hoặc hết hàng.</p> : null}

      <div className="admin-product-type-sections">
        {visibleProductTypes.map((productType, index) => {
          const typeProducts = products.filter(
            (product) =>
              product.productTypeId === productType.id &&
              product.id !== hiddenDraftProductId &&
              (!activeTab || isOffShelf(product) === (activeTab === "off")),
          );
          // The off-shelf tab lists only the types that have such products.
          if (activeTab === "off" && typeProducts.length === 0) return null;
          return (
            <section className="admin-product-type-section" key={productType.id}>
              <div className="product-type-header group">
                {/* Types are edited in the side menu → Loại sản phẩm; here they only group the products. */}
                <h3 className="product-type-group-title">
                  <strong>{productType.name || "Chưa đặt tên"}</strong>
                  <small>
                    {typeProducts.length} sản phẩm · {productType.fabrics.length} chất vải
                  </small>
                </h3>
                {isHomeSorting ? (
                  <div className="reorder-controls" aria-label="Sắp xếp loại sản phẩm">
                    <button
                      className="icon-button"
                      type="button"
                      disabled={index === 0}
                      onClick={() => onReorderProductType(productType.id, -1)}
                      aria-label={`Đưa ${productType.name || "loại sản phẩm"} lên`}
                    >
                      <ArrowUp size={15} aria-hidden="true" />
                    </button>
                    <button
                      className="icon-button"
                      type="button"
                      disabled={index === visibleProductTypes.length - 1}
                      onClick={() => onReorderProductType(productType.id, 1)}
                      aria-label={`Đưa ${productType.name || "loại sản phẩm"} xuống`}
                    >
                      <ArrowDown size={15} aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </div>

              {typeProducts.length > 0 ? (
                <div className="admin-product-master-list compact">
                  {typeProducts.map((product, productIndex) => {
                    return (
                      <AdminProductRow
                        key={product.id}
                        product={product}
                        products={products}
                        productTypes={productTypes}
                        isSorting={isHomeSorting}
                        onSelect={() => onSelectProduct(product.id)}
                        onEditPatterns={() => onEditProductPatterns(product.id)}
                      >
                        {isHomeSorting ? (
                          <div className="reorder-controls" aria-label="Sắp xếp sản phẩm">
                            <button
                              className="icon-button"
                              type="button"
                              disabled={productIndex === 0}
                              onClick={() => onReorderProductWithinType(product.id, -1)}
                              aria-label="Đưa sản phẩm lên"
                            >
                              <ArrowUp size={13} aria-hidden="true" />
                            </button>
                            <button
                              className="icon-button"
                              type="button"
                              disabled={productIndex === typeProducts.length - 1}
                              onClick={() => onReorderProductWithinType(product.id, 1)}
                              aria-label="Đưa sản phẩm xuống"
                            >
                              <ArrowDown size={13} aria-hidden="true" />
                            </button>
                          </div>
                        ) : null}
                      </AdminProductRow>
                    );
                  })}
                </div>
              ) : (
                <p className="admin-type-empty-text">
                  {activeTab === "selling" ? "Không có sản phẩm đang bán trong loại này." : "Chưa có sản phẩm trong loại này."}
                </p>
              )}
            </section>
          );
        })}
      </div>


    </>
  );
}

/** One product in an admin list: cover, title, price and stock, the copy chips, and room for sort arrows. */
function AdminProductRow({
  product,
  products,
  productTypes,
  isSorting = false,
  onSelect,
  onEditPatterns,
  children,
}: {
  product: Product;
  products: Product[];
  productTypes: ProductType[];
  isSorting?: boolean;
  onSelect: () => void;
  onEditPatterns: () => void;
  children?: ReactNode;
}) {
  const coverImage = getProductCoverImage(product, productTypes, products);
  const coverSrc = coverImage.src.trim();
  const availablePatternCount = getAvailablePatternCount(product);
  return (
    <div className="admin-product-master-card compact">
      <button type="button" disabled={isSorting} onClick={onSelect}>
        {coverSrc ? (
          <img
            className="admin-product-master-thumb"
            src={getSupabaseImageSrc(coverSrc, IMAGE_WIDTHS.adminThumb, 72, IMAGE_WIDTHS.adminThumb, "cover")}
            alt={coverImage.alt || getProductTitle(product, productTypes)}
            loading="lazy"
          />
        ) : (
          <span className="admin-product-master-thumb empty">Ảnh</span>
        )}
        <span>
          <strong>{getProductTitle(product, productTypes)}</strong>
          <em className="admin-product-stock-summary">
            {formatPrice(getProductPrice(product, productTypes))} · {availablePatternCount}/{product.patterns.length} họa tiết còn hàng
          </em>
          {product.active === false ? (
            <em className="admin-stock-status out-of-stock">Đang ẩn khỏi cửa hàng</em>
          ) : availablePatternCount === 0 ? (
            <em className="admin-stock-status out-of-stock">Đang ẩn khỏi cửa hàng vì hết hàng</em>
          ) : null}
        </span>
      </button>
      {!isSorting ? (
        <div className="admin-product-row-actions" aria-label={`Thao tác nhanh ${getProductTitle(product, productTypes)}`}>
          <CopyChipButton
            Icon={ShoppingBag}
            className="shopee"
            text="Shopee"
            emptyTitle="Chưa có link Shopee"
            value={getShopeeUrl(product.shopeeUrl) ?? ""}
          />
          <CopyChipButton
            Icon={Link2}
            text="Web"
            emptyTitle="Chưa có link website (hết hàng)"
            value={getStorefrontProductUrl(product, productTypes)}
          />
          <CopyChipButton
            Icon={MessageSquareText}
            text="Giá & link"
            emptyTitle="Sản phẩm đang ẩn hoặc hết hàng"
            value={createPriceLinkMessage(product, productTypes)}
          />
          <button className="admin-chip-button" type="button" onClick={onEditPatterns}>
            <Shirt size={14} aria-hidden="true" />
            Tồn kho
          </button>
        </div>
      ) : null}
      {children}
    </div>
  );
}

function AdminProductTypeDetail({
  productType,
  productTypeCount,
  products,
  allProducts,
  productTypes,
  onAddProduct,
  onSelectProduct,
  onEditProductPatterns,
  fabrics,
  onPreviewImage,
  onRemoveProductType,
  onUpdateProductType,
  onUploadImage,
}: {
  productType: ProductType;
  productTypeCount: number;
  products: Product[];
  allProducts: Product[];
  productTypes: ProductType[];
  onAddProduct: () => void;
  onSelectProduct: (productId: string) => void;
  onEditProductPatterns: (productId: string) => void;
  /** The shop's fabrics: the type ticks the ones it is sewn in and prices each. */
  fabrics: Fabric[];
  onPreviewImage: (image: GalleryImage) => void;
  onRemoveProductType: (productTypeId: string) => void;
  onUpdateProductType: (productTypeId: string, patch: Partial<ProductType>) => void;
  onUploadImage: (file: File, folder: string, onUploaded: (url: string) => void) => void;
}) {
  // The first fabric's price is the type's price (lists, and products without a fabric).
  const updateFabrics = (fabrics: ProductFabric[]) =>
    onUpdateProductType(productType.id, { fabrics, price: fabrics[0]?.price ?? "" });
  const updateFabricPrice = (fabricId: string, price: string) =>
    updateFabrics(productType.fabrics.map((fabric) => (fabric.id === fabricId ? { ...fabric, price } : fabric)));
  // Every shop fabric, plus any this type still lists that has since left the shop's list.
  const fabricRows = [
    ...fabrics.map((fabric) => ({ id: fabric.id, name: fabric.name })),
    ...productType.fabrics.filter((entry) => !fabrics.some((fabric) => fabric.id === entry.id)),
  ];
  // Ticked fabrics stay in the shop's order, so the first (the default for new products) is predictable.
  const toggleFabric = (fabricId: string, name: string, isOn: boolean) => {
    if (!isOn) {
      updateFabrics(productType.fabrics.filter((fabric) => fabric.id !== fabricId));
      return;
    }
    const order = fabricRows.map((row) => row.id);
    updateFabrics(
      [...productType.fabrics, { id: fabricId, name, price: productType.price }].sort(
        (left, right) => order.indexOf(left.id) - order.indexOf(right.id),
      ),
    );
  };

  const isOffShelf = (product: Product) => product.active === false || !isProductInStock(product);
  const sellingProducts = products.filter((product) => !isOffShelf(product));
  const offShelfProducts = products.filter(isOffShelf);
  const renderProductRow = (product: Product) => (
    <AdminProductRow
      key={product.id}
      product={product}
      products={allProducts}
      productTypes={productTypes}
      onSelect={() => onSelectProduct(product.id)}
      onEditPatterns={() => onEditProductPatterns(product.id)}
    />
  );

  return (
    <section className="product-type-detail-panel" aria-label={`Sản phẩm ${productType.name}`}>
      <section className="admin-product-type-section detail-preview">
        <div className="product-type-header">
          <div className="product-type-open-button static">
            <span>
              <strong>{productType.name || "Chưa đặt tên"}</strong>
              <span className="product-type-meta">
                <em>{formatPrice(productType.price)}</em>
                <small>{products.length} sản phẩm</small>
              </span>
            </span>
          </div>
        </div>
      </section>

      <section className="admin-card">
        <div className="product-type-row detail">
          <div className="product-type-image-field product-type-size-field">
            <span>Bảng size</span>
            <AdminImageActionField
              ariaLabel={`Mở tùy chọn bảng size ${productType.name || "loại sản phẩm"}`}
              caption={`Bảng size ${productType.name || "loại sản phẩm"}`}
              image={productType.sizeChartImage}
              onPreview={onPreviewImage}
              onFileSelected={(file) =>
                onUploadImage(file, `product-types/${productType.id}/size-charts`, (url) =>
                  onUpdateProductType(productType.id, {
                    sizeChartImage: {
                      ...productType.sizeChartImage,
                      src: url,
                      alt: productType.sizeChartImage.alt || `Bảng size ${productType.name}`,
                    },
                  }),
                )
              }
            />
          </div>
          <label className="product-type-name-field">
            <span>Loại</span>
            <input value={productType.name} onChange={(event) => onUpdateProductType(productType.id, { name: event.target.value })} />
          </label>
        </div>
        <div className="product-type-fabrics" role="group" aria-label="Chất vải và giá">
          <div className="product-type-fabric-head" aria-hidden="true">
            <span>Chất vải</span>
            <span>Giá</span>
          </div>
          {fabricRows.map((row) => {
            const entry = productType.fabrics.find((fabric) => fabric.id === row.id);
            const usedBy = products.filter((product) => product.fabricId === row.id).length;
            const isLocked = Boolean(entry) && (usedBy > 0 || productType.fabrics.length <= 1);
            return (
              <div className={entry ? "product-type-fabric-row" : "product-type-fabric-row is-off"} key={row.id}>
                <label className="product-type-fabric-check" title={isLocked ? (usedBy > 0 ? `${usedBy} sản phẩm đang dùng chất vải này` : "Loại cần ít nhất một chất vải") : undefined}>
                  <input
                    type="checkbox"
                    checked={Boolean(entry)}
                    disabled={isLocked}
                    onChange={(event) => toggleFabric(row.id, row.name, event.target.checked)}
                  />
                  <span>{row.name || "Chưa đặt tên"}</span>
                </label>
                <input
                  value={entry?.price ?? ""}
                  placeholder={entry ? "Ví dụ: 390.000đ" : "Không may"}
                  inputMode="numeric"
                  disabled={!entry}
                  aria-label={`Giá ${row.name || "chất vải"}`}
                  onChange={(event) => updateFabricPrice(row.id, formatPrice(event.target.value))}
                />
              </div>
            );
          })}
          <small className="product-type-fabric-hint">Thêm hoặc sửa chất vải và đặc tính ở menu → Chất vải.</small>
        </div>
        <div className="admin-detail-delete-row">
          <button
            className="admin-button danger"
            type="button"
            disabled={productTypeCount <= 1}
            onClick={() => onRemoveProductType(productType.id)}
          >
            <Trash2 size={16} aria-hidden="true" />
            Xóa loại
          </button>
        </div>
      </section>

      {/* The type's products, to open or restock without going back to "Sản phẩm". */}
      <section className="admin-card product-type-products">
        <div className="product-type-products-head">
          <strong>Sản phẩm ({products.length})</strong>
          <button className="admin-button small primary" type="button" onClick={onAddProduct}>
            <Plus size={15} aria-hidden="true" />
            Thêm
          </button>
        </div>
        {sellingProducts.length > 0 ? (
          <div className="admin-product-master-list compact">{sellingProducts.map(renderProductRow)}</div>
        ) : (
          <p className="admin-type-empty-text">
            {products.length > 0 ? "Không có sản phẩm đang bán trong loại này." : "Chưa có sản phẩm trong loại này."}
          </p>
        )}
        {/* Hidden and sold-out products sit at the bottom, folded away until needed. */}
        {offShelfProducts.length > 0 ? (
          <details className="product-type-off-shelf">
            <summary>
              <span>Ẩn / hết hàng ({offShelfProducts.length})</span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className="admin-product-master-list compact">{offShelfProducts.map(renderProductRow)}</div>
          </details>
        ) : null}
      </section>

    </section>
  );
}

function AdminProductDetail({
  product,
  productTypes,
  onAddModelImages,
  onAddPatterns,
  onPreviewImage,
  onRemoveModelImage,
  onRemovePattern,
  onRemoveProduct,
  onReorderModelImage,
  onReorderPattern,
  onSetPatternAsCover,
  onTogglePatternSize,
  onUpdateModelImage,
  onUpdatePattern,
  onUpdateProduct,
  onUploadImage,
  onUploadImages,
}: {
  product: Product;
  productTypes: ProductType[];
  onAddModelImages: (productId: string, urls: string[]) => void;
  onAddPatterns: (productId: string, urls: string[]) => void;
  onPreviewImage: (image: GalleryImage) => void;
  onRemoveModelImage: (productId: string, imageId: string) => void;
  onRemovePattern: (productId: string, patternId: string) => void;
  onRemoveProduct: (product: Product) => void;
  onReorderModelImage: (productId: string, imageId: string, direction: -1 | 1) => void;
  onReorderPattern: (productId: string, patternId: string, direction: -1 | 1) => void;
  onSetPatternAsCover: (productId: string, patternId: string) => void;
  onTogglePatternSize: (productId: string, pattern: ProductPattern, sizeId: SizeId) => void;
  onUpdateModelImage: (productId: string, imageId: string, patch: Partial<ProductImage>) => void;
  onUpdatePattern: (productId: string, patternId: string, patch: Partial<ProductPattern>) => void;
  onUpdateProduct: (productId: string, patch: Partial<Product>) => void;
  onUploadImage: (file: File, folder: string, onUploaded: (url: string) => void) => void;
  onUploadImages: (files: File[], folder: string, onUploaded: (urls: string[]) => void) => Promise<void> | void;
}) {
  const availablePatternCount = getAvailablePatternCount(product);
  const shopeeUrl = getShopeeUrl(product.shopeeUrl);
  const hasInvalidShopeeUrl = Boolean(product.shopeeUrl?.trim() && !shopeeUrl);

  return (
    <section className="admin-product-detail-screen" aria-label={`Sửa ${getProductTitle(product, productTypes)}`}>
      <div className="admin-panel-heading">
        <div>
          <h2>{getProductTitle(product, productTypes)}</h2>
          <p>
            {formatPrice(getProductPrice(product, productTypes))} · {availablePatternCount}/{product.patterns.length} họa tiết còn hàng · {product.modelImages.length} ảnh mẫu
            {availablePatternCount === 0 ? " · Đang ẩn khỏi cửa hàng vì hết hàng" : ""}
          </p>
        </div>
      </div>

      <section className="admin-card admin-visibility-card">
        <div>
          <h3>Hiển thị trên cửa hàng</h3>
          <p>
            {product.active === false
              ? "Đang ẩn: khách không thấy sản phẩm này."
              : availablePatternCount === 0
                ? "Đang bật nhưng tự ẩn vì hết hàng."
                : "Khách đang thấy sản phẩm này."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={product.active !== false}
          aria-label="Hiển thị sản phẩm trên cửa hàng"
          className={product.active !== false ? "admin-switch on" : "admin-switch"}
          onClick={() => onUpdateProduct(product.id, { active: product.active === false })}
        >
          <span />
        </button>
      </section>

      <section className="admin-card">
        <h3>Thông tin</h3>
        <div className="admin-form-grid">
          <label>
            <span>Loại sản phẩm</span>
            <select
              value={product.productTypeId}
              onChange={(event) => {
                const productType = productTypes.find((type) => type.id === event.target.value);
                // Keep the fabric if the new type offers it too, else take the type's first.
                const fabric =
                  productType?.fabrics.find((current) => current.id === product.fabricId) ?? productType?.fabrics[0];
                onUpdateProduct(product.id, {
                  productTypeId: event.target.value,
                  fabricId: fabric?.id ?? null,
                  price: fabric?.price.trim() || productType?.price || product.price,
                });
              }}
            >
              {productTypes.map((productType) => (
                <option value={productType.id} key={productType.id}>
                  {getProductTypeName(productType)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Chất vải</span>
            <select
              value={product.fabricId ?? ""}
              onChange={(event) => {
                const productType = productTypes.find((type) => type.id === product.productTypeId);
                const fabric = productType?.fabrics.find((current) => current.id === event.target.value);
                onUpdateProduct(product.id, {
                  fabricId: fabric?.id ?? null,
                  price: fabric?.price.trim() || productType?.price || product.price,
                });
              }}
            >
              {getProductFabric(product, productTypes) ? null : <option value="">Chưa chọn</option>}
              {(productTypes.find((type) => type.id === product.productTypeId)?.fabrics ?? []).map((fabric) => (
                <option value={fabric.id} key={fabric.id}>
                  {fabric.name || "Chưa đặt tên"} - {formatPrice(fabric.price || "")}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Tên sản phẩm</span>
            <input
              value={product.name}
              placeholder="Có thể để trống"
              onChange={(event) => onUpdateProduct(product.id, { name: event.target.value })}
            />
          </label>
          <label>
            <span>Giảm giá riêng (đ)</span>
            <input
              inputMode="numeric"
              value={product.discount ? formatMoney(product.discount) : ""}
              placeholder="Để trống nếu không giảm"
              aria-describedby="product-discount-help"
              onChange={(event) => onUpdateProduct(product.id, { discount: getPriceValue(event.target.value) })}
            />
            <small id="product-discount-help">
              {getProductDiscount(product, productTypes) > 0
                ? `Khách thấy ${formatPrice(getProductPrice(product, productTypes))} thay cho ${formatPrice(getProductListPrice(product, productTypes))}.`
                : "Trừ vào giá của chất vải này trong loại, chỉ áp dụng cho sản phẩm này."}
            </small>
          </label>
          <label className="full-row">
            <span>Mô tả form dáng</span>
            <textarea value={product.fit} onChange={(event) => onUpdateProduct(product.id, { fit: event.target.value })} />
          </label>
          <div className="full-row admin-shopee-field">
            <label htmlFor="product-shopee-url">
              <span>Link sản phẩm Shopee</span>
              <input
                id="product-shopee-url"
                type="url"
                value={product.shopeeUrl ?? ""}
                placeholder="https://shopee.vn/..."
                aria-invalid={hasInvalidShopeeUrl}
                aria-describedby="product-shopee-help"
                onChange={(event) => onUpdateProduct(product.id, { shopeeUrl: event.target.value })}
              />
            </label>
            <small id="product-shopee-help" role={hasInvalidShopeeUrl ? "alert" : undefined}>
              {hasInvalidShopeeUrl
                ? "Nhập link HTTPS của sản phẩm trên shopee.vn, s.shopee.vn hoặc shp.ee."
                : "Để trống để ẩn link. Kiểm tra link dẫn đúng sản phẩm trước khi lưu."}
            </small>
            {shopeeUrl ? (
              <a className="admin-button ghost" href={shopeeUrl} target="_blank" rel="noopener noreferrer">
                <Link2 size={16} aria-hidden="true" />
                Mở thử ↗
              </a>
            ) : null}
          </div>
        </div>
      </section>

      <AdminPatternEditor
        product={product}
        onReorderPattern={onReorderPattern}
        onAddPatterns={onAddPatterns}
        onPreviewImage={onPreviewImage}
        onRemovePattern={onRemovePattern}
        onSetPatternAsCover={onSetPatternAsCover}
        onTogglePatternSize={onTogglePatternSize}
        onUpdatePattern={onUpdatePattern}
        onUploadImage={onUploadImage}
        onUploadImages={onUploadImages}
      />

      <AdminModelImageEditor
        product={product}
        onAddModelImages={onAddModelImages}
        onPreviewImage={onPreviewImage}
        onRemoveModelImage={onRemoveModelImage}
        onReorderModelImage={onReorderModelImage}
        onUpdateModelImage={onUpdateModelImage}
        onUploadImage={onUploadImage}
        onUploadImages={onUploadImages}
      />

      {/* Destructive action lives at the very end, away from everyday edits. */}
      <section className="admin-card admin-danger-zone">
        <div>
          <h3>Xoá sản phẩm</h3>
          <p>Xoá vĩnh viễn sản phẩm, họa tiết và ảnh. Muốn tạm dừng bán thì tắt "Hiển thị trên cửa hàng" ở trên.</p>
        </div>
        <button className="admin-button danger" type="button" onClick={() => onRemoveProduct(product)}>
          <Trash2 size={16} aria-hidden="true" />
          Xoá sản phẩm
        </button>
      </section>
    </section>
  );
}

function AdminPatternEditor({
  product,
  onReorderPattern,
  onAddPatterns,
  onPreviewImage,
  onRemovePattern,
  onSetPatternAsCover,
  onTogglePatternSize,
  onUpdatePattern,
  onUploadImage,
  onUploadImages,
}: {
  product: Product;
  onReorderPattern: (productId: string, patternId: string, direction: -1 | 1) => void;
  onAddPatterns: (productId: string, urls: string[]) => void;
  onPreviewImage: (image: GalleryImage) => void;
  onRemovePattern: (productId: string, patternId: string) => void;
  onSetPatternAsCover: (productId: string, patternId: string) => void;
  onTogglePatternSize: (productId: string, pattern: ProductPattern, sizeId: SizeId) => void;
  onUpdatePattern: (productId: string, patternId: string, patch: Partial<ProductPattern>) => void;
  onUploadImage: (file: File, folder: string, onUploaded: (url: string) => void) => void;
  onUploadImages: (files: File[], folder: string, onUploaded: (urls: string[]) => void) => Promise<void> | void;
}) {
  const { pendingPreviews, trackUpload } = usePendingUploads();
  return (
    <section className="admin-card">
      <h3>Họa tiết &amp; size</h3>
      {product.patterns.length > 0 || pendingPreviews.length > 0 ? (
        <div className="pattern-row-list">
          {product.patterns.map((pattern, patternIndex) => (
            <article className="pattern-row" key={pattern.id}>
              <AdminImageActionField
                ariaLabel={`Mở tùy chọn ảnh ${pattern.name || "họa tiết"}`}
                caption={pattern.name || "Họa tiết"}
                image={pattern.image}
                onPreview={onPreviewImage}
                onFileSelected={(file) =>
                  onUploadImage(file, `patterns/${product.id}`, (url) =>
                    onUpdatePattern(product.id, pattern.id, {
                      image: { ...pattern.image, src: url },
                    }),
                  )
                }
              />

              <div className="pattern-row-main">
                <div className="pattern-name-field">
                  <input
                    aria-label="Tên phân loại"
                    value={pattern.name}
                    placeholder="Nhập tên phân loại"
                    onChange={(event) => onUpdatePattern(product.id, pattern.id, { name: event.target.value })}
                  />
                </div>

                <div className="pattern-size-switches" aria-label={`Tồn size ${pattern.name}`}>
                  {sizeOptions.map((size) => (
                    <button
                      className={pattern.availableSizes.includes(size.id) ? "size-switch active" : "size-switch"}
                      key={size.id}
                      type="button"
                      aria-pressed={pattern.availableSizes.includes(size.id)}
                      onClick={() => onTogglePatternSize(product.id, pattern, size.id)}
                    >
                      {size.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pattern-actions">
                <button
                  className="icon-button"
                  type="button"
                  aria-label={`Đưa ${pattern.name || "họa tiết"} lên`}
                  disabled={patternIndex === 0}
                  onClick={() => onReorderPattern(product.id, pattern.id, -1)}
                >
                  <ArrowUp size={15} aria-hidden="true" />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  aria-label={`Đưa ${pattern.name || "họa tiết"} xuống`}
                  disabled={patternIndex === product.patterns.length - 1}
                  onClick={() => onReorderPattern(product.id, pattern.id, 1)}
                >
                  <ArrowDown size={15} aria-hidden="true" />
                </button>
                <button
                  className={patternIndex === 0 ? "icon-button active cover-pattern-button" : "icon-button cover-pattern-button"}
                  type="button"
                  aria-label={`${patternIndex === 0 ? "Đang là" : "Đặt làm"} ảnh bìa ${pattern.name || "họa tiết"}`}
                  aria-pressed={patternIndex === 0}
                  onClick={() => onSetPatternAsCover(product.id, pattern.id)}
                  title={patternIndex === 0 ? "Ảnh bìa" : "Đặt làm ảnh bìa"}
                >
                  <Star size={15} aria-hidden="true" fill={patternIndex === 0 ? "currentColor" : "none"} />
                </button>
                <button
                  className="icon-button danger pattern-delete"
                  type="button"
                  aria-label={`Xóa ${pattern.name}`}
                  onClick={() => onRemovePattern(product.id, pattern.id)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
          {pendingPreviews.map((src) => (
            <article className="pattern-row is-uploading" key={src} aria-busy="true">
              <UploadingThumb src={src} />
              <span className="admin-uploading-text">Đang tải ảnh lên…</span>
            </article>
          ))}
        </div>
      ) : null}
      <label className="admin-button small full-width file-button">
        <Plus size={16} aria-hidden="true" />
        Thêm họa tiết (chọn nhiều ảnh)
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            if (files.length === 0) return;
            trackUpload(files, () => onUploadImages(files, `patterns/${product.id}`, (urls) => onAddPatterns(product.id, urls)));
            event.target.value = "";
          }}
        />
      </label>
    </section>
  );
}

/**
 * Placeholders while picked photos upload: each shows its own local preview, dimmed with a spinner,
 * until the upload finishes and the real image takes its place.
 */
function usePendingUploads() {
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const trackUpload = async (files: File[], upload: () => Promise<void> | void) => {
    const previews = files.map((file) => URL.createObjectURL(file));
    setPendingPreviews((current) => [...current, ...previews]);
    try {
      await upload();
    } finally {
      setPendingPreviews((current) => current.filter((src) => !previews.includes(src)));
      previews.forEach((src) => URL.revokeObjectURL(src));
    }
  };
  return { pendingPreviews, trackUpload };
}

function UploadingThumb({ src }: { src: string }) {
  return (
    <span className="pattern-thumb-field admin-uploading-thumb">
      <img src={src} alt="" />
      <span className="admin-uploading-spinner" aria-hidden="true" />
    </span>
  );
}

function AdminModelImageEditor({
  product,
  onAddModelImages,
  onPreviewImage,
  onRemoveModelImage,
  onReorderModelImage,
  onUpdateModelImage,
  onUploadImage,
  onUploadImages,
}: {
  product: Product;
  onAddModelImages: (productId: string, urls: string[]) => void;
  onPreviewImage: (image: GalleryImage) => void;
  onRemoveModelImage: (productId: string, imageId: string) => void;
  onReorderModelImage: (productId: string, imageId: string, direction: -1 | 1) => void;
  onUpdateModelImage: (productId: string, imageId: string, patch: Partial<ProductImage>) => void;
  onUploadImage: (file: File, folder: string, onUploaded: (url: string) => void) => void;
  onUploadImages: (files: File[], folder: string, onUploaded: (urls: string[]) => void) => Promise<void> | void;
}) {
  const { pendingPreviews, trackUpload } = usePendingUploads();
  return (
    <section className="admin-card">
      <h3>Ảnh mẫu &amp; chi tiết</h3>
      {product.modelImages.length > 0 || pendingPreviews.length > 0 ? (
        <div className="admin-image-wrap">
          {product.modelImages.map((image, imageIndex) => (
            <div className="admin-image-wrap-item" key={image.id}>
              <AdminImageActionField
                ariaLabel="Mở tùy chọn ảnh mẫu & chi tiết sản phẩm"
                caption="Ảnh mẫu & chi tiết sản phẩm"
                image={image}
                onPreview={onPreviewImage}
                onFileSelected={(file) =>
                  onUploadImage(file, `models/${product.id}`, (url) => onUpdateModelImage(product.id, image.id, { src: url }))
                }
              />
              <div className="model-image-actions" aria-label="Sắp xếp ảnh mẫu & chi tiết sản phẩm">
                <button
                  className="icon-button"
                  type="button"
                  disabled={imageIndex === 0}
                  onClick={() => onReorderModelImage(product.id, image.id, -1)}
                  aria-label="Đưa ảnh lên trước"
                >
                  <ArrowUp size={13} aria-hidden="true" />
                </button>
                <button
                  className="icon-button"
                  type="button"
                  disabled={imageIndex === product.modelImages.length - 1}
                  onClick={() => onReorderModelImage(product.id, image.id, 1)}
                  aria-label="Đưa ảnh xuống sau"
                >
                  <ArrowDown size={13} aria-hidden="true" />
                </button>
                <button
                  className="icon-button danger model-delete"
                  type="button"
                  onClick={() => onRemoveModelImage(product.id, image.id)}
                  aria-label="Xóa ảnh mẫu & chi tiết sản phẩm"
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
          {pendingPreviews.map((src) => (
            <div className="admin-image-wrap-item is-uploading" key={src} aria-busy="true">
              <UploadingThumb src={src} />
            </div>
          ))}
        </div>
      ) : null}
      <label className="admin-button small full-width file-button">
        <Plus size={16} aria-hidden="true" />
        Thêm ảnh mẫu & chi tiết
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            if (files.length === 0) return;
            trackUpload(files, () => onUploadImages(files, `models/${product.id}`, (urls) => onAddModelImages(product.id, urls)));
            event.target.value = "";
          }}
        />
      </label>
    </section>
  );
}

