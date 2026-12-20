import { useEffect, useState } from "react";
import { AlertTriangle, Check, LoaderCircle, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

type Kind = "unit" | "grounds" | "other";
type Line = {
  assignmentId: string; workItemId: string; kind?: Kind; unit?: string;
  area: string; description: string; priceCents: number; beforePhoto: boolean; afterPhoto: boolean;
};
type Service = {
  id: string; title: string; date: string; version: number; itemCount: number;
  charge: { description: string; priceCents: number } | null;
};
type Preview = {
  alreadyInvoiced: boolean; invoice?: { id: string; number: string }; customer?: string;
  caseNumber?: string | null; serviceCount: number; services: Service[]; lines: Line[]; totalCents: number;
};
type NewItem = { id: string; kind: Kind; unit: string; description: string; price: string };
type Draft = { prices: Record<string, string>; additions: NewItem[] };
const money = (c: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(c / 100);
function cents(value: string) {
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const n = Math.round(Number(value) * 100);
  return n <= 100000000 ? n : null;
}
function draftsFor(data: Preview): Record<string, Draft> {
  return Object.fromEntries(data.services.map(s => [s.id, {
    prices: Object.fromEntries(data.lines.filter(l => l.assignmentId === s.id && s.itemCount > 0)
      .map(l => [l.workItemId, (l.priceCents / 100).toFixed(2)])), additions: [],
  }]));
}

export function ServiceInvoiceReview({ assignmentId, open, onOpenChange, onCreated }: {
  assignmentId: string; open: boolean; onOpenChange: (open: boolean) => void; onCreated: () => void | Promise<void>;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const endpoint = (id: string) => `/taskboard/assignments/${encodeURIComponent(id)}`;
  useEffect(() => {
    if (!open || !assignmentId) return;
    let active = true;
    setPreview(null); setError(""); setLoading(true);
    api<Preview>(`${endpoint(assignmentId)}/service-invoice-preview`)
      .then(data => { if (active) { setPreview(data); setDrafts(draftsFor(data)); } })
      .catch(e => { if (active) setError((e as Error).message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [assignmentId, open]);
  function update(id: string, fn: (draft: Draft) => Draft) {
    setDrafts(old => ({ ...old, [id]: fn(old[id]) }));
  }
  function add(id: string) {
    update(id, d => ({ ...d, additions: [...d.additions, {
      id: crypto.randomUUID(), kind: "unit", unit: "", description: "", price: "",
    }] }));
  }
  function edit(id: string, itemId: string, patch: Partial<NewItem>) {
    update(id, d => ({ ...d, additions: d.additions.map(i => i.id === itemId ? { ...i, ...patch } : i) }));
  }
  function dirty(s: Service) {
    const d = drafts[s.id];
    return !!d && (d.additions.length > 0 || (preview?.lines ?? [])
      .filter(l => l.assignmentId === s.id && s.itemCount > 0)
      .some(l => cents(d.prices[l.workItemId] ?? "") !== l.priceCents));
  }
  async function save(s: Service) {
    const d = drafts[s.id];
    const prices = Object.entries(d.prices).map(([id, price]) => ({ id, priceCents: cents(price) }));
    const additions = d.additions.map(i => ({
      id: i.id, kind: i.kind, unit: i.kind === "unit" ? i.unit.trim() : "",
      description: i.description.trim(), priceCents: cents(i.price),
    }));
    if (prices.some(p => p.priceCents === null) || additions.some(i =>
      !i.description || (i.kind === "unit" && !i.unit) || i.priceCents === null)) {
      setError("Enter a description, unit number where required, and a valid price for every item."); return;
    }
    setSaving(s.id); setError("");
    try {
      await api(`${endpoint(s.id)}/service-invoice-pricing`, { method: "POST",
        body: { version: s.version, prices, additions } });
      const fresh = await api<Preview>(`${endpoint(assignmentId)}/service-invoice-preview`);
      setPreview(fresh);
      setDrafts(old => ({ ...old, [s.id]: draftsFor(fresh)[s.id] }));
      toast.success("Work items saved.");
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(null); }
  }
  const unsaved = preview?.services.some(dirty) ?? false;
  const missing = preview?.lines.some(l => !l.beforePhoto || !l.afterPhoto) ?? false;
  const canCreate = !!preview && !preview.alreadyInvoiced && !saving && !unsaved &&
    preview.totalCents > 0 && !missing && preview.services.every(s => s.itemCount > 0 || !!s.charge);
  async function create() {
    if (!canCreate) return;
    setCreating(true); setError("");
    try {
      await api(`${endpoint(assignmentId)}/service-invoice`, { method: "POST" });
      toast.success("Service invoice created."); onOpenChange(false); await onCreated();
    } catch (e) { setError((e as Error).message); }
    finally { setCreating(false); }
  }
  return <Dialog open={open} onOpenChange={v => !creating && !saving && onOpenChange(v)}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
      <DialogTitle>Review service invoice</DialogTitle>
      <DialogDescription>Review prices or add work items before creating the invoice.</DialogDescription>
      {loading && <div className="flex items-center gap-2 py-8"><LoaderCircle className="h-4 w-4 animate-spin"/>Loading…</div>}
      {error && <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
      {preview && (preview.alreadyInvoiced
        ? <p>Already included on invoice {preview.invoice?.number}.</p>
        : <div className="space-y-4">
          <div className="rounded-xl border bg-muted/30 p-4 text-sm"><strong>Bill to {preview.customer}</strong>
            <p className="text-muted-foreground">{preview.caseNumber ? `Case ${preview.caseNumber}` : "Standalone service"} · {preview.serviceCount} completed services</p></div>
          {preview.services.map(s => <section key={s.id} className="space-y-3 rounded-xl border p-4">
            <div><h3 className="font-semibold">{s.title}</h3><p className="text-xs text-muted-foreground">{s.date} · {s.itemCount} work items</p></div>
            {s.charge && !s.itemCount && <p className="text-sm">Existing service charge {money(s.charge.priceCents)}. Adding work items replaces this charge.</p>}
            {preview.lines.filter(l => l.assignmentId === s.id && s.itemCount > 0).map(l => <div key={l.workItemId} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_140px]">
              <div><p className="font-medium">{l.area} · {l.description}</p>
                <p className="mt-1 flex flex-wrap gap-2 text-xs">
                  {[["Before", l.beforePhoto], ["After", l.afterPhoto]].map(([name, ok]) => <span key={String(name)} className={ok ? "text-emerald-700" : "text-destructive"}>
                    {ok ? <Check className="mr-1 inline h-3 w-3"/> : <AlertTriangle className="mr-1 inline h-3 w-3"/>}{name} photo {ok ? "added" : "missing"}</span>)}
                </p>
              </div>
              <label className="text-xs">Price (USD)<Input inputMode="decimal" value={drafts[s.id]?.prices[l.workItemId] ?? ""}
                onChange={e => update(s.id, d => ({ ...d, prices: { ...d.prices, [l.workItemId]: e.target.value } }))}/></label>
            </div>)}
            {drafts[s.id]?.additions.map((i, index) => <div key={i.id} className="space-y-3 rounded-lg border p-3">
              <div className="flex justify-between"><strong>New work item {s.itemCount + index + 1}</strong>
                <Button variant="ghost" size="sm" onClick={() => update(s.id, d => ({ ...d, additions: d.additions.filter(a => a.id !== i.id) }))}>Remove</Button></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm">Type<select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={i.kind}
                  onChange={e => edit(s.id, i.id, { kind: e.target.value as Kind })}>
                  <option value="unit">Apartment / unit</option><option value="grounds">Grounds</option><option value="other">Other</option>
                </select></label>
                {i.kind === "unit" && <label className="text-sm">Unit number<Input maxLength={100} value={i.unit} onChange={e => edit(s.id, i.id, { unit: e.target.value })}/></label>}
                <label className="text-sm">Price (USD)<Input inputMode="decimal" value={i.price} placeholder="0.00" onChange={e => edit(s.id, i.id, { price: e.target.value })}/></label>
              </div>
              <label className="block text-sm">Description<Input maxLength={500} value={i.description} onChange={e => edit(s.id, i.id, { description: e.target.value })}/></label>
            </div>)}
            <div className="flex flex-wrap justify-between gap-2">
              <Button variant="outline" disabled={!!saving || s.itemCount + (drafts[s.id]?.additions.length ?? 0) >= 50} onClick={() => add(s.id)}><Plus size={15}/> Add work item</Button>
              {dirty(s) && <Button disabled={!!saving} onClick={() => save(s)}>{saving === s.id ? "Saving…" : "Save work items"}</Button>}
            </div>
            {!!drafts[s.id]?.additions.length && <p className="text-xs text-muted-foreground">Save new items first, then attach their required before and after photos in the service Evidence tab.</p>}
          </section>)}
          <div className="flex justify-between rounded-xl bg-muted/50 p-4"><strong>Invoice total</strong><strong>{money(preview.totalCents)}</strong></div>
          {unsaved && <p className="text-sm text-muted-foreground">Save work items to update the total.</p>}
          {missing && <p className="text-sm text-amber-700">Add before and after photos for each work item in the service Evidence tab before invoicing.</p>}
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button variant="outline" disabled={creating || !!saving} onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button disabled={!canCreate || creating} onClick={create}>{creating ? "Creating…" : "Confirm and create invoice"}</Button>
          </div>
        </div>)}
    </DialogContent>
  </Dialog>;
}
