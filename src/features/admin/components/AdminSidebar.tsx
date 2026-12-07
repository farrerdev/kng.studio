import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export type AdminNavItem<Screen extends string> = {
  screen: Screen;
  label: string;
  icon: ReactNode;
  badge?: number;
  /** Shown in the tab bar too; the rest (less used tools) live only in this menu. */
  main: boolean;
};

type AdminSidebarProps<Screen extends string> = {
  isOpen: boolean;
  items: AdminNavItem<Screen>[];
  activeScreen: Screen;
  isItemDisabled: (screen: Screen) => boolean;
  onNavigate: (screen: Screen) => void;
  onClose: () => void;
};

/** Slide-in menu from the left: every admin screen, main tabs first, then tools such as "Tính vải". */
export function AdminSidebar<Screen extends string>({ isOpen, items, activeScreen, isItemDisabled, onNavigate, onClose }: AdminSidebarProps<Screen>) {
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const returnFocusTo = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLButtonElement>("button[aria-current='page'], .admin-sidebar-item")?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      returnFocusTo?.focus?.();
    };
  }, [isOpen, onClose]);

  const renderItem = (item: AdminNavItem<Screen>) => (
    <button
      key={item.screen}
      className={activeScreen === item.screen ? "admin-sidebar-item active" : "admin-sidebar-item"}
      type="button"
      aria-current={activeScreen === item.screen ? "page" : undefined}
      disabled={isItemDisabled(item.screen)}
      onClick={() => {
        onNavigate(item.screen);
        onClose();
      }}
    >
      {item.icon}
      <span>{item.label}</span>
      {item.badge ? <span className="admin-tab-badge">{item.badge}</span> : null}
    </button>
  );

  const mainItems = items.filter((item) => item.main);
  const toolItems = items.filter((item) => !item.main);

  return (
    <div className={isOpen ? "admin-sidebar-layer open" : "admin-sidebar-layer"} hidden={!isOpen}>
      <button className="admin-sidebar-backdrop" type="button" tabIndex={-1} aria-label="Đóng menu" onClick={onClose} />
      <nav id="admin-sidebar" className="admin-sidebar" ref={panelRef} aria-label="Menu quản trị" role="dialog" aria-modal="true">
        <div className="admin-sidebar-head">
          <strong>Menu</strong>
          <button className="icon-button" type="button" aria-label="Đóng menu" onClick={onClose}>
            <X size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="admin-sidebar-group">{mainItems.map(renderItem)}</div>
        {toolItems.length > 0 ? (
          <div className="admin-sidebar-group">
            <span className="admin-sidebar-label">Công cụ</span>
            {toolItems.map(renderItem)}
          </div>
        ) : null}
      </nav>
    </div>
  );
}
