import { useEffect, useState } from "react";
import { AlertTriangle, Check, LoaderCircle } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

type PreviewLine = {
  assignmentId: string;
  workItemId: string;
  service: string;
  date: string;
  area: string;
  description: string;
  priceCents: number;
  beforePhoto: boolean;
  afterPhoto: boolean;
};
type Preview = {
  alreadyInvoiced: boolean;
  invoice?: { id: string; number: string };
  customer?: string;
  caseNumber?: string | null;
  serviceCount: number;
  services: { id: string; title: string; date: string; itemCount: number }[];
  lines: PreviewLine[];
  totalCents: number;
};

const money = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

export function ServiceInvoiceReview({
  assignmentId,
  open,
  onOpenChange,
  onCreated,
}: {
  assignmentId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void | Promise<void>;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !assignmentId) return;
    let active = true;
    setPreview(null);
    setError("");
    setLoading(true);
    api<Preview>(`/taskboard/assignments/${encodeURIComponent(assignmentId)}/service-invoice-preview`)
      .then(data => { if (active) setPreview(data); })
      .catch(e => { if (active) setError((e as Error).message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [assignmentId, open]);

  const missingEvidence = preview?.lines.filter(line => !line.beforePhoto || !line.afterPhoto) ?? [];
  const hasEmptyService = preview?.services.some(service => service.itemCount === 0) ?? false;
  const canCreate = !!preview && !preview.alreadyInvoiced && preview.totalCents > 0 && !missingEvidence.length && !hasEmptyService;
  async function create() {
    if (!canCreate) return;
    setCreating(true);
    setError("");
    try {
      await api(`/taskboard/assignments/${encodeURIComponent(assignmentId)}/service-invoice`, { method: "POST" });
      toast.success("Service invoice created.");
      onOpenChange(false);
      await onCreated();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCreating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={value => !creating && onOpenChange(value)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogTitle>Review service invoice</DialogTitle>
        <DialogDescription>Check the completed services, work item prices, and required photos before creating the invoice.</DialogDescription>
        {loading ? <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin"/>Loading invoice details…</div> : null}
        {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
        {preview && !loading && <div className="space-y-4">
          {preview.alreadyInvoiced ? <div className="rounded-xl border bg-muted/40 p-4 text-sm">This service is already included on invoice <strong>SV-{preview.invoice?.number}</strong>. Refresh the Task Board to open it.</div> : <>
            <div className="rounded-xl border bg-muted/30 p-4 text-sm">
              <div><span className="text-muted-foreground">Bill to </span><strong>{preview.customer}</strong></div>
              <div className="mt-1 text-muted-foreground">{preview.caseNumber ? `Case ${preview.caseNumber}` : "Standalone service"} · {preview.serviceCount} completed {preview.serviceCount === 1 ? "service" : "services"}</div>
            </div>
            <div className="space-y-3">
              {preview.services.map(service => <section key={service.id} className="rounded-xl border p-4">
                <div className="mb-3 flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{service.title}</h3><p className="text-xs text-muted-foreground">{service.date} · {service.itemCount} work {service.itemCount === 1 ? "item" : "items"}</p></div></div>
                {!service.itemCount ? <p className="text-sm text-destructive">Add priced work items to this service before invoicing.</p> : <div className="divide-y">
                  {preview.lines.filter(line => line.assignmentId === service.id).map(line => <div key={line.workItemId} className="grid gap-2 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                    <div><p className="text-sm font-medium">{line.area} · {line.description}</p><div className="mt-1 flex flex-wrap gap-2 text-xs">
                      <span className={line.beforePhoto ? "text-emerald-700" : "text-destructive"}>{line.beforePhoto ? <Check className="mr-1 inline h-3 w-3"/> : <AlertTriangle className="mr-1 inline h-3 w-3"/>}Before photo {line.beforePhoto ? "added" : "missing"}</span>
                      <span className={line.afterPhoto ? "text-emerald-700" : "text-destructive"}>{line.afterPhoto ? <Check className="mr-1 inline h-3 w-3"/> : <AlertTriangle className="mr-1 inline h-3 w-3"/>}After photo {line.afterPhoto ? "added" : "missing"}</span>
                    </div></div>
                    <strong className="text-sm tabular-nums">{money(line.priceCents)}</strong>
                  </div>)}
                </div>}
              </section>)}
            </div>
            <div className="flex items-center justify-between rounded-xl bg-muted/50 p-4"><span className="font-semibold">Invoice total</span><strong className="text-lg tabular-nums">{money(preview.totalCents)}</strong></div>
            {preview.totalCents <= 0 && <p className="rounded-lg border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-900">The total is $0.00. Correct the work item prices before creating this invoice.</p>}
            {!!missingEvidence.length && <p className="rounded-lg border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-900">Add both before and after photos for every work item. Invoice creation stays unavailable until the evidence is complete.</p>}
          </>}
          <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" disabled={creating} onClick={() => onOpenChange(false)}>Cancel</Button>
            {!preview.alreadyInvoiced && <Button type="button" disabled={!canCreate || creating} onClick={create}>{creating ? "Creating invoice…" : "Confirm and create invoice"}</Button>}
          </div>
        </div>}
      </DialogContent>
    </Dialog>
  );
}
