import { useEffect, useState } from "react";
import { AlertTriangle, BriefcaseBusiness, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

type GroupProfit = {
  id: string;
  name: string;
  memberCount: number;
  costs: { revenue: number; supplies: number; other: number } | null;
  estimated: number | null;
  fuel: number | null;
  margin: number | null;
};
type ProfitabilityReport = { day: string; groups: GroupProfit[] };

const localDate = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const usd = (value: number | null | undefined) =>
  value == null ? "Not configured" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
const fieldInput = "mt-1 block min-h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function OfficeProfitability({ editable }: { editable: boolean }) {
  const [day, setDay] = useState(localDate);
  const [report, setReport] = useState<ProfitabilityReport>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const start = new Date(day + "T00:00:00");
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    const query = new URLSearchParams({ day, start: start.toISOString(), end: end.toISOString() });
    void api<ProfitabilityReport>("/taskboard/field-profitability?" + query)
      .then((result) => { if (active) setReport(result); })
      .catch((reason) => { if (active) setError((reason as Error).message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [day, revision]);

  async function saveCosts(event: React.FormEvent<HTMLFormElement>, group: GroupProfit) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(group.id);
    setSaved("");
    setError("");
    try {
      await api("/taskboard/field-costs/" + encodeURIComponent(group.id), {
        method: "PUT",
        body: {
          day,
          revenue: Number(form.get("revenue")),
          supplies: Number(form.get("supplies")),
          other: Number(form.get("other")),
        },
      });
      setSaved(group.id);
      setRevision((current) => current + 1);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setSaving("");
    }
  }

  const groups = report?.groups ?? [];
  const recorded = groups.filter((group) => group.costs);
  const knownMargin = recorded.filter((group) => group.margin != null);
  const totalRevenue = recorded.reduce((sum, group) => sum + (group.costs?.revenue ?? 0), 0);
  const totalSupplies = recorded.reduce((sum, group) => sum + (group.costs?.supplies ?? 0), 0);
  const totalOther = recorded.reduce((sum, group) => sum + (group.costs?.other ?? 0), 0);
  const totalCrew = recorded.length > 0 && recorded.every((group) => group.estimated != null)
    ? recorded.reduce((sum, group) => sum + (group.estimated ?? 0), 0)
    : null;
  const totalMargin = knownMargin.reduce((sum, group) => sum + (group.margin ?? 0), 0);
  const totalFuel = recorded.length > 0 && recorded.every((group) => group.fuel != null)
    ? recorded.reduce((sum, group) => sum + (group.fuel ?? 0), 0)
    : null;

  return (
    <section className="mb-6 rounded-2xl border bg-card p-5 shadow-sm sm:p-6" aria-label="Daily profitability">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
            <BriefcaseBusiness size={14} /> Office finance
          </p>
          <h2 className="text-xl font-semibold">Daily profitability</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Compare recorded group revenue with estimated crew costs, supplies, and other expenses.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium text-muted-foreground">
            Work date
            <input aria-label="Profitability work date" className={fieldInput + " min-w-40"} type="date" value={day} onChange={(event) => setDay(event.target.value)} />
          </label>
          <Button type="button" variant="outline" size="icon" aria-label="Refresh profitability" onClick={() => setRevision((current) => current + 1)} disabled={loading}>
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </Button>
        </div>
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      {groups.length > 0 && (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Summary label="Recorded revenue" value={recorded.length ? usd(totalRevenue) : "Incomplete"} note={`${recorded.length} of ${groups.length} groups have saved figures`} />
            <Summary label="Estimated crew cost" value={usd(totalCrew)} note="Pay plus mileage reimbursement" />
            <Summary label="Supplies" value={recorded.length ? usd(totalSupplies) : "Incomplete"} note="Entered by the office" />
            <Summary label="Other costs" value={recorded.length ? usd(totalOther) : "Incomplete"} note="Entered by the office" />
            <Summary label="Estimated margin" value={recorded.length && knownMargin.length === recorded.length ? usd(totalMargin) : "Incomplete"} note={`${knownMargin.length} group margins calculated`} positive={knownMargin.length === recorded.length && totalMargin >= 0} negative={knownMargin.length === recorded.length && totalMargin < 0} />
          </div>
          {recorded.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Estimated fuel for groups with saved figures: {usd(totalFuel)}. The margin calculation is revenue − crew cost − supplies − other costs; fuel is shown separately because mileage reimbursement is already counted in crew cost.</p>}
          {groups.length > recorded.length && <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300"><AlertTriangle size={13} /> Some groups still need daily revenue and expense figures. The total is incomplete.</p>}

          <div className="mt-5 space-y-3">
            {groups.map((group) => (
              <article key={group.id} className="rounded-xl border bg-background p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{group.name}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{group.memberCount} crew member{group.memberCount === 1 ? "" : "s"} · {group.costs ? "Daily figures saved" : "Daily figures needed"}</p>
                  </div>
                  <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                    <span><span className="text-muted-foreground">Crew:</span> <strong>{usd(group.estimated)}</strong></span>
                    <span><span className="text-muted-foreground">Fuel est.:</span> <strong>{usd(group.fuel)}</strong></span>
                    <span className={`inline-flex items-center gap-1 font-semibold ${group.margin == null ? "text-muted-foreground" : group.margin >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-destructive"}`}>
                      {group.margin == null ? null : group.margin >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                      Margin {usd(group.margin)}
                    </span>
                  </div>
                </div>
                {editable ? (
                  <form key={group.id + day + revision} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]" onSubmit={(event) => void saveCosts(event, group)}>
                    {([ ["revenue", "Revenue"], ["supplies", "Supplies"], ["other", "Other costs"] ] as const).map(([name, label]) => (
                      <label key={name} className="text-xs font-medium text-muted-foreground">
                        {label} ($)
                        <input name={name} className={fieldInput} type="number" min="0" step="0.01" required defaultValue={group.costs?.[name] ?? ""} placeholder="Enter amount" />
                      </label>
                    ))}
                    <div className="flex items-end"><Button className="w-full" disabled={saving === group.id}>{saving === group.id ? "Saving…" : saved === group.id ? "Saved" : "Save group figures"}</Button></div>
                  </form>
                ) : group.costs ? (
                  <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
                    <span>Revenue: {usd(group.costs.revenue)}</span><span>Supplies: {usd(group.costs.supplies)}</span><span>Other: {usd(group.costs.other)}</span>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </>
      )}
      {!loading && groups.length === 0 && !error && <p className="mt-5 rounded-xl border border-dashed p-6 text-sm text-muted-foreground">Create a crew group to start tracking daily profitability by team.</p>}
      {loading && !report && <p role="status" className="mt-5 text-sm text-muted-foreground">Loading daily group figures…</p>}
          <p className="mt-4 text-xs text-muted-foreground">Planning estimate only. Revenue and operating expenses are entered by the office; crew cost and fuel estimates depend on saved pay and vehicle settings. Crew cost uses each group member’s recorded day totals, so shared members may appear in more than one group estimate.</p>
    </section>
  );
}

function Summary({ label, value, note, positive, negative }: { label: string; value: string; note: string; positive?: boolean; negative?: boolean }) {
  return <article className="rounded-xl border bg-background p-3">
    <p className="text-xs text-muted-foreground">{label}</p>
    <strong className={`mt-1 block text-lg tabular-nums ${positive ? "text-emerald-700 dark:text-emerald-300" : negative ? "text-destructive" : ""}`}>{value}</strong>
    <p className="mt-1 text-[11px] text-muted-foreground">{note}</p>
  </article>;
}
