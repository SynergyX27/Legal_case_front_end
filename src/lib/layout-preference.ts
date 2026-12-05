import { useSyncExternalStore } from "react";
import { useMe } from "./store";

export type LayoutId = "classic" | "compact" | "top";
export const layouts: { id: LayoutId; name: string; description: string }[] = [
  {
    id: "classic",
    name: "Classic sidebar",
    description: "Full menu labels and familiar navigation. Default layout.",
  },
  {
    id: "compact",
    name: "Compact sidebar",
    description: "A slim icon rail with more room for your work. Expand it anytime.",
  },
  {
    id: "top",
    name: "Top navigation",
    description: "Menu links and grouped dropdowns across the top. Wider pages.",
  },
];
const previews = new Map<string, LayoutId>();
const listeners = new Set<() => void>();
const key = (userId: string) => `legalflow.layout.${userId}`;
const valid = (value: string | null): value is LayoutId =>
  layouts.some((layout) => layout.id === value);
export function savedLayout(userId: string): LayoutId {
  if (!userId) return "classic";
  try {
    const value = localStorage.getItem(key(userId));
    return valid(value) ? value : "classic";
  } catch {
    return "classic";
  }
}
function notify() {
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith("legalflow.layout.")) fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}
export function previewLayout(userId: string, layout: LayoutId) {
  if (!userId) return;
  previews.set(userId, layout);
  notify();
}
export function clearLayoutPreview(userId: string) {
  if (previews.delete(userId)) notify();
}
export function applyLayout(userId: string, layout: LayoutId) {
  if (!userId) return;
  localStorage.setItem(key(userId), layout);
  previews.delete(userId);
  notify();
  window.dispatchEvent(new CustomEvent("legalflow-layout-applied", { detail: userId }));
}
export function useLayoutPreference() {
  const userId = useMe()?.id || "";
  const layout = useSyncExternalStore(
    subscribe,
    () => previews.get(userId) || savedLayout(userId),
    () => "classic" as LayoutId,
  );
  const saved = useSyncExternalStore(
    subscribe,
    () => savedLayout(userId),
    () => "classic" as LayoutId,
  );
  return { layout, saved, userId };
}
