import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Download, Eye, FileText, Link2, Mail, Search } from "lucide-react";
import { api } from "@/lib/api";
import { useMe } from "@/lib/store";
import { can } from "@/lib/access";
import { PageHeader, StatusBadge } from "@/components/lf/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/service-invoices")({
  validateSearch: (search: Record<string, unknown>): { caseId?: string } => ({ caseId: typeof search["caseId"] === "string" ? search["caseId"] : undefined }),
  head: () => ({ meta: [{ title: "Service invoices – LegalFlow" }] }),
  component: Page,
});

type WorkLine = { service: string; date: string; area: string; description: string; priceCents: number };
type ServiceInvoice = { id: string; number: string; createdAt: string; customer: string; caseNumber: string | null; totalCents: string; status: string; dueDate?: string; email?: string; data: { lines?: WorkLine[]; location?: string; billingAddress?: string } };
const currency = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

function Page() {
  const me = useMe();
  const search = useSearch({ strict: false }) as { caseId?: string };
  const [rows, setRows] = useState<ServiceInvoice[] | null>(null);
  const [summary, setSummary] = useState({count:0,draft:0,awaiting:0,paid:0});
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selected, setSelected] = useState<ServiceInvoice | null>(null);
  const [delivery, setDelivery] = useState<{ row: ServiceInvoice; mode: "invoice" | "payment" } | null>(null);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [busy, setBusy] = useState("");
  const load = () => {
    const params = new URLSearchParams({ page: String(page), pageSize: "50" });
    if (search.caseId) params.set("caseId", search.caseId);
    if (searchQuery.trim()) params.set("search", searchQuery.trim());
    const suffix = `?${params}`;
    setRows(null); setError("");
    const countParams = new URLSearchParams(); if(search.caseId)countParams.set("caseId",search.caseId); if(searchQuery.trim())countParams.set("search",searchQuery.trim());
    return Promise.all([api<ServiceInvoice[]>(`/taskboard/service-invoices${suffix}`), api<{count:number;draft:number;awaiting:number;paid:number}>(`/taskboard/service-invoices/count${countParams.size ? `?${countParams}` : ""}`)])
      .then(([items, result]) => { setRows(items); setSummary(result); })
      .catch((e: Error) => setError(e.message));
  };
  useEffect(() => {
    const timer = window.setTimeout(() => setSearchQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);
  useEffect(() => { if (page !== 1) setPage(1); }, [searchQuery]);
  useEffect(() => { void load(); }, [search.caseId,page,searchQuery]);
  const visible = useMemo(() => rows || [], [rows]);
  const totals = useMemo(() => ({ all: summary.count, draft: summary.draft, due: summary.awaiting, paid: summary.paid }), [summary]);
  async function download(row: ServiceInvoice) {
    setBusy(row.id);
    try {
      const response = await fetch(`/api/taskboard/service-invoices/${encodeURIComponent(row.id)}/pdf`, { credentials: "same-origin" });
      if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.error || "Could not generate the invoice PDF"); }
      const blobUrl = URL.createObjectURL(await response.blob()), a = document.createElement("a");
      a.href = blobUrl; a.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || `service-invoice-${row.number}.pdf`; a.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(""); }
  }
  function openDelivery(row: ServiceInvoice, mode: "invoice" | "payment") {
    setRecipientEmail(row.email || "");
    setDelivery({ row, mode });
  }
  async function deliver(row: ServiceInvoice, mode: "invoice" | "payment", email: string) {
    setBusy(row.id);
    try { await api(`/taskboard/service-invoices/${encodeURIComponent(row.id)}/email`, { method: "POST", body: { mode, recipientEmail: email.trim() } }); toast.success(mode === "invoice" ? "Invoice email queued with the PDF attached" : "Payment link email queued"); setDelivery(null); await load(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(""); }
  }
  async function share(row: ServiceInvoice) {
    setBusy(row.id);
    try { const result = await api<{ url: string }>(`/taskboard/service-invoices/${encodeURIComponent(row.id)}/public-link`, { method: "POST" }); await navigator.clipboard.writeText(result.url); toast.success("Private invoice link copied"); await load(); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(""); }
  }
  if (!can(me, "invoices.view") && !can(me, "invoices.create")) return <PageHeader title="Service invoices" subtitle="Your account does not have service invoice access." />;
  return <>
    <PageHeader title="Service invoices" subtitle="Review, download and deliver invoices created from completed field services." actions={<Button variant="outline" asChild><Link to="/invoices"><ArrowLeft className="mr-2 size-4" />Back to invoices</Link></Button>} />
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[["Service invoices", totals.all], ["Draft", totals.draft], ["Awaiting payment", totals.due], ["Paid", totals.paid]].map(([label, value]) => <div className="rounded-xl border bg-card p-4" key={label}><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{rows ? value : "…"}</p></div>)}
    </div>
    <section className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><div><h2 className="font-semibold">Field service billing</h2><p className="text-sm text-muted-foreground">Separate from standard case invoices</p></div><div className="relative w-full sm:max-w-sm"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><Input className="pl-9" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search invoice, customer or case" aria-label="Search service invoices"/></div></div>
      {error ? <p role="alert" className="p-5 text-sm text-destructive">{error}</p> : !rows ? <p role="status" className="p-5 text-sm text-muted-foreground">Loading service invoices…</p> : visible.length === 0 ? <div className="p-10 text-center"><FileText className="mx-auto mb-3 size-8 text-muted-foreground"/><p className="font-medium">No service invoices found</p><p className="text-sm text-muted-foreground">Completed service invoices will appear here.</p></div> : <div className="divide-y">{visible.map(row => <article key={row.id} className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
        <button className="min-w-0 text-left" onClick={() => setSelected(row)}><span className="flex flex-wrap items-center gap-2"><strong>SV-{row.number}</strong><StatusBadge value={row.status || "Draft"}/></span><span className="mt-1 block truncate text-sm">{row.customer}</span><span className="mt-1 block text-xs text-muted-foreground">{row.caseNumber || "Standalone service"} · Issued {new Date(row.createdAt).toLocaleDateString()}</span></button>
        <div className="flex flex-wrap items-center gap-2"><strong className="mr-2 tabular-nums">{currency(Number(row.totalCents))}</strong><Button size="sm" variant="outline" disabled={busy === row.id} onClick={() => setSelected(row)}><Eye className="mr-1 size-4"/>Preview</Button><Button size="sm" variant="outline" disabled={busy === row.id} onClick={() => void download(row)}><Download className="mr-1 size-4"/>PDF</Button><Button size="sm" variant="outline" disabled={busy === row.id} onClick={() => void share(row)}><Link2 className="mr-1 size-4"/>Copy link</Button><Button size="sm" variant="outline" disabled={busy === row.id} onClick={() => openDelivery(row,"invoice")}><Mail className="mr-1 size-4"/>Email PDF</Button>{row.status !== "Paid" && <Button size="sm" disabled={busy === row.id} onClick={() => openDelivery(row,"payment")}>Send payment link</Button>}</div>
      </article>)}</div>}
      {rows && totals.all > 50 && <div className="flex items-center justify-between border-t p-4 text-sm"><span>Page {page} · showing {visible.length} of {totals.all} service invoices</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(v => v-1)}>Previous</Button><Button size="sm" variant="outline" disabled={page * 50 >= totals.all} onClick={() => setPage(v => v+1)}>Next</Button></div></div>}
    </section>
    <Dialog open={!!selected} onOpenChange={open => !open && setSelected(null)}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>Service invoice SV-{selected?.number} · Preview</DialogTitle></DialogHeader>{selected && <div className="space-y-5"><div className="grid gap-4 rounded-xl bg-muted/30 p-4 sm:grid-cols-2"><div><p className="text-xs uppercase text-muted-foreground">Bill to</p><p className="font-medium">{selected.customer}</p><p className="text-sm">{selected.data.billingAddress}</p><p className="text-sm text-muted-foreground">{selected.email || "No customer email saved"}</p></div><div><p className="text-xs uppercase text-muted-foreground">Invoice details</p><p className="mt-1 text-sm">Status: {selected.status || "Draft"}</p><p className="text-sm">Due date: {selected.dueDate || "—"}</p><p className="text-sm">Case: {selected.caseNumber || "Standalone service"}</p><p className="text-sm">Service location: {selected.data.location || "—"}</p></div></div><div className="overflow-x-auto rounded-xl border"><table className="w-full text-sm"><thead className="bg-muted/40 text-left"><tr><th className="p-3">Service</th><th className="p-3">Work item</th><th className="p-3 text-right">Amount</th></tr></thead><tbody className="divide-y">{(selected.data.lines || []).map((line,n)=><tr key={n}><td className="p-3">{line.service}<span className="block text-xs text-muted-foreground">{line.date}</span></td><td className="p-3">{line.area} · {line.description}</td><td className="p-3 text-right">{currency(Number(line.priceCents))}</td></tr>)}</tbody><tfoot><tr><td className="p-3 font-semibold" colSpan={2}>Total due</td><td className="p-3 text-right font-semibold">{currency(Number(selected.totalCents))}</td></tr></tfoot></table></div><div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => void download(selected)}><Download className="mr-2 size-4"/>Download PDF</Button><Button variant="outline" onClick={() => openDelivery(selected,"invoice")}><Mail className="mr-2 size-4"/>Email invoice</Button>{selected.status !== "Paid" && <Button onClick={() => openDelivery(selected,"payment")}>Send payment request</Button>}</div><p className="text-xs text-muted-foreground">Customers receive a private invoice page with payment status, PDF download and online payment when Stripe is enabled.</p></div>}</DialogContent></Dialog>
    <Dialog open={!!delivery} onOpenChange={open => !open && setDelivery(null)}><DialogContent><DialogHeader><DialogTitle>{delivery?.mode === "payment" ? "Send payment link" : "Email invoice PDF"}</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">For service invoice SV-{delivery?.row.number}, enter the customer email address to receive the {delivery?.mode === "payment" ? "secure payment link" : "invoice PDF and private review link"}.</p><label className="grid gap-2 text-sm font-medium">Customer email<Input type="email" autoComplete="email" placeholder="customer@example.com" value={recipientEmail} onChange={e => setRecipientEmail(e.target.value)} /></label><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDelivery(null)}>Cancel</Button><Button disabled={!delivery || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim()) || busy === delivery.row.id} onClick={() => delivery && void deliver(delivery.row,delivery.mode,recipientEmail)}>{busy && delivery && busy === delivery.row.id ? "Sending…" : delivery?.mode === "payment" ? "Send payment link" : "Email PDF"}</Button></div></DialogContent></Dialog>
  </>;
}
