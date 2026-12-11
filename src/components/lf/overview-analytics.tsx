import { useId, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, ChartNoAxesCombined, Wallet, ArrowUpRight, MapPinned } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Case, Invoice } from "@/lib/domain";
import { overviewCharts } from "@/lib/overview-charts";
import { money, useMe } from "@/lib/store";
import { canViewInvoices } from "@/lib/access";
import "@/styles/overview.css";
const colors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];
const tooltip = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  color: "var(--foreground)",
  borderRadius: 12,
  fontSize: 11,
  boxShadow: "0 12px 28px #00000020",
};
const ticks = { fontSize: 10, fill: "var(--muted-foreground)" };
const US_STATES = [
  ["AL", "Alabama", 4, 7], ["AK", "Alaska", 5, 0], ["AZ", "Arizona", 4, 2], ["AR", "Arkansas", 4, 5],
  ["CA", "California", 3, 1], ["CO", "Colorado", 3, 3], ["CT", "Connecticut", 2, 11], ["DE", "Delaware", 3, 11],
  ["FL", "Florida", 5, 9], ["GA", "Georgia", 4, 8], ["HI", "Hawaii", 5, 1], ["ID", "Idaho", 1, 2],
  ["IL", "Illinois", 2, 6], ["IN", "Indiana", 2, 7], ["IA", "Iowa", 2, 5], ["KS", "Kansas", 3, 4],
  ["KY", "Kentucky", 3, 6], ["LA", "Louisiana", 5, 5], ["ME", "Maine", 0, 12], ["MD", "Maryland", 3, 10],
  ["MA", "Massachusetts", 1, 11], ["MI", "Michigan", 1, 7], ["MN", "Minnesota", 1, 5], ["MS", "Mississippi", 5, 6],
  ["MO", "Missouri", 3, 5], ["MT", "Montana", 0, 3], ["NE", "Nebraska", 2, 4], ["NV", "Nevada", 2, 2],
  ["NH", "New Hampshire", 0, 11], ["NJ", "New Jersey", 2, 10], ["NM", "New Mexico", 4, 3], ["NY", "New York", 1, 10],
  ["NC", "North Carolina", 3, 9], ["ND", "North Dakota", 0, 5], ["OH", "Ohio", 2, 8], ["OK", "Oklahoma", 4, 4],
  ["OR", "Oregon", 1, 1], ["PA", "Pennsylvania", 2, 9], ["RI", "Rhode Island", 2, 12], ["SC", "South Carolina", 4, 9],
  ["SD", "South Dakota", 1, 4], ["TN", "Tennessee", 4, 6], ["TX", "Texas", 5, 3], ["UT", "Utah", 3, 2],
  ["VT", "Vermont", 0, 10], ["VA", "Virginia", 3, 8], ["WA", "Washington", 0, 1], ["WV", "West Virginia", 3, 7],
  ["WI", "Wisconsin", 1, 6], ["WY", "Wyoming", 2, 3],
] as const;
const STATE_ABBREVIATIONS = new Map<string, string>(US_STATES.map(([code, name]) => [code, name]));
function findState(value?: string) {
  const text = value?.trim();
  if (!text) return undefined;
  const upper = text.toUpperCase().replace(/\./g, "").trim();
  if (STATE_ABBREVIATIONS.has(upper)) return upper;
  const full = US_STATES.find(([, name]) => name.toLowerCase() === text.toLowerCase());
  return full?.[0];
}
function stateFromCase(item: Case) {
  const direct = findState(item.state);
  if (direct) return direct;
  const chunks = item.residentAddress.split(/[;,]/).map((part) => part.trim()).filter(Boolean).reverse();
  for (const chunk of chunks) {
    const abbreviation = chunk.match(/^([A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?$/i)?.[1]?.toUpperCase();
    if (abbreviation && STATE_ABBREVIATIONS.has(abbreviation)) return abbreviation;
    const fullName = US_STATES.find(([, name]) => new RegExp(`^${name}(?:\\s+\\d{5}(?:-\\d{4})?)?$`, "i").test(chunk));
    if (fullName) return fullName[0];
  }
  return undefined;
}
export function OverviewAnalytics({ cases, invoices }: { cases: Case[]; invoices: Invoice[] }) {
  const [days, setDays] = useState(28),
    id = useId().replaceAll(":", ""),
    me = useMe();
  const [selectedState, setSelectedState] = useState<string | null>(null);
  const data = useMemo(() => overviewCharts(cases, invoices, days), [cases, invoices, days]);
  const stateCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of cases) {
      const state = stateFromCase(item);
      if (state) counts.set(state, (counts.get(state) || 0) + 1);
    }
    return counts;
  }, [cases]);
  const mappedCases = [...stateCounts.values()].reduce((sum, count) => sum + count, 0);
  const servedStates = [...stateCounts.values()].filter((count) => count > 0).length;
  const rankedStates = US_STATES.map(([code, name]) => ({ code, name, count: stateCounts.get(code) || 0 }))
    .filter((state) => state.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const maxStateCount = Math.max(1, ...rankedStates.map((state) => state.count));
  const topState = rankedStates[0];
  const invoiceAccess = canViewInvoices(me);
  return (
    <div className="overview-analytics">
      <section className="analytics-card state-footprint-card">
        <header className="state-footprint-header">
          <div>
            <p className="analytics-eyebrow"><MapPinned size={14} /> NATIONAL COVERAGE</p>
            <h2>U.S. case footprint</h2>
            <p>Case volume by state, based on the address saved on each case file.</p>
          </div>
          <span className="state-country-pill">United States · {cases.length.toLocaleString()} cases</span>
        </header>
        <div className="state-footprint-content">
          <div className="state-map-wrap" aria-label="United States state case map">
            <div className="state-map-grid">
              {US_STATES.map(([code, name, row, column]) => {
                const count = stateCounts.get(code) || 0;
                const ratio = count ? count / maxStateCount : 0;
                const active = selectedState === code;
                return <button
                  key={code}
                  type="button"
                  className={`state-map-tile${count ? " has-cases" : ""}${active ? " selected" : ""}`}
                  style={{ gridRow: row + 1, gridColumn: column + 1, color: ratio > 0.62 ? "var(--primary-foreground)" : "var(--foreground)", ...(count ? { background: `color-mix(in srgb, var(--primary) ${30 + Math.round(ratio * 60)}%, var(--card))` } : {}) }}
                  aria-pressed={active}
                  aria-label={`${name}: ${count.toLocaleString()} cases`}
                  title={`${name}: ${count.toLocaleString()} ${count === 1 ? "case" : "cases"}`}
                  onClick={() => setSelectedState(active ? null : code)}
                ><b>{code}</b><span>{count.toLocaleString()}</span></button>;
              })}
            </div>
            <div className="state-map-legend"><span>Fewer cases</span><i /><i /><i /><i /><span>More cases</span></div>
          </div>
          <aside className="state-footprint-aside">
            <div className="state-kpis">
              <div><span>Cases mapped</span><strong>{mappedCases.toLocaleString()}</strong></div>
              <div><span>States with cases</span><strong>{servedStates}</strong></div>
            </div>
            <div className="state-ranking-heading">
              <h3>{selectedState ? `${STATE_ABBREVIATIONS.get(selectedState)} cases` : "Top states"}</h3>
              {selectedState && <button type="button" onClick={() => setSelectedState(null)}>Clear</button>}
            </div>
            {selectedState ? <div className="state-selected-summary">
              <span className="state-selected-code">{selectedState}</span>
              <div><strong>{(stateCounts.get(selectedState) || 0).toLocaleString()} cases</strong><span>{STATE_ABBREVIATIONS.get(selectedState)}</span></div>
            </div> : rankedStates.length ? <ol className="state-ranking">
              {rankedStates.slice(0, 6).map((state, index) => <li key={state.code}>
                <button type="button" onClick={() => setSelectedState(state.code)} aria-label={`Show ${state.name}, ${state.count} cases`}>
                  <span className="state-rank-number">{String(index + 1).padStart(2, "0")}</span>
                  <span className="state-rank-name">{state.name}</span>
                  <span className="state-rank-bar"><i style={{ width: `${Math.max(6, state.count / maxStateCount * 100)}%` }} /></span>
                  <strong>{state.count.toLocaleString()}</strong>
                </button>
              </li>)}
            </ol> : <p className="state-empty">No U.S. state could be identified from the case addresses yet.</p>}
            {cases.length > mappedCases && <p className="state-footnote">{(cases.length - mappedCases).toLocaleString()} case{cases.length - mappedCases === 1 ? "" : "s"} without a recognized U.S. state are excluded from this map.</p>}
          </aside>
        </div>
      </section>
      <div className="analytics-main-grid">
        <section className="analytics-card">
          <header>
            <div>
              <p className="analytics-eyebrow">
                <ChartNoAxesCombined size={14} /> CASE INTAKE
              </p>
              <h2>Cases opened</h2>
              <p>New case records over the selected period</p>
            </div>
            <div className="chart-period" role="group" aria-label="Case intake period">
              {[7, 28, 90].map((n) => (
                <button key={n} aria-pressed={days === n} onClick={() => setDays(n)}>
                  {n} days
                </button>
              ))}
            </div>
          </header>
          <div className="analytics-total">
            <strong>{data.intakeTotal.toLocaleString()}</strong>
            <span>created in {days} days</span>
          </div>
          <div
            className="analytics-area"
            role="img"
            aria-label={`${data.intakeTotal} cases created in the last ${days} days`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.intake} margin={{ top: 12, right: 10, bottom: 0, left: -18 }}>
                <defs>
                  <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.015} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 5" />
                <XAxis
                  dataKey="label"
                  tick={ticks}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={42}
                  tickMargin={10}
                />
                <YAxis allowDecimals={false} tick={ticks} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltip} labelStyle={{ color: "var(--foreground)" }} />
                <Area
                  type="monotone"
                  dataKey="count"
                  name="Cases opened"
                  stroke="var(--chart-1)"
                  strokeWidth={2.5}
                  fill={`url(#${id})`}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {!data.intakeTotal && (
            <p className="chart-empty-note">No cases were created during this period.</p>
          )}
          <details className="chart-data">
            <summary>View daily counts</summary>
            <div>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Cases opened</th>
                  </tr>
                </thead>
                <tbody>
                  {data.intake.map((d) => (
                    <tr key={d.date}>
                      <td>{d.date}</td>
                      <td>{d.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
        <section className="analytics-card">
          <header>
            <div>
              <p className="analytics-eyebrow">
                <Activity size={14} /> CURRENT WORKLOAD
              </p>
              <h2>Case distribution</h2>
              <p>All cases you can access</p>
            </div>
          </header>
          <div
            className="analytics-donut"
            role="img"
            aria-label={`${cases.length} cases across five status groups`}
          >
            {cases.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.distribution.filter((x) => x.value > 0)}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="66%"
                    outerRadius="90%"
                    paddingAngle={2}
                    stroke="var(--card)"
                    strokeWidth={3}
                    isAnimationActive={false}
                  >
                    {data.distribution
                      .filter((x) => x.value > 0)
                      .map((x) => (
                        <Cell
                          key={x.name}
                          fill={colors[data.distribution.findIndex((g) => g.name === x.name)]}
                        />
                      ))}
                  </Pie>
                  <Tooltip contentStyle={tooltip} itemStyle={{ color: "var(--foreground)" }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="donut-empty" />
            )}
            <div className="donut-center">
              <strong>{cases.length.toLocaleString()}</strong>
              <span>Total cases</span>
            </div>
          </div>
          <div className="donut-legend">
            {data.distribution.map((d, i) => (
              <div key={d.name}>
                <span className="chart-dot" style={{ background: colors[i] }} />
                <span>{d.name}</span>
                <strong>{d.value}</strong>
              </div>
            ))}
          </div>
          <p className="chart-footnote">
            Other includes rescheduled, skipped, vacated, vacant and cancelled cases.
          </p>
        </section>
      </div>
      <div className={`analytics-bottom-grid ${invoiceAccess ? "" : "single"}`}>
        <section className="analytics-card">
          <header>
            <div>
              <p className="analytics-eyebrow">
                <Activity size={14} /> SERVICE ACTIVITY
              </p>
              <h2>Open and completed</h2>
              <p>Last six weeks, grouped by service date</p>
            </div>
          </header>
          <div className="analytics-bars">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.services}
                barGap={6}
                margin={{ top: 15, right: 0, left: -20, bottom: 0 }}
              >
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 5" />
                <XAxis dataKey="label" tick={ticks} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={ticks} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltip} cursor={{ fill: "var(--muted)" }} />
                <Bar
                  name="Open services"
                  dataKey="Open"
                  fill="var(--chart-1)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={16}
                  isAnimationActive={false}
                />
                <Bar
                  name="Completed services"
                  dataKey="Completed"
                  fill="var(--chart-2)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={16}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-legend">
            <span>
              <i style={{ background: colors[0] }} /> Open services
            </span>
            <span>
              <i style={{ background: colors[1] }} /> Completed
            </span>
          </div>
          <p className="chart-footnote">
            Current case statuses on their service dates; this is not a historical status log.
          </p>
        </section>
        {invoiceAccess && (
          <section className="analytics-card">
            <header>
              <div>
                <p className="analytics-eyebrow">
                  <Wallet size={14} /> BILLING SNAPSHOT
                </p>
                <h2>Paid and outstanding</h2>
                <p>Last six months by invoice date; drafts excluded</p>
              </div>
              <Link to="/invoices" search={{ caseId: undefined }} aria-label="View invoices">
                <ArrowUpRight size={18} />
              </Link>
            </header>
            <div className="billing-mini-stats">
              <div>
                <span>Paid · all dates</span>
                <strong>{money(data.paid)}</strong>
              </div>
              <div>
                <span>Outstanding · all dates</span>
                <strong>{money(data.outstanding)}</strong>
              </div>
            </div>
            <div className="analytics-bars billing">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.months} margin={{ top: 8, right: 0, left: -10, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 5" />
                  <XAxis dataKey="label" tick={ticks} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={ticks}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(n) => (n >= 1000 ? `$${Math.round(n / 1000)}k` : `$${n}`)}
                  />
                  <Tooltip
                    contentStyle={tooltip}
                    formatter={(v: any) => money(Number(v))}
                    cursor={{ fill: "var(--muted)" }}
                  />
                  <Bar
                    dataKey="Paid"
                    stackId="billing"
                    fill="var(--chart-3)"
                    maxBarSize={24}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="Outstanding"
                    stackId="billing"
                    fill="var(--chart-2)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="chart-legend">
              <span>
                <i style={{ background: colors[2] }} /> Paid
              </span>
              <span>
                <i style={{ background: colors[1] }} /> Outstanding
              </span>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
