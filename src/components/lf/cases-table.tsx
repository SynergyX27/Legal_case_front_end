import { CaseAlternateViews, type CaseDisplay } from "./case-alternate-views";
import "@/styles/case-display.css";
import { VisualCollectionLink } from "./visual-collection-link";
import { SingleCaseReport } from "./single-case-report";
import { CaseTeam } from "./case-team";
import { ModernSelect } from "@/components/ui/modern-select";
import { caseAmounts } from "@/lib/case-portfolio";
import { api } from "@/lib/api";
import {isUnavailable,useCrewAvailabilityDays} from "@/components/taskboard/crew-availability";
import { CaseImportDialog } from "./case-import-dialog";
import { CaseMoney, CaseStatusTiles, PortfolioFilters, CaseReportActions } from "./case-portfolio";
import { can, canViewInvoices } from "@/lib/access";
import { CreateCaseButton } from "./create-case-button";
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { caseBilling } from "@/lib/billing";
import { toast } from "sonner";
import {
  Table2, LayoutGrid, List, Columns3,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  FolderOpen,
  Pencil,
  Plus,
  Save,
  Search,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar, PageHeader, StatusBadge } from "./ui-bits";
import {
  useMe,
  useStore,
  useVisibleCases,
  defaultViews,
  uid,
  fmtDate,
  money,
  type SavedView,
} from "@/lib/store";
import { useUI } from "@/lib/ui-store";
import { CASE_TYPES, STATUSES, type CaseStatus } from "@/lib/domain";
import { caseCsv, filterCases, sortCases, type SortKey } from "@/lib/case-management";

const extraColumns = [
  { id: "ref", label: "REF CL#" },
  { id: "refId", label: "REF ID#" },
  { id: "attorney", label: "Attorney" },
  { id: "propertyType", label: "Property type" },
  { id: "unit", label: "Suite / Unit #" },
  { id: "squareFeet", label: "SF" },
  { id: "monthlyRent", label: "Monthly rent" },
  { id: "lastPaymentDate", label: "Last rental payment date" },
  { id: "visRI", label: "VIS - RI" },
  { id: "moneyOwed", label: "Balance owed" },
  { id: "community", label: "Apartment community" },
  { id: "neighborhood", label: "Neighborhood" },
  { id: "plaintiff", label: "Plaintiff" },
  { id: "tenant", label: "Tenant" },
  { id: "address", label: "Address" },
  { id: "county", label: "County" },
  { id: "city", label: "City" },
  { id: "state", label: "State" },
  { id: "zip", label: "Zip" },
  { id: "lastPayment", label: "Last payment" },
  { id: "balance", label: "Invoice balance" },
  { id: "setoutTime", label: "Setout Time" },
  { id: "visLO", label: "VIS - LO" },
  { id: "visTO", label: "VIS - TO" },
  { id: "locs", label: "LOCS" },
  { id: "lbx", label: "LBX" },
  { id: "manager", label: "Assigned manager" },
];
const columns: { id: string; label: string }[] = [
  { id: "number", label: "Case file" },
  { id: "client", label: "Customer / Tenant" },
  { id: "status", label: "Status" },
  { id: "priority", label: "Priority" },
  { id: "serviceDate", label: "Setout Date" },
  { id: "staff", label: "Assigned staff" },
  { id: "invoice", label: "Invoices" },
  ...extraColumns,
];
function Choice({
  label,
  value,
  onChange,
  items,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  items: { id: string; name: string }[];
}) {
  return (
    <Select value={value || "all"} onValueChange={(v) => onChange(v === "all" ? "" : v)}>
      <SelectTrigger aria-label={label} className="w-full sm:w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All {label.toLowerCase()}</SelectItem>
        {items.map((x) => (
          <SelectItem key={x.id} value={x.id}>
            {x.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export function CasesTable() {
  const [display, setDisplay] = useState<CaseDisplay>(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "card" : "table",
  );
  const s = useStore();
  const me = useMe();
  const customer = me?.role === "customer";
  const nav = useNavigate();
  const cases = useVisibleCases();
  const openCase = useUI((u) => u.openCase);
  const [viewId, setViewId] = useState("all");
  const [filters, setFilters] = useState<SavedView["filters"]>(() => defaultViews()[0].filters);
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "number", desc: true });
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [serviceCases, setServiceCases] = useState<string[] | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [viewName, setViewName] = useState("");
  const availableColumns = columns.filter(
    (c) => canViewInvoices(me) || !["invoice", "balance", "lastPayment", "fee"].includes(c.id),
  );
  const visible = (
    s.tablePrefs?.visible?.length ? s.tablePrefs.visible : availableColumns.map((c) => c.id)
  ).filter((id) => availableColumns.some((c) => c.id === id));
  const pageSize = s.tablePrefs?.pageSize ?? 10;
  const rows = sortCases(
    filterCases(cases, filters, s.clients, s.users, me?.id),
    sort.key,
    sort.desc,
    s.clients,
    s.users,
  );
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages - 1);
  const shown = rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const selection = selected.filter((id) => rows.some((c) => c.id === id));
  const updateFilters = (patch: Partial<SavedView["filters"]>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(0);
    setSelected([]);
  };
  const changeView = (id: string) => {
    const view = s.savedViews.find((v) => v.id === id);
    if (view) {
      setViewId(id);
      setFilters({ ...view.filters });
      setPage(0);
      setSelected([]);
    }
  };
  const prefs = (patch: Partial<NonNullable<typeof s.tablePrefs>>) =>
    s.setTablePrefs({
      visible,
      order: columns.map((c) => c.id),
      widths: {},
      pageSize,
      ...s.tablePrefs,
      ...patch,
    });
  const exportRows = () => {
    const blob = new Blob(
      [
        "\uFEFF" +
          caseCsv(
            selection.length ? rows.filter((c) => selection.includes(c.id)) : rows,
            s.clients,
            s.users,
            s.invoices,
            canViewInvoices(me),
          ),
      ],
      { type: "text/csv;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "relmm-cases.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  const bulkUpdate = async (patch: { status?: string; staffId?: string }) => {
    setBulkBusy(true);
    try {
      await api("/cases/bulk", {
        method: "PATCH",
        body: {
          cases: selection.map((id) => ({
            id,
            updatedAt: cases.find((c) => c.id === id)!.updatedAt,
          })),
          patch,
        },
      });
      await s.refresh();
      toast.success("Selected cases updated");
      setSelected([]);
    } catch (e) {
      toast.error((e as Error).message);
      await s.refresh();
    } finally {
      setBulkBusy(false);
    }
  };
  const toggle = (id: string) =>
    setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  return (
    <>
      <PageHeader
        title="Case Files"
        subtitle={`${cases.length} case files in your workspace`}
        actions={
          <>
            <Button variant="outline" onClick={exportRows}>
              <Download />
              Export CSV
            </Button>
            <CaseImportDialog />
            <CreateCaseButton />
          </>
        }
      />
      <CaseStatusTiles
        cases={rows}
        onSelect={(status) => updateFilters({ status: status === "All cases" ? [] : [status] })}
      />
      <CaseMoney cases={rows} />
      <div className="mb-5 flex flex-wrap items-center gap-2" aria-label="Case views">
        <label className="flex items-center gap-2 text-sm">
          Saved view
          <ModernSelect
            className="h-9 rounded-lg border bg-background px-3"
            value={viewId}
            onChange={(e) => changeView(e.target.value)}
          >
            {s.savedViews.map((view) => (
              <option key={view.id} value={view.id}>
                {view.name}
              </option>
            ))}
          </ModernSelect>
        </label>
        {JSON.stringify(filters) !==
          JSON.stringify(s.savedViews.find((v) => v.id === viewId)?.filters) && (
          <span className="self-center px-2 text-xs text-muted-foreground">
            Unsaved filter changes
          </span>
        )}
        <CaseReportActions
          cases={rows}
          filters={filters}
          title={
            Object.entries(filters)
              .filter(([, v]) => (Array.isArray(v) ? v.length : !!v))
              .map(([k, v]) => k + " = " + String(v))
              .join(" · ") || "All accessible cases"
          }
        />
      </div>
      <div className="records-toolbar mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-sm">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            aria-label="Search cases"
            placeholder="Search case files, customers or tenants…"
            className="pl-9"
            value={filters.search}
            onChange={(e) => updateFilters({ search: e.target.value })}
          />
        </div>
        <Button
          variant={showFilters ? "secondary" : "outline"}
          onClick={() => setShowFilters(!showFilters)}
        >
          <Filter />
          Filters
        </Button>
        <Button
          variant="outline"
          title="Save current view"
          aria-label="Save current view"
          onClick={() => setSaveOpen(true)}
        >
          <Save />
          Save filters
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              title="Visible columns"
              aria-label="Visible columns"
            >
              <Settings2 />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {availableColumns.map((c) => (
              <DropdownMenuCheckboxItem
                key={c.id}
                checked={visible.includes(c.id)}
                disabled={c.id === "number"}
                onCheckedChange={(checked) =>
                  prefs({
                    visible: checked ? [...visible, c.id] : visible.filter((x) => x !== c.id),
                  })
                }
              >
                {c.label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {!s.savedViews.find((v) => v.id === viewId)?.builtIn && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Delete saved view"
            onClick={async () => {
              if (!(await s.deleteView(viewId))) return;
              changeView("all");
            }}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {showFilters && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-4">
          <PortfolioFilters cases={cases} filters={filters} onChange={updateFilters} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                Status · {filters.status.length ? filters.status.join(", ") : "All"}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {STATUSES.map((status) => (
                <DropdownMenuCheckboxItem
                  key={status}
                  checked={filters.status.includes(status)}
                  onCheckedChange={(checked) =>
                    updateFilters({
                      status: checked
                        ? [...filters.status, status]
                        : filters.status.filter((x) => x !== status),
                    })
                  }
                >
                  {status}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Choice
            label="Clients"
            value={filters.clientId}
            onChange={(v) => updateFilters({ clientId: v })}
            items={s.clients
              .filter((c) => cases.some((x) => x.clientId === c.id))
              .map((c) => ({ id: c.id, name: c.company }))}
          />
          <Choice
            label="Staff"
            value={filters.staffId}
            onChange={(v) => updateFilters({ staffId: v })}
            items={s.users.filter((u) => u.role === "staff")}
          />
          <Choice
            label="Types"
            value={filters.type}
            onChange={(v) => updateFilters({ type: v })}
            items={CASE_TYPES.map((v) => ({ id: v, name: v }))}
          />
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            From
            <Input
              className="w-36"
              type="date"
              aria-label="Service date from"
              value={filters.dateFrom}
              onChange={(e) => updateFilters({ dateFrom: e.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            To
            <Input
              className="w-36"
              type="date"
              aria-label="Service date to"
              value={filters.dateTo}
              onChange={(e) => updateFilters({ dateTo: e.target.value })}
            />
          </label>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              changeView("all");
            }}
          >
            Clear filters
          </Button>
        </div>
      )}
      {serviceCases && <BulkServiceDialog caseIds={serviceCases} onClose={() => setServiceCases(null)} />}
      {!customer && selection.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-3 bg-accent px-3 py-2 text-sm">
          <span className="font-medium">{selection.length} selected</span>
          {(me?.role === "owner" || (me?.role === "manager" && can(me, "cases.edit"))) && (
            <Button type="button" size="sm" variant="outline" onClick={() => setServiceCases(selection)}>
              Create service assignments
            </Button>
          )}
          <CaseTeam rows={cases.filter((c) => selection.includes(c.id))} />
          <SingleCaseReport rows={cases.filter((c) => selection.includes(c.id))} />
          <Button variant="outline" size="sm" onClick={() => setSelected(rows.map((c) => c.id))}>
            Select all {rows.length} matching cases
          </Button>
          {can(me, "cases.edit") && me?.role === "owner" && (
            <ModernSelect
              aria-label="Assign selected cases to staff"
              className="h-9 rounded-lg border bg-card px-3"
              value=""
              disabled={bulkBusy}
              onChange={(e) => void bulkUpdate({ staffId: e.target.value })}
            >
              <option value="">Change primary staff + manager</option>
              {s.users
                .filter(
                  (u) =>
                    u.role === "staff" &&
                    u.status === "Active" &&
                    (me?.role === "owner" || me?.role === "manager"),
                )
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </ModernSelect>
          )}
          <Select
            disabled={bulkBusy || !can(me, "cases.edit")}
            onValueChange={(v) => void bulkUpdate({ status: v })}
          >
            <SelectTrigger aria-label="Update selected status" className="w-44 bg-card">
              <SelectValue placeholder="Change status" />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((v) => (
                <SelectItem key={v} value={v}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            disabled={!can(me, "cases.delete")}
            variant="ghost"
            size="sm"
            onClick={() => setConfirmDelete(selection)}
          >
            <Trash2 />
            Delete
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Clear selection"
            onClick={() => setSelected([])}
          >
            <X />
          </Button>
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="case-view-switch" role="group" aria-label="Case display view">
          {(
            [
              ["table", "Table"],
              ["card", "Cards"],
              ["list", "List"],
              ["board", "Board"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={display === id}
              onClick={() => setDisplay(id)}
            >
              {id === "table" ? <Table2 className="size-4"/> : id === "card" ? <LayoutGrid className="size-4"/> : id === "list" ? <List className="size-4"/> : <Columns3 className="size-4"/>}{label}
            </button>
          ))}
        </div>
        {display !== "table" && (
          <div className="flex items-center gap-2">
            <ModernSelect
              aria-label="Sort cases"
              value={sort.key}
              onChange={(e) => {
                setSort({ key: e.target.value as SortKey, desc: sort.desc });
                setPage(0);
              }}
            >
              <option value="number">Case number</option>
              <option value="serviceDate">Service date</option>
              <option value="status">Status</option>
              <option value="priority">Priority</option>
            </ModernSelect>
            <Button
              size="sm"
              variant="outline"
              aria-label="Reverse case sort"
              onClick={() => setSort((v) => ({ ...v, desc: !v.desc }))}
            >
              {sort.desc ? <ArrowDown /> : <ArrowUp />}
            </Button>
          </div>
        )}
      </div>
      {display !== "table" && !customer && shown.length > 0 && (
        <div className="mb-3 flex items-center gap-2 text-xs">
          <Checkbox
            aria-label="Select page"
            checked={shown.every((c) => selection.includes(c.id))}
            onCheckedChange={(checked) =>
              setSelected(
                checked
                  ? [...new Set([...selection, ...shown.map((c) => c.id)])]
                  : selection.filter((id) => !shown.some((c) => c.id === id)),
              )
            }
          />
          Select this page
        </div>
      )}
      <div className="case-table overflow-hidden rounded-lg border bg-card">
        {display !== "table" ? (
          <CaseAlternateViews
            view={display}
            rows={shown}
            clients={s.clients}
            users={s.users}
            me={me}
            selected={selection}
            onSelect={(id, checked) =>
              setSelected((v) => (checked ? [...new Set([...v, id])] : v.filter((x) => x !== id)))
            }
            onView={(id) => nav({ to: "/cases/$id", params: { id } })}
            onEdit={openCase}
            onDelete={(id) => setConfirmDelete([id])}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/60">
                <TableHead className="w-10">
                  <Checkbox
                    disabled={customer}
                    aria-label="Select page"
                    checked={shown.length > 0 && shown.every((c) => selection.includes(c.id))}
                    onCheckedChange={(v) =>
                      setSelected(
                        v
                          ? [...new Set([...selected, ...shown.map((c) => c.id)])]
                          : selected.filter((id) => !shown.some((c) => c.id === id)),
                      )
                    }
                  />
                </TableHead>
                {columns
                  .filter((c) => visible.includes(c.id))
                  .map((col) => (
                    <TableHead key={col.id} className="whitespace-nowrap">
                      {col.id === "invoice" || extraColumns.some((x) => x.id === col.id) ? (
                        col.label
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="-ml-3"
                          onClick={() =>
                            setSort({
                              key: col.id as SortKey,
                              desc: sort.key === col.id ? !sort.desc : false,
                            })
                          }
                        >
                          {col.label}
                          {sort.key === col.id &&
                            (sort.desc ? (
                              <ArrowDown className="size-3" />
                            ) : (
                              <ArrowUp className="size-3" />
                            ))}
                        </Button>
                      )}
                    </TableHead>
                  ))}
                <TableHead className="w-20">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((c) => {
                const client = s.clients.find((x) => x.id === c.clientId);
                const staff = s.users.find((x) => x.id === c.staffId);
                return (
                  <TableRow
                    key={c.id}
                    data-state={selection.includes(c.id) ? "selected" : undefined}
                  >
                    <TableCell>
                      <Checkbox
                        disabled={customer}
                        aria-label={`Select ${c.number}`}
                        checked={selection.includes(c.id)}
                        onCheckedChange={() => toggle(c.id)}
                      />
                    </TableCell>
                    {visible.includes("number") && (
                      <TableCell className="min-w-56 max-w-72">
                        <Button
                          variant="link"
                          className="h-auto p-0 text-info"
                          onClick={() => nav({ to: "/cases/$id", params: { id: c.id } })}
                        >
                          {c.number}
                        </Button>
                        <div className="truncate text-xs text-muted-foreground" title={c.title}>
                          {c.title}
                        </div>
                        <div className="mt-1 text-xs">{c.type}</div>
                      </TableCell>
                    )}
                    {visible.includes("client") && (
                      <TableCell className="min-w-48">
                        <div className="text-sm font-medium">
                          {client?.company ?? "Unknown client"}
                        </div>
                        <div className="text-xs text-muted-foreground">{c.residentName}</div>
                      </TableCell>
                    )}
                    {visible.includes("status") && (
                      <TableCell>
                        <StatusBadge value={c.status} />
                      </TableCell>
                    )}
                    {visible.includes("priority") && (
                      <TableCell>
                        <StatusBadge value={c.priority} />
                      </TableCell>
                    )}
                    {visible.includes("serviceDate") && (
                      <TableCell className="whitespace-nowrap">
                        <div>{fmtDate(c.serviceDate)}</div>
                        <div className="text-xs text-muted-foreground">{c.serviceTime}</div>
                      </TableCell>
                    )}
                    {visible.includes("staff") && (
                      <TableCell>
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <Avatar name={staff?.name ?? "Unassigned"} />
                          <span className="text-xs">{staff?.name ?? "Unassigned"}</span>
                        </div>
                      </TableCell>
                    )}
                    {visible.includes("fee") && (
                      <TableCell className="font-medium tabular-nums">{money(c.fee)}</TableCell>
                    )}
                    {visible.includes("invoice") && (
                      <TableCell>
                        <span className="whitespace-nowrap">
                          {
                            s.invoices.filter(
                              (i) => i.caseId === c.id && (!customer || i.status !== "Draft"),
                            ).length
                          }{" "}
                          invoices
                        </span>
                      </TableCell>
                    )}
                    {extraColumns
                      .filter((col) => visible.includes(col.id))
                      .map((col) => {
                        const b = caseBilling(s.invoices, c.id);
                        const value =
                          col.id === "manager"
                            ? s.users.find((u) => u.id === c.managerId)?.name
                            : col.id === "tenant"
                              ? c.residentName
                              : col.id === "address"
                                ? c.residentAddress
                                : col.id === "lastPayment"
                                  ? b.lastPaymentDate
                                    ? `${money(b.lastPayment)} · ${fmtDate(b.lastPaymentDate)}`
                                    : "—"
                                  : col.id === "moneyOwed"
                                    ? money(caseAmounts(c).due)
                                    : col.id === "balance"
                                      ? money(b.balance)
                                      : col.id === "setoutTime"
                                        ? c.serviceTime
                                        : c[col.id as keyof typeof c];
                        return (
                          <TableCell key={col.id} className="min-w-28 whitespace-nowrap">
                            {["visLO", "visTO", "visRI"].includes(col.id) ? (
                              <span className="inline-flex items-center gap-2">
                                <span>
                                  {typeof value === "string" || typeof value === "number"
                                    ? value || "—"
                                    : "—"}
                                </span>
                                <VisualCollectionLink
                                  caseId={c.id}
                                  caseNumber={c.number}
                                  field={col.id}
                                />
                              </span>
                            ) : typeof value === "string" || typeof value === "number" ? (
                              value || "—"
                            ) : (
                              "—"
                            )}
                          </TableCell>
                        );
                      })}
                    <TableCell>
                      <div className="flex">
                        {!customer && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={!can(me, "cases.edit")}
                              title="Edit case"
                              aria-label={`Edit ${c.number}`}
                              onClick={() => openCase(c.id)}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={!can(me, "cases.delete")}
                              title="Delete case"
                              aria-label={`Delete ${c.number}`}
                              onClick={() => setConfirmDelete([c.id])}
                            >
                              <Trash2 className="size-3.5 text-muted-foreground" />
                            </Button>
                          </>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => nav({ to: "/cases/$id", params: { id: c.id } })}
                        >
                          View
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
              {shown.length === 0 && (
                <TableRow>
                  <TableCell colSpan={visible.length + 2} className="h-60 text-center">
                    <FolderOpen className="mx-auto mb-3 size-8 text-muted-foreground" />
                    <div className="font-medium">No matching case files</div>
                    <Button variant="link" onClick={() => changeView("all")}>
                      Clear filters
                    </Button>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground">
          <span>
            {rows.length ? currentPage * pageSize + 1 : 0}–
            {Math.min((currentPage + 1) * pageSize, rows.length)} of {rows.length} cases
          </span>
          <div className="flex items-center gap-2">
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                prefs({ pageSize: Number(v) });
                setPage(0);
              }}
            >
              <SelectTrigger aria-label="Rows per page" className="h-8 w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[10, 20, 50].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n} per page
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous page"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft />
            </Button>
            <span>
              {currentPage + 1} / {pages}
            </span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next page"
              disabled={currentPage + 1 >= pages}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </div>
      <Dialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && !deleteBusy && setConfirmDelete(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Delete {confirmDelete?.length} case file{confirmDelete?.length === 1 ? "" : "s"}?
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            The selected cases and all linked email conversations, messages and email attachments
            will be permanently deleted from relmm. Queued emails will be removed. Emails
            already delivered to external mailboxes cannot be recalled. Cases with invoices or case
            documents cannot be deleted. This cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" disabled={deleteBusy} onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteBusy}
              onClick={async () => {
                if (deleteBusy) return;
                setDeleteBusy(true);
                const failed: string[] = [];
                try {
                  for (const id of confirmDelete ?? [])
                    if (!(await s.deleteCase(id, true))) failed.push(id);
                  setConfirmDelete(failed.length ? failed : null);
                  setSelected(failed);
                  if (!failed.length) toast.success("Cases and linked email conversations deleted");
                } finally {
                  setDeleteBusy(false);
                }
              }}
            >
              {deleteBusy ? "Deleting…" : "Delete cases & emails"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save case view</DialogTitle>
          </DialogHeader>
          <Input
            aria-label="View name"
            placeholder="View name"
            value={viewName}
            onChange={(e) => setViewName(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveOpen(false)}>
              Cancel
            </Button>
            {!s.savedViews.find((v) => v.id === viewId)?.builtIn && (
              <Button
                variant="outline"
                onClick={async () => {
                  const view = s.savedViews.find((v) => v.id === viewId);
                  if (view && (await s.saveView({ ...view, filters: { ...filters } })))
                    setSaveOpen(false);
                }}
              >
                Update saved view
              </Button>
            )}
            <Button
              disabled={!viewName.trim()}
              onClick={async () => {
                const id = uid("view");
                if (!(await s.saveView({ id, name: viewName.trim(), filters: { ...filters } })))
                  return;
                setViewId(id);
                setSaveOpen(false);
                setViewName("");
              }}
            >
              Save view
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

type ServiceSchedule = { date: string; time: string };
type ServiceWorkItemDraft = { id: string; kind: "unit" | "grounds" | "other"; unit: string; description: string; price: string };
type ServiceBatchPreview = {
  cases: { id: string; number: string; address: string; date?: string; time: string; existing: boolean }[];
  crew: { id: string; name: string }[];
};
type ServiceBatchResult = {
  created: number;
  existing: number;
  assignments: { id: string; title: string; number: string; date: string; created: boolean }[];
};

function BulkServiceDialog({ caseIds, onClose }: { caseIds: string[]; onClose: () => void }) {
  const [today] = useState(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  });
  const [preview, setPreview] = useState<ServiceBatchPreview>();
  const [result, setResult] = useState<ServiceBatchResult>();
  const [shared, setShared] = useState(false);
  const [sharedDay,setSharedDay]=useState(today);
  const [overrides, setOverrides] = useState<Record<string, ServiceSchedule>>({});
  const [workItems, setWorkItems] = useState<ServiceWorkItemDraft[]>([]);
  const [crew, setCrew] = useState<string[]>([]);
  const [lead, setLead] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (caseIds.length > 100) {
      setError("Select up to 100 cases at a time.");
      return;
    }
    let active = true;
    api<ServiceBatchPreview>("/taskboard/assignments/from-cases/preview", {
      method: "POST", body: { caseIds, fallbackDate: today },
    }).then(value => {
      if (!active) return;
      if (!Array.isArray(value.cases)) {
        setError("The bulk review requires the latest backend deployment.");
        return;
      }
      setPreview(value);
    }).catch(error => { if (active) setError((error as Error).message); });
    return () => { active = false; };
  }, [caseIds, today]);

  const newCases = preview?.cases.filter(row => !row.existing) ?? [];
  const serviceDays=newCases.map(row=>overrides[row.id]?.date||(shared?sharedDay:row.date)||"");
  const availability=useCrewAvailabilityDays(serviceDays);
  const blockedCrew=crew.filter(id=>availability.rows[id]?.some(isUnavailable));
  const createdIds = result?.assignments.filter(row => row.created).map(row => row.id) ?? [];
  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>{result ? "Service assignment results" : "Review service assignments"}</DialogTitle></DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!preview && !error && <p role="status">Checking selected cases…</p>}
        {result ? (
          <div className="grid gap-4">
            <p role="status">{result.created} created · {result.existing} already on Task Board</p>
            <ul className="divide-y rounded-xl border px-4">
              {result.assignments.map(row => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span><strong>{row.number}</strong> · {row.title}<br />
                    <span className="text-sm text-muted-foreground">{row.date} · {row.created ? "Created" : "Already on Task Board"}</span>
                  </span>
                  <Button variant="outline" size="sm" asChild><a href={"/task-board?assignment=" + encodeURIComponent(row.id)}>Open assignment</a></Button>
                </li>
              ))}
            </ul>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>Done</Button>
              {createdIds.length > 0 && <Button asChild><a href={"/task-board?" + new URLSearchParams({ batch: createdIds.join(",") })}>View created assignments</a></Button>}
            </DialogFooter>
          </div>
        ) : preview && (
          <form className="grid gap-4" onSubmit={async event => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const value = (name: string) => String(fields.get(name) ?? "").trim();
            if (busy || !newCases.length) return;
            setError("");
            if(crew.length&&(!availability.ready||blockedCrew.length)){setError("Check crew availability for every service date before creating assignments.");return;}
            if (!workItems.length || workItems.some(item => !item.description.trim() || !item.price || Number(item.price)<0 || (item.kind==="unit"&&!item.unit.trim()))) {
              setError("Add a description and separate price for each unit, grounds, or other work item.");
              return;
            }
            if (!shared && newCases.some(row => !row.date && !overrides[row.id])) {
              setError("Set a date for every case without a service date.");
              return;
            }
            setBusy(true);
            try {
              setResult(await api<ServiceBatchResult>("/taskboard/assignments/from-cases", {
                method: "POST",
                body: { caseIds, fallbackDate: today, details: {
                  title: value("title"), minutes: Number(value("minutes")), status: value("status"),
                  instructions: value("instructions"), crew, leadId: crew.length ? lead : "",
                  workItems: workItems.map(item=>({id:crypto.randomUUID(),kind:item.kind,unit:item.unit.trim(),description:item.description.trim(),priceCents:Math.round(Number(item.price)*100)})),
                  schedule: shared ? { date: value("date"), time: value("time") } : undefined,
                  overrides: Object.entries(overrides).map(([caseId, schedule]) => ({ caseId, ...schedule })),
                } },
              }));
            } catch (error) {
              setError((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}>
            <p className="text-sm text-muted-foreground">{newCases.length} to create · {preview.cases.length - newCases.length} already on Task Board</p>
            {newCases.length > 0 && <fieldset disabled={busy} className="grid gap-3 rounded-xl border p-4">
              <legend className="px-1 font-medium">Shared service details</legend>
              <label className="grid gap-1">Service title<Input name="title" required maxLength={200} /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">Planned minutes<Input name="minutes" type="number" min={1} max={1440} defaultValue={60} required /></label>
                <label className="grid gap-1">Status
                  <select name="status" className="h-10 rounded-xl border bg-card px-3" defaultValue="Scheduled">
                    {["Scheduled", "In Progress", "Rescheduled", "Cancelled"].map(status => <option key={status}>{status}</option>)}
                  </select>
                </label>
              </div>
              <label className="grid gap-1">Instructions<textarea name="instructions" maxLength={10000} rows={3} className="rounded-xl border bg-card p-3" /></label>
              <fieldset className="grid gap-3 rounded-xl border p-4">
                <legend className="px-1 font-medium">Separately priced work</legend>
                <p className="text-sm text-muted-foreground">Add one line per apartment/unit or grounds item. Each line becomes a separate invoice charge for every new selected case.</p>
                {workItems.map((item,index)=><div key={item.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
                  <label className="grid gap-1">Work area<select className="h-10 rounded-xl border bg-card px-3" value={item.kind} onChange={e=>setWorkItems(rows=>rows.map((row,i)=>i===index?{...row,kind:e.target.value as ServiceWorkItemDraft["kind"]}:row))}><option value="unit">Apartment / unit</option><option value="grounds">Grounds</option><option value="other">Other</option></select></label>
                  {item.kind==="unit"&&<label className="grid gap-1">Unit number<input className="h-10 rounded-xl border bg-card px-3" value={item.unit} onChange={e=>setWorkItems(rows=>rows.map((row,i)=>i===index?{...row,unit:e.target.value}:row))} required /></label>}
                  <label className="grid gap-1">Description<input className="h-10 rounded-xl border bg-card px-3" value={item.description} onChange={e=>setWorkItems(rows=>rows.map((row,i)=>i===index?{...row,description:e.target.value}:row))} required maxLength={500} /></label>
                  <label className="grid gap-1">Price ($)<input className="h-10 rounded-xl border bg-card px-3" type="number" min="0" step="0.01" value={item.price} onChange={e=>setWorkItems(rows=>rows.map((row,i)=>i===index?{...row,price:e.target.value}:row))} required /></label>
                  <Button type="button" size="sm" variant="outline" className="justify-self-start" onClick={()=>setWorkItems(rows=>rows.filter((_,i)=>i!==index))}>Remove line</Button>
                </div>)}
                <Button type="button" variant="outline" className="justify-self-start" disabled={workItems.length>=50} onClick={()=>setWorkItems(rows=>[...rows,{id:crypto.randomUUID(),kind:"unit",unit:"",description:"",price:""}])}>Add unit / work item</Button>
              </fieldset>
              <fieldset className="rounded-xl border p-3">
                <legend className="px-1">Assigned crew</legend>
                <div className="grid max-h-36 gap-2 overflow-auto sm:grid-cols-2">
                  {preview.crew.map(member => <label key={member.id} className="flex items-center gap-2">
                    <input type="checkbox" checked={crew.includes(member.id)} disabled={!crew.includes(member.id)&&(!availability.ready||availability.rows[member.id]?.some(isUnavailable))} onChange={event => {
                      const next = event.target.checked ? [...crew, member.id] : crew.filter(id => id !== member.id);
                      setCrew(next);
                      if (!next.includes(lead)) setLead(next[0] ?? "");
                    }} /><span>{member.name}{availability.rows[member.id]?.some(isUnavailable)&&<small className="block text-destructive">Unavailable on one or more selected dates</small>}</span>
                  </label>)}
                  {!preview.crew.length && <p className="text-sm text-muted-foreground">No active crew available.</p>}
                </div>
                {availability.error&&<p role="alert" className="text-destructive">{availability.error}</p>}
                {!!blockedCrew.length&&<p role="alert" className="text-destructive">Remove unavailable crew or change the service dates.</p>}
                <p className="mt-3 text-xs text-muted-foreground">All seven onsite duties are automatically assigned to the lead for each new service. Reassign individual duties from each assignment's Onsite duties tab.</p>
                {crew.length > 0 && <label className="mt-3 grid gap-1">Crew lead
                  <select value={lead} onChange={event => setLead(event.target.value)} className="h-10 rounded-xl border bg-card px-3">
                    {preview.crew.filter(member => crew.includes(member.id)).map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
                  </select>
                </label>}
              </fieldset>
              <label className="grid gap-1">Schedule
                <select value={shared ? "shared" : "case"} onChange={event => setShared(event.target.value === "shared")} className="h-10 rounded-xl border bg-card px-3">
                  <option value="case">Use each case’s service date</option>
                  <option value="shared">Set one date and time for all</option>
                </select>
              </label>
              {shared && <div className="grid gap-3 sm:grid-cols-2">
                <label>Date<Input name="date" type="date" value={sharedDay} onChange={e=>setSharedDay(e.target.value)} required /></label>
                <label>Time<Input name="time" type="time" defaultValue="09:00" required /></label>
              </div>}
            </fieldset>}
            <fieldset disabled={busy} className="divide-y rounded-xl border px-4">
              <legend className="px-1 font-medium">Selected cases</legend>
              {preview.cases.map(row => {
                const override = overrides[row.id];
                return <div key={row.id} className="grid gap-2 py-3">
                  <strong>{row.number}</strong>
                  <span className="text-sm text-muted-foreground">{row.address || "No address recorded"}</span>
                  {row.existing ? <span className="text-sm">Already on Task Board · will be skipped</span> : <>
                    <span className="text-sm">{shared ? "Uses the batch schedule unless overridden" : row.date ? row.date + " · " + row.time : "No case service date"}</span>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={!!override} onChange={event => {
                        const checked = event.target.checked;
                        setOverrides(previous => {
                          const next = { ...previous };
                          if (checked) next[row.id] = { date: row.date || today, time: row.time };
                          else delete next[row.id];
                          return next;
                        });
                      }} />Set a different date and time
                    </label>
                    {override && <div className="grid gap-3 sm:grid-cols-2">
                      <label>Date<Input type="date" required value={override.date} onChange={event => {
                        const date = event.target.value;
                        setOverrides(previous => ({ ...previous, [row.id]: { ...previous[row.id], date } }));
                      }} /></label>
                      <label>Time<Input type="time" required value={override.time} onChange={event => {
                        const time = event.target.value;
                        setOverrides(previous => ({ ...previous, [row.id]: { ...previous[row.id], time } }));
                      }} /></label>
                    </div>}
                  </>}
                </div>;
              })}
            </fieldset>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={onClose}>{newCases.length ? "Cancel" : "Done"}</Button>
              {newCases.length > 0 && <Button disabled={busy||(crew.length>0&&(!availability.ready||!!blockedCrew.length))}>{busy ? "Creating…" : `Create ${newCases.length} ${newCases.length === 1 ? "assignment" : "assignments"}`}</Button>}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
