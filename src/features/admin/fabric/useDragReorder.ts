import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";

// Drag-and-drop reordering by a handle, for mouse and touch alike (pointer events, no library).
// Items of one list carry data-reorder="<group>" so the hook can measure them; the grabbed item follows the
// pointer and the item under it is outlined as the drop place. Near the top or bottom edge the page scrolls.
// The handle also moves its item with the arrow keys.

type DragState = { group: string; from: number; over: number };

const EDGE = 64;
const MAX_SCROLL_STEP = 14;

function getScrollParent(element: HTMLElement | null): HTMLElement | null {
  for (let node = element?.parentElement ?? null; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

export function useDragReorder(onMove: (group: string, from: number, to: number) => void) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const session = useRef<{
    state: DragState;
    item: HTMLElement;
    items: HTMLElement[];
    startX: number;
    startY: number;
    x: number;
    y: number;
    scroller: HTMLElement | null;
    startScroll: number;
    frame: number;
  } | null>(null);
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const scrollTop = (scroller: HTMLElement | null) => (scroller ? scroller.scrollTop : window.scrollY);

  const update = () => {
    const current = session.current;
    if (!current) return;
    const { item, items, scroller } = current;

    // Scroll when the pointer sits near the top or bottom of the scrolling area.
    const area = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const step =
      current.y < area.top + EDGE
        ? -Math.ceil(((area.top + EDGE - current.y) / EDGE) * MAX_SCROLL_STEP)
        : current.y > area.bottom - EDGE
          ? Math.ceil(((current.y - (area.bottom - EDGE)) / EDGE) * MAX_SCROLL_STEP)
          : 0;
    if (step) {
      if (scroller) scroller.scrollTop += step;
      else window.scrollBy(0, step);
    }

    const scrolled = scrollTop(scroller) - current.startScroll;
    item.style.transform = `translate(${current.x - current.startX}px, ${current.y - current.startY + scrolled}px)`;

    // Drop place: the item under the pointer takes the grabbed one; between items it stays where it was.
    let over = current.state.from;
    items.forEach((element, index) => {
      if (element === item) return;
      const rect = element.getBoundingClientRect();
      if (current.x >= rect.left && current.x <= rect.right && current.y >= rect.top && current.y <= rect.bottom) over = index;
    });
    if (over !== current.state.over) {
      current.state = { ...current.state, over };
      setDrag(current.state);
    }
    current.frame = requestAnimationFrame(update);
  };

  const finish = (commit: boolean) => {
    const current = session.current;
    if (!current) return;
    cancelAnimationFrame(current.frame);
    current.item.style.transform = "";
    session.current = null;
    setDrag(null);
    const { group, from, over } = current.state;
    if (commit && over !== from) onMoveRef.current(group, from, over);
  };

  useEffect(() => () => finish(false), []);

  const getHandleProps = (group: string, index: number, count: number) => ({
    "data-drag-handle": "",
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0 || session.current) return;
      const item = event.currentTarget.closest<HTMLElement>(`[data-reorder="${group}"]`);
      if (!item) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const items = [...document.querySelectorAll<HTMLElement>(`[data-reorder="${group}"]`)];
      const scroller = getScrollParent(item);
      const state = { group, from: index, over: index };
      session.current = {
        state,
        item,
        items,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX,
        y: event.clientY,
        scroller,
        startScroll: scrollTop(scroller),
        frame: requestAnimationFrame(update),
      };
      setDrag(state);
    },
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
      const current = session.current;
      if (!current) return;
      current.x = event.clientX;
      current.y = event.clientY;
    },
    onPointerUp: () => finish(true),
    onPointerCancel: () => finish(false),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === "Escape" && session.current) return finish(false);
      const step = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
      if (!step || index + step < 0 || index + step >= count) return;
      event.preventDefault();
      onMoveRef.current(group, index, index + step);
    },
  });

  /** Class for an item: being dragged, or the place it would drop. */
  const getItemClass = (group: string, index: number) =>
    drag?.group !== group ? "" : drag.from === index ? " is-dragging" : drag.over === index ? " is-drop-target" : "";

  return { getHandleProps, getItemClass, isDragging: drag !== null };
}
