import {TermsHost} from "@/components/lf/content-safety";
import {WorkAccessGate} from "@/components/taskboard/work-access-gate";
import { PaymentMode } from "@/components/lf/payment-mode";
import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppShell } from "@/components/lf/app-shell";
import { Logo } from "@/components/lf/ui-bits";
import { can } from "@/lib/access";
import { useStore, useMe, canAccess } from "@/lib/store";
import { useStoreHydrated } from "@/lib/use-hydrated-store";

export const Route = createFileRoute("/_authenticated")({
  component: AuthLayout,
});

function AuthLayout() {
  const ready = useStoreHydrated();
  const session = useStore((s) => s.sessionUserId);
  const nav = useNavigate();
  const me = useMe();
  const section = useRouterState({ select: (s) => s.location.pathname.split("/")[1] });
  useEffect(() => {
    if (ready && (!session || me?.status !== "Active")) nav({ to: "/" });
  }, [ready, session, me?.status, nav]);
  useEffect(()=>{if(ready && me?.role === "crew" && section !== "task-board" && section !== "communications" && section !== "manage-connect" && section !== "manage-onboarding" && section !== "settings" && section !== "signing-requests") nav({to:"/task-board" as any});},[ready,me?.role,section,nav]);
  if (!ready || !session || me?.status !== "Active") {
    return (
      <div className="grid min-h-dvh place-items-center bg-background px-6">
        <div role="status" className="flex flex-col items-center gap-4 text-center">
          <div className="relative grid size-20 place-items-center" aria-hidden="true">
            <div className="absolute inset-0 rounded-full border-2 border-primary/15" />
            <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-primary border-r-primary/50 motion-safe:animate-spin" />
            <Logo compact />
          </div>
          <p className="text-sm font-medium text-muted-foreground">Loading relmm…</p>
        </div>
      </div>
    );
  }
  const content = (section === "signing-requests" ? true : section === "document-studio" ? (me?.role==="customer" || can(me, "document_studio.manage")) : section === "availability-requests" ? ["owner","manager"].includes(me.role) : section === "security" ? (me.role === "manager" || me.role === "owner" && (!me.roleProfile || me.roleProfile === "super_admin")) : me.role==="crew" && section==="settings" || canAccess(me, section === "ai-insights" ? "ai" : section === "crew-performance" ? "task-board" : section)) ? (
    <Outlet />
  ) : (
    <p className="rounded-lg border bg-card p-8">
      This section is not available for your role.
    </p>
  );
  const gated = me.role==="crew" && section !== "signing-requests" && section !== "manage-onboarding" && section !== "communications" ? <WorkAccessGate>{content}</WorkAccessGate> : content;
  if (section === "communications") {
    return <div className="h-dvh min-h-0 overflow-hidden bg-background"><TermsHost key={me.id}/>{gated}</div>;
  }
  return (
    <AppShell>
      <TermsHost key={me.id}/>
      {me.role !== "crew" && <PaymentMode />}
      {gated}
    </AppShell>
  );
}
