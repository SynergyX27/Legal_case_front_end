import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { can } from "./access";
import type { User } from "./domain";

export type OnboardingInboxMember = {
  member: string;
  name: string;
  email: string;
  color: string;
  approved: number;
  total: number;
  submitted: number;
  submission_status: "Draft" | "Submitted" | "Changes requested" | "Approved";
};
export const onboardingInboxChanged = "relmm-onboarding-inbox-changed";
export const canReviewOnboarding = (me: User | null | undefined) =>
  !!me &&
  ["owner", "manager"].includes(me.role) &&
  (can(me, "onboarding.review") || can(me, "onboarding.approve"));

export function useOnboardingInbox(me: User | null | undefined) {
  const id = canReviewOnboarding(me) ? me?.id : undefined;
  const [snapshot, setSnapshot] = useState<{ id: string; members: OnboardingInboxMember[] }>();
  const [failure, setFailure] = useState<{ id: string; message: string }>();
  const refreshRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    if (!id) return;
    let alive = true,
      generation = 0;
    const refresh = async () => {
      const request = ++generation;
      try {
        const members = await api<OnboardingInboxMember[]>("/onboarding/v2/office");
        if (alive && request === generation) {
          setSnapshot({ id, members });
          setFailure(undefined);
        }
      } catch (e) {
        if (alive && request === generation) setFailure({ id, message: (e as Error).message });
      }
    };
    refreshRef.current = refresh;
    void refresh();
    const onFocus = () => {
      if (document.visibilityState !== "hidden") void refresh();
    };
    const onChange = () => {
      void refresh();
    };
    const timer = window.setInterval(onFocus, 15000);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener(onboardingInboxChanged, onChange);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener(onboardingInboxChanged, onChange);
      refreshRef.current = async () => {};
    };
  }, [id]);
  const refresh = useCallback(() => refreshRef.current(), []);
  const members = id && snapshot?.id === id ? snapshot.members : [];
  return {
    members,
    pending: members.reduce((n, m) => n + m.submitted, 0),
    loading: !!id && snapshot?.id !== id && failure?.id !== id,
    error: id && failure?.id === id ? failure.message : "",
    refresh,
  };
}
