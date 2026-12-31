import { createFileRoute } from "@tanstack/react-router";
import { ConnectPanel } from "@/components/lf/connect-panel";
import { SafetySettingsButton } from "@/components/lf/content-safety";
import { useMe } from "@/lib/store";

export const Route = createFileRoute("/_authenticated/manage-connect")({
  component: ManageConnectPage,
});

function ManageConnectPage() {
  const me = useMe();
  return (
    <main className="flex min-w-0 flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Manage Connect</h1>
          <p className="mt-1 text-sm text-muted-foreground">Communication boards, conversations and announcements.</p>
        </div>
        <SafetySettingsButton />
      </header>
      <div className="flex h-[max(560px,calc(100dvh-220px))] min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border bg-card">
        <ConnectPanel key={me?.id} />
      </div>
    </main>
  );
}
