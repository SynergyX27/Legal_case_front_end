import { useEffect, useState } from "react";
import { Check, LayoutDashboard, PanelLeft, PanelTop } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  applyLayout,
  clearLayoutPreview,
  layouts,
  previewLayout,
  useLayoutPreference,
  type LayoutId,
} from "@/lib/layout-preference";

export function LayoutPicker() {
  const { userId, saved, layout } = useLayoutPreference();
  const [draft, setDraft] = useState<LayoutId | null>(null);
  const chosen = draft || saved;
  useEffect(() => {
    setDraft(null);
    return () => clearLayoutPreview(userId);
  }, [userId]);
  function apply(value: LayoutId) {
    try {
      applyLayout(userId, value);
      setDraft(null);
      toast.success(value === "classic" ? "Classic sidebar applied." : "Layout applied.");
    } catch {
      toast.error("Your browser could not save this preference. Allow site storage and try again.");
    }
  }
  return (
    <section className="border-t p-5 sm:p-6" aria-label="Navigation layout">
      <h3 className="font-semibold">Navigation layout</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Choose how you move around LegalFlow. Saved for your account on this browser. Color themes
        stay separate.
      </p>
      <div className="mt-4 grid gap-3 lg:grid-cols-3" role="group" aria-label="Layout options">
        {layouts.map((option) => {
          const Icon =
            option.id === "classic"
              ? LayoutDashboard
              : option.id === "compact"
                ? PanelLeft
                : PanelTop;
          return (
            <button
              type="button"
              key={option.id}
              aria-pressed={chosen === option.id}
              onClick={() => {
                clearLayoutPreview(userId);
                setDraft(option.id);
              }}
              className="layout-choice rounded-xl border bg-card p-3 text-left"
              data-selected={chosen === option.id}
            >
              <div className={`layout-mini layout-mini-${option.id}`} aria-hidden="true">
                <div className="layout-mini-side">
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
                <div className="layout-mini-content">
                  <div className="layout-mini-header" />
                  <div className="layout-mini-tiles">
                    <i />
                    <i />
                    <i />
                  </div>
                  <div className="layout-mini-table" />
                </div>
              </div>
              <span className="mt-3 flex items-center gap-2 text-sm font-semibold">
                <Icon className="size-4" />
                {option.name}
                {saved === option.id && <Check className="ml-auto size-4 text-primary" />}
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {option.description}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground" role="status">
        {layout !== saved
          ? "Preview active — apply to keep this layout, or cancel to return."
          : `Current layout: ${layouts.find((item) => item.id === saved)?.name}.`}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => previewLayout(userId, chosen)}>
          Preview layout
        </Button>
        <Button onClick={() => apply(chosen)}>Apply layout</Button>
        {(draft || layout !== saved) && (
          <Button
            variant="ghost"
            onClick={() => {
              clearLayoutPreview(userId);
              setDraft(null);
            }}
          >
            Cancel layout preview
          </Button>
        )}
        <Button variant="ghost" onClick={() => apply("classic")}>
          Restore default layout
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        On phones, all layouts use the same menu drawer so every permitted section stays within
        reach.
      </p>
    </section>
  );
}
