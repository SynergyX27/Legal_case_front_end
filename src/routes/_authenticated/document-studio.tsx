import { createFileRoute } from "@tanstack/react-router";
import { StudioWorkspaces } from "@/components/lf/studio-workspaces";
export const Route = createFileRoute("/_authenticated/document-studio")({
  head: () => ({ meta: [{ title: "Document Studio – relmm" }] }),
  component: StudioWorkspaces,
});
