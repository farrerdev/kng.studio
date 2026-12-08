import { useCallback, useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type TextareaHTMLAttributes } from "react";
import { GripVertical, Minus, Plus } from "lucide-react";
import { formatMeters, parseDecimal } from "./fabricPlan";

/** Grip to drag a fabric or a product line into another place (arrow keys move it too); the order is what the message prints. */
export function DragHandle({ label, handleProps }: { label: string; handleProps: HTMLAttributes<HTMLElement> }) {
  return (
    <button type="button" className="fabric-drag" aria-label={`Kéo để đổi chỗ ${label} (hoặc phím mũi tên lên/xuống)`} title="Kéo để đổi chỗ" {...handleProps}>
      <GripVertical size={16} aria-hidden="true" />
    </button>
  );
}

/** Textarea that grows with its text (at least `minRows` lines), so a long note is shown whole instead of scrolling. */
export function AutoGrowTextarea({
  minRows = 2,
  className = "",
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string; minRows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    element.style.height = "auto";
    // scrollHeight leaves out the border; add it back so nothing is clipped.
    element.style.height = `${element.scrollHeight + element.offsetHeight - element.clientHeight}px`;
  }, []);

  useLayoutEffect(fit, [props.value, fit]);

  // Lines rewrap when the box changes width (window resized, preview column moves): fit again then.
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      fit();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [fit]);

  return <textarea ref={ref} rows={minRows} className={`fabric-autogrow ${className}`.trim()} {...props} />;
}

/** Text input for numbers: keeps what is typed ("2," or "2.") while the stored value updates on every valid keystroke. */
export function NumberInput({
  id,
  value,
  onCommit,
  label,
  integer = false,
}: {
  id?: string;
  value: number;
  onCommit: (value: number) => void;
  label: string;
  integer?: boolean;
}) {
  const [text, setText] = useState(() => (value ? formatMeters(value) : ""));

  useEffect(() => {
    setText((current) => (parseDecimal(current) === value ? current : value ? formatMeters(value) : ""));
  }, [value]);

  return (
    <input
      id={id}
      type="text"
      inputMode={integer ? "numeric" : "decimal"}
      autoComplete="off"
      aria-label={label}
      placeholder="0"
      value={text}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        const next = event.target.value.replace(integer ? /[^0-9]/g : /[^0-9.,]/g, "");
        setText(next);
        const parsed = parseDecimal(next);
        if (parsed !== null) onCommit(integer ? Math.floor(parsed) : parsed);
      }}
    />
  );
}

/** Compact −/number/+ group; `shortLabel` ("S1") is shown, `sizeLabel` ("Size 1") is read out. */
export function QuantityStepper({
  sizeLabel,
  shortLabel,
  value,
  onChange,
}: {
  sizeLabel: string;
  shortLabel: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="fabric-stepper" role="group" aria-label={sizeLabel}>
      <span aria-hidden="true">{shortLabel}</span>
      <div>
        <button className="icon-button" type="button" aria-label={`Bớt 1 bộ ${sizeLabel}`} disabled={value <= 0} onClick={() => onChange(value - 1)}>
          <Minus size={15} aria-hidden="true" />
        </button>
        <NumberInput integer value={value} onCommit={onChange} label={`Số bộ ${sizeLabel}`} />
        <button className="icon-button" type="button" aria-label={`Thêm 1 bộ ${sizeLabel}`} onClick={() => onChange(value + 1)}>
          <Plus size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
