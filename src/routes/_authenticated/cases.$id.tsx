import { VisualCollectionLink } from "@/components/lf/visual-collection-link";
import { RestrictedCaseEdit } from "@/components/lf/restricted-case-edit";
import { FileManager } from "@/components/lf/file-manager";
import { CaseTeam } from "@/components/lf/case-team";
import { useCaseViewLayout } from "@/lib/case-view-layout";
import "@/styles/case-view-layout.css";
import { Download, FileText, ImageIcon, Paperclip } from "lucide-react";
import { WorkspaceAssignment } from "@/components/lf/workspace-assignment";
import { SingleCaseReport } from "@/components/lf/single-case-report";
import { caseAmounts } from "@/lib/case-portfolio";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { PageHeader, StatusBadge } from "@/components/lf/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe, useStore, useVisibleCases, money, fmtDate } from "@/lib/store";
import { caseBilling, totalFor } from "@/lib/billing";
import { can, canViewInvoices } from "@/lib/access";
import { useUI } from "@/lib/ui-store";
export const Route = createFileRoute("/_authenticated/cases/$id")({ component: Page });
function Page() {
  const { id } = Route.useParams(),
    s = useStore(),
    me = useMe(),
    cases = useVisibleCases(),
    ui = useUI();
  const [comment, setComment] = useState("");
  const [viewLayout, setViewLayout] = useCaseViewLayout(me?.id || "guest");
  const c = cases.find((c) => c.id === id);
  if (!c)
    return (
      <PageHeader
        title="Case unavailable"
        subtitle="This case does not exist or is not assigned to you."
      />
    );
  const customer = me?.role === "customer",
    b = caseBilling(s.invoices, id),
    client = s.clients.find((x) => x.id === c.clientId);
  const invoices = s.invoices.filter(
    (i) => (i.caseIds || [i.caseId]).includes(id) && (!customer || i.status !== "Draft"),
  );
  const fields = [
    ["Responsible staff", s.users.find((u) => u.id === c.staffId)?.name],
    ["Responsible manager", s.users.find((u) => u.id === c.managerId)?.name],
    ["REF CL#", c.ref],
    ["REF ID#", c.refId],
    ["Attorney", c.attorney],
    ["Property type", c.propertyType],
    ["Suite / Unit #", c.unit],
    ["SF", c.squareFeet == null ? "" : String(c.squareFeet)],
    ["Monthly rent", c.monthlyRent == null ? "" : money(c.monthlyRent)],
    ["Last rental payment date", c.lastPaymentDate],
    ["VIS - RI", c.visRI],
    ["Original balance", money(c.moneyOwed || 0)],
    ["Paid amount", money(caseAmounts(c).paid)],
    ["Amount cleared", money(caseAmounts(c).cleared)],
    ["Balance owed", money(caseAmounts(c).due)],
    ["Apartment community", c.community],
    ["Neighborhood", c.neighborhood],
    ["Case Number", c.number],
    ["Plaintiff", c.plaintiff],
    ["Tenant", c.residentName],
    ["Address", c.residentAddress],
    ["County", c.county],
    ["City", c.city],
    ["State", c.state],
    ["Zip", c.zip],
    ["Setout Date", fmtDate(c.serviceDate)],
    ["Setout Time", c.serviceTime],
    ["VIS - LO", c.visLO],
    ["VIS - TO", c.visTO],
    ["LOCS", c.locs],
    ["LBX", c.lbx],
  ];
  const detailGroups = [
    {
      title: "Case",
      labels: [
        "REF CL#",
        "REF ID#",
        "Case Number",
        "Case number",
        "Attorney",
        "Plaintiff",
        "Tenant",
        "Responsible staff",
        "Responsible manager",
        "Status",
        "Priority",
        "Description",
      ],
    },
    {
      title: "Property",
      labels: [
        "Property type",
        "Apartment community",
        "Neighborhood",
        "Address",
        "Suite / Unit #",
        "County",
        "City",
        "State",
        "Zip",
        "SF",
      ],
    },
    {
      title: "Financials",
      labels: [
        "Original balance",
        "Paid amount",
        "Amount cleared",
        "Balance owed",
        "Monthly rent",
        "Last rental payment date",
      ],
    },
    {
      title: "Data",
      labels: [
        "Setout Date",
        "Setout Time",
        "Setout date",
        "Setout time",
        "VIS - LO",
        "VIS - TO",
        "VIS - RI",
        "LOCS",
        "LBX",
      ],
    },
  ];
  return (
    <>
      <Link to="/cases" className="mb-4 inline-block text-sm text-info">
        ← Case files
      </Link>
      <PageHeader
        title={c.number}
        subtitle={c.title}
        actions={
          <>
            <RestrictedCaseEdit row={c} />
            <CaseTeam rows={[c]} />
            {(!me?.roleProfile ||
              (can(me, "reports.export") &&
                can(me, "cases.details") &&
                can(me, "cases.financials"))) && <SingleCaseReport row={c} />}
            {can(me, "cases.edit") && (
              <Button variant="outline" onClick={() => ui.openCase(id)}>
                Edit case
              </Button>
            )}
            {can(me, "invoices.create") && (
              <Button onClick={() => ui.openInvoice({ caseId: id })}>Create invoice</Button>
            )}
          </>
        }
      />
      <div className="mb-4">
        <WorkspaceAssignment row={c} />
      </div>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <StatusBadge value={c.status} />
        <StatusBadge value={c.priority} />
        <span className="text-sm text-muted-foreground">
          Customer: {client?.company || client?.name}
        </span>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {(me?.role === "owner" || (me?.role === "manager" && c.managerId === me.id && can(me, "cases.details"))) && (
            <CaseServices key={id} caseId={id} canInvoice={can(me, "invoices.create") && can(me, "cases.edit")} />
          )}
          <section
            className="case-details-panel rounded-xl border bg-card p-6"
            data-view-layout={viewLayout}
          >
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
              <div>
                <h2 className="text-sm font-semibold">View layout</h2>
                <p className="text-xs text-muted-foreground">
                  {viewLayout === "stacked"
                    ? "Sections from top to bottom"
                    : "Case, Property and Financials across; Data below Financials"}
                </p>
              </div>
              <div
                role="radiogroup"
                aria-label="Case view layout"
                className="flex gap-1 rounded-lg bg-muted p-1"
              >
                <Button
                  type="button"
                  role="radio"
                  aria-checked={viewLayout === "stacked"}
                  size="sm"
                  variant={viewLayout === "stacked" ? "default" : "ghost"}
                  onClick={() => setViewLayout("stacked")}
                >
                  Stacked
                </Button>
                <Button
                  type="button"
                  role="radio"
                  aria-checked={viewLayout === "side-by-side"}
                  size="sm"
                  variant={viewLayout === "side-by-side" ? "default" : "ghost"}
                  onClick={() => setViewLayout("side-by-side")}
                >
                  Side-by-side
                </Button>
              </div>
            </div>
            <div className="case-detail-sections">
              {detailGroups.map((group) => (
                <div
                  className="case-detail-section min-w-0"
                  data-section={group.title.toLowerCase()}
                  key={group.title}
                >
                  <h2 className="mb-4 border-b pb-2 font-semibold">{group.title}</h2>
                  <dl className="case-detail-values grid gap-5 sm:grid-cols-3">
                    {fields
                      .filter(([label]) => group.labels.includes(String(label)))
                      .map(([label, value]) => (
                        <div key={label}>
                          <dt className="text-xs text-muted-foreground">{label}</dt>
                          <dd className="mt-1 break-words text-sm font-medium">
                            <span className="inline-flex items-center gap-2">
                              <span>{value || "—"}</span>
                              {String(label).startsWith("VIS - ") && (
                                <VisualCollectionLink
                                  caseId={c.id}
                                  caseNumber={c.number}
                                  field={String(label)}
                                />
                              )}
                            </span>
                          </dd>
                        </div>
                      ))}
                  </dl>
                </div>
              ))}
            </div>
            {c.description && <p className="mt-6 border-t pt-4 text-sm">{c.description}</p>}
          </section>
          {(!me?.roleProfile || can(me, "files.view")) && (
            <section id="case-file-manager" className="rounded-xl border bg-card p-5">
              <FileManager key={c.id} caseId={c.id} />
            </section>
          )}
          {canViewInvoices(me) && (
            <section className="rounded-xl border bg-card p-6">
              <div className="mb-5 flex items-center justify-between">
                <h2 className="font-semibold">
                  Case invoices <span className="text-muted-foreground">({invoices.length})</span>
                </h2>
                <Link to="/invoices" search={{ caseId: id }} className="text-sm text-info">
                  View invoices
                </Link>
              </div>
              <div className="mb-5 grid gap-3 sm:grid-cols-3">
                {[
                  ["Balance owed", money(b.balance)],
                  ["Paid to date", money(b.totalPaid)],
                  [
                    "Last payment",
                    b.lastPaymentDate
                      ? `${money(b.lastPayment)} · ${fmtDate(b.lastPaymentDate)}`
                      : "No payments",
                  ],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-muted/50 p-4">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="mt-2 font-semibold">{value}</p>
                  </div>
                ))}
              </div>
              <p className="mb-4 text-xs text-muted-foreground">
                Invoice balance only; excludes drafts. Tenant rent arrears are not tracked in this
                workspace.
              </p>
              <div className="divide-y">
                {invoices.map((i) => (
                  <Link
                    key={i.id}
                    to="/invoices"
                    search={{ caseId: id }}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-info">{i.number}</p>
                      <p className="text-xs text-muted-foreground">Due {fmtDate(i.dueDate)}</p>
                    </div>
                    <span>{money(totalFor(i))}</span>
                    <StatusBadge value={i.status} />
                  </Link>
                ))}
                {!invoices.length && (
                  <p className="py-6 text-sm text-muted-foreground">
                    No invoices yet for this case.
                  </p>
                )}
              </div>
            </section>
          )}
          {can(me, "cases.edit") && (
            <section className="rounded-xl border bg-card p-6">
              <h2 className="mb-4 font-semibold">Internal notes & comments</h2>
              {c.comments.map((m) => (
                <div key={m.id} className="mb-3 rounded-lg bg-muted/50 p-3 text-sm">
                  <p className="mb-1 text-xs text-muted-foreground">
                    {s.users.find((u) => u.id === m.by)?.name} · {fmtDate(m.at)}
                  </p>
                  {m.text}
                </div>
              ))}
              <form
                className="flex gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (comment.trim()) {
                    if (!(await s.addComment(id, comment.trim()))) return;
                    setComment("");
                  }
                }}
              >
                <Input
                  aria-label="Add internal comment"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Add an internal comment…"
                />
                <Button type="submit">Post</Button>
              </form>
            </section>
          )}
        </div>
        <aside className="space-y-6">
          <section className="rounded-xl border bg-card p-5">
            <h2 className="mb-4 font-semibold">Team Members</h2>
            {[c.managerId, c.staffId, ...(c.teamMemberIds || [])]
              .filter((v, i, a) => v && a.indexOf(v) === i)
              .map((uid) => {
                const u = s.users.find((x) => x.id === uid);
                return (
                  u && (
                    <div key={uid} className="mb-4">
                      <p className="text-sm font-medium">{u.name}</p>
                      <p className="mb-2 text-xs capitalize text-muted-foreground">{u.role}</p>
                      <Button
                        variant="link"
                        className="h-auto p-0 text-xs"
                        disabled={uid === me?.id}
                        onClick={() => ui.openChat(uid)}
                      >
                        Message {u.name.split(" ")[0]}
                      </Button>
                    </div>
                  )
                );
              })}
          </section>
          {can(me, "cases.edit") && (
            <section className="rounded-xl border bg-card p-5">
              <h2 className="mb-4 font-semibold">Activity timeline</h2>
              {s.activities
                .filter((a) => a.caseId === id)
                .slice(0, 12)
                .map((a) => (
                  <div key={a.id} className="mb-4 border-l-2 pl-3">
                    <p className="text-sm">{a.text}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {a.by} · {fmtDate(a.at)}
                    </p>
                  </div>
                ))}
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

type CaseService = {
  evidence?:{kind:string;id:string}[];
  id: string; title: string; date: string; time: string; status: string;
  invoiceId?: string | null; invoiceNumber?: string | null;
};

function CaseServices({ caseId, canInvoice }: { caseId: string; canInvoice: boolean }) {
  const [services, setServices] = useState<CaseService[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const url = "/taskboard/cases/" + encodeURIComponent(caseId) + "/services";
  useEffect(() => {
    let active = true;
    api<CaseService[]>(url).then(rows => {
      if (active) setServices(rows);
    }).catch(error => {
      if (active) setError((error as Error).message);
    });
    return () => { active = false; };
  }, [url]);
  const complete = services?.find(service => service.status === "Completed" && !service.invoiceId);

  return (
    <section className="rounded-xl border bg-card p-5" aria-label="Case service assignments">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Service assignments</h2>
        {canInvoice && complete && (
          <Button type="button" size="sm" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              await api("/taskboard/assignments/" + encodeURIComponent(complete.id) + "/service-invoice", { method: "POST" });
              setServices(await api<CaseService[]>(url));
              toast.success("Service invoice created.");
            } catch (error) {
              toast.error((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}>Create service invoice</Button>
        )}
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> :
        !services ? <p role="status" className="text-sm text-muted-foreground">Loading services…</p> :
        !services.length ? <p className="text-sm text-muted-foreground">No services linked to this case yet.</p> :
        <ul className="divide-y">
          {services.map(service => (
            <li key={service.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <a className="text-sm font-medium text-primary hover:underline" href={"/task-board?assignment=" + encodeURIComponent(service.id)}>{service.title}</a>
                <p className="text-xs text-muted-foreground">{service.date} · {service.time} · {service.status}</p>
              </div>
              {!!service.evidence?.length && <div className="flex flex-wrap gap-3">{service.evidence.map((f,i)=><a key={f.id} href={"/api/taskboard/files/"+encodeURIComponent(f.id)} className="text-xs underline">{f.kind} photo {i+1}</a>)}</div>}
              {service.invoiceId && <a target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline"
                href={"/api/taskboard/service-invoices/" + encodeURIComponent(service.invoiceId) + "/pdf"}>Invoice SV-{service.invoiceNumber}</a>}
            </li>
          ))}
        </ul>}
    </section>
  );
}
