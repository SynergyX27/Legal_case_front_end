import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

// Retain the last rendered panel only for its exit transition. No business data is persisted.
export function TaskDetailsDock({ open, children, onClose, label = "Task details panel" }: {
  open: boolean;
  children: ReactNode;
  onClose: () => void;
  label?: string;
}) {
  const [present, setPresent] = useState(open);
  const content = useRef(children);
  if (open) content.current = children;
  useEffect(() => {
    if (open) {
      setPresent(true);
      return;
    }
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setPresent(false), reduced ? 0 : 280);
    return () => window.clearTimeout(timer);
  }, [open]);
  if (!open && !present) return null;
  return createPortal(
    <aside className={"tb-shell-detail tb-working-modal tb-pinned-detail " + (open ? "is-open" : "is-closing")}
      aria-label={label} aria-hidden={!open} inert={!open}>
      <button className="tb-detail-clear !z-20" aria-label={"Close " + label.toLowerCase()} onClick={onClose}><X size={18}/></button>
      {content.current}
    </aside>, document.body,
  );
}
