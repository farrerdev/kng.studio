import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";
import { formatMeters } from "./fabricPlan";
import type { FabricGarmentGroup } from "./FabricRollCard";

type FabricProductPickerProps = {
  garmentGroups: FabricGarmentGroup[];
  hiddenProductIds: Set<string>;
  /** The line's current product ("" when adding a new line). */
  selectedId: string;
  /** Products already on another line of this fabric. */
  usedIds: Set<string>;
  onChoose: (productId: string) => void;
  onClose: () => void;
};

// Search ignores Vietnamese accents: "co sen" finds "Cổ sen".
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

/**
 * Product picker for a fabric line, in the admin's popup style (centred on desktop, a bottom sheet on phones):
 * products grouped by type with their metres per set, a search box, and one tap to pick.
 * Rendered into <body>: the batch detail page keeps a transform from its opening animation, which would
 * otherwise pin this "fixed" popup to the page's scroll position instead of the screen.
 */
export function FabricProductPicker({ garmentGroups, hiddenProductIds, selectedId, usedIds, onChoose, onClose }: FabricProductPickerProps) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Desktop: straight into the search box. Touch: no keyboard popping over the list until they tap search.
  useEffect(() => {
    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    if (isTouch) panelRef.current?.focus({ preventScroll: true });
    else searchRef.current?.focus({ preventScroll: true });
  }, []);

  const groups = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return garmentGroups;
    return garmentGroups
      .map((group) => ({
        ...group,
        garments: group.garments.filter((garment) => {
          const haystack = fold(`${garment.name} ${garment.webTitle} ${group.typeName}`);
          return words.every((word) => haystack.includes(word));
        }),
      }))
      .filter((group) => group.garments.length > 0);
  }, [garmentGroups, query]);

  const firstMatch = groups[0]?.garments[0];

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
    }
  };

  return createPortal(
    <div
      className="admin-pattern-popup fabric-picker"
      role="dialog"
      aria-modal="true"
      aria-label="Chọn sản phẩm"
      onKeyDown={onKeyDown}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={panelRef} className="admin-pattern-popup-panel" tabIndex={-1}>
        <header>
          <strong>Chọn sản phẩm</strong>
          <button className="icon-button" type="button" aria-label="Đóng" onClick={onClose}>
            <X size={17} aria-hidden="true" />
          </button>
        </header>
        <div className="admin-pattern-popup-body">
          <div className="fabric-picker-search">
            <input
              ref={searchRef}
              type="search"
              value={query}
              placeholder="Tìm sản phẩm, vd. cổ sen"
              aria-label="Tìm sản phẩm"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && firstMatch) {
                  event.preventDefault();
                  onChoose(firstMatch.id);
                }
              }}
            />
          </div>
          {groups.length === 0 ? (
            <p className="fabric-muted fabric-picker-empty">{garmentGroups.length === 0 ? "Chưa có sản phẩm nào trong web." : "Không tìm thấy sản phẩm."}</p>
          ) : (
            groups.map((group) => {
              const meters = group.garments[0]?.meters ?? 0;
              return (
                <section key={group.typeId} className="fabric-picker-group" aria-label={group.typeName}>
                  <h4>
                    <span>{group.typeName}</span>
                    <span>{meters > 0 ? `${formatMeters(meters)} m/bộ` : "chưa có m/bộ"}</span>
                  </h4>
                  <ul>
                    {group.garments.map((garment) => {
                      const isSelected = garment.id === selectedId;
                      const notes = [hiddenProductIds.has(garment.id) ? "đang ẩn" : "", usedIds.has(garment.id) && !isSelected ? "đã có trong vải này" : ""].filter(Boolean);
                      return (
                        <li key={garment.id}>
                          <button
                            type="button"
                            className={isSelected ? "fabric-picker-item is-selected" : "fabric-picker-item"}
                            aria-current={isSelected ? "true" : undefined}
                            onClick={() => onChoose(garment.id)}
                          >
                            <span>{garment.name}</span>
                            {notes.length > 0 ? <small>{notes.join(" · ")}</small> : null}
                            {isSelected ? <Check size={16} aria-hidden="true" /> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
