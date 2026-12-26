import { createContext, useContext, useId, useLayoutEffect, useRef, useCallback, type ReactNode } from "react";
import { useBlocker } from "@tanstack/react-router";

const DraftContext = createContext<(id: string, dirty: boolean | null) => void>(() => {});

export function StudioDraftGuard({ children }: { children: ReactNode }) {
  const drafts = useRef(new Map<string, boolean>());
  const register = useCallback((id: string, dirty: boolean | null) => {
    if (dirty === null) drafts.current.delete(id);
    else drafts.current.set(id, dirty);
  }, []);
  const hasDrafts = () => [...drafts.current.values()].some(Boolean);
  useBlocker({
    shouldBlockFn: () => hasDrafts() && !window.confirm("Leave Document Studio with unsaved changes?"),
    enableBeforeUnload: hasDrafts,
  });
  return <DraftContext.Provider value={register}>{children}</DraftContext.Provider>;
}

export function useStudioDraft(dirty: boolean) {
  const register = useContext(DraftContext);
  const id = useId();
  useLayoutEffect(() => { register(id, dirty); }, [register, id, dirty]);
  useLayoutEffect(() => () => register(id, null), [register, id]);
}
