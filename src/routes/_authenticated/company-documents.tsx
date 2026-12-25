import { createFileRoute, Link } from "@tanstack/react-router";
import { CompanyFileManager } from "@/components/lf/company-file-manager";
import { Button } from "@/components/ui/button";
import { useMe } from "@/lib/store";
import { can } from "@/lib/access";
import { FilePenLine } from "lucide-react";
export const Route = createFileRoute("/_authenticated/company-documents")({
  head: () => ({ meta: [{ title: "Company files – relmm" }] }),
  component: CompanyDocumentsPage,
});
function CompanyDocumentsPage() {
  const me = useMe();
  return <>
    {me?.role === "owner" && can(me, "company.manage") && <div className="flex justify-end px-4 pt-4">
      <Button asChild variant="outline"><Link to="/document-studio"><FilePenLine size={17}/> Open Document Studio</Link></Button>
    </div>}
    <CompanyFileManager/>
  </>;
}
