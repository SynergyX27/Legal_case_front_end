import { createFileRoute } from "@tanstack/react-router";
import { DocumentStudio } from "@/components/lf/document-studio";
export const Route = createFileRoute("/_authenticated/document-studio")({
  head: () => ({ meta: [{ title: "Document Studio – relmm" }] }),
  component: DocumentStudio,
});
