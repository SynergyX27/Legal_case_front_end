import {createFileRoute} from "@tanstack/react-router";
import {useMe} from "@/lib/store";
import {CrewOnboardingWeb,ManageOnboarding} from "@/components/taskboard/configurable-onboarding";
export const Route=createFileRoute("/_authenticated/manage-onboarding")({component:Page});
function Page(){const me=useMe();return me?.role==="crew"?<CrewOnboardingWeb/>:<main className="grid gap-4"><header><h1 className="text-2xl font-semibold">Manage Onboarding</h1><p className="text-sm text-muted-foreground">Configure onboarding requirements. Review submissions from the Crew directory.</p></header><ManageOnboarding me={me}/></main>;}
