import {useState} from "react";
import {useOfficeUnread} from "@/components/lf/messenger";
import {OfficeInbox} from "@/components/lf/office-inbox";
import { AssignmentChat } from "@/components/taskboard/assignment-chat";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/lf/ui-bits";
import { useMe } from "@/lib/store";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, MessageSquare } from "lucide-react";

export const Route = createFileRoute("/_authenticated/communications")({
  validateSearch: (search: Record<string, unknown>) => ({
    person: typeof search["person"] === "string" ? search["person"] as string : undefined,
  }),
  component: Page,
});

function Page() {
  const me = useMe();
  const unread=useOfficeUnread();
  const [inbox,setInbox]=useState<"office"|"property">("office");
  const hasOffice=!!me&&["owner","manager"].includes(me.role);
  const navigate = useNavigate();
  const home = me?.role === "crew" ? "/task-board" : "/dashboard";

  return (
    <main className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <header className="z-10 flex min-h-[68px] items-center gap-3 border-b bg-card px-3 sm:px-6">
        <Button type="button" variant="outline" className="h-9 gap-2 rounded-full px-3" onClick={() => navigate({ to: home as "/dashboard" | "/task-board" })}>
          <ArrowLeft className="size-4" />
          <span className="hidden sm:inline">Back to dashboard</span>
          <span className="sm:hidden">Back</span>
        </Button>
        <span className="hidden h-7 w-px bg-border sm:block" />
        <Logo compact />
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-sm font-semibold sm:text-base"><MessageSquare className="size-4 text-primary"/>Messages {unread>0&&<span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{unread}</span>}</h1>
          <p className="hidden text-xs text-muted-foreground sm:block">Conversations with your case team</p>
        </div>
      </header>
      {hasOffice&&<nav aria-label="Message inboxes" className="flex gap-2 border-b bg-card px-4 py-2">
        {(["office","property"] as const).map(tab=><button key={tab} onClick={()=>setInbox(tab)} aria-pressed={inbox===tab} className={`rounded-full px-4 py-2 text-sm font-semibold ${inbox===tab?"bg-primary text-primary-foreground":"text-muted-foreground hover:bg-muted"}`}>{tab==="office"?"Office messages":"Property inbox"}</button>)}
      </nav>}
      {me&&hasOffice&&inbox==="office"&&<OfficeInbox userId={me.id}/>}
      {me && (!hasOffice||inbox==="property") && ["owner", "manager", "crew", "staff"].includes(me.role) ? (
        <AssignmentChat userId={me.id} fullScreen canSend={me.role !== "manager" || !!me.permissions?.["cases.edit"]} />
      ) : !hasOffice ? (
        <div className="m-auto p-8 text-center text-sm text-muted-foreground">Messages are not available for this account.</div>
      ) : null}
    </main>
  );
}
