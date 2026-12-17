import { useEffect, useMemo, useState } from "react";
import { Download, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/lf/ui-bits";
import { api } from "@/lib/api";
import { buildReports } from "@/lib/reports";
import { reportSections, type ReportSection } from "@/lib/report-sections";
import { money, useMe, useStore, useVisibleCases } from "@/lib/store";
import { ReportCharts } from "@/components/lf/report-charts";

type Person = { id:string; name:string; rank:string|null; assignments:number; completed:number;
  shifts:number; pending:number; approved:number; hours:number; drives:number; drive_minutes:number;
  score?:number|null; status?:string; violations:number; open_violations:number; violation_points:number; adjustment:number };
type Insights = { people:Person[]; profitability:{name:string;days:number;revenue:string|null;supplies:string|null;other:string|null}[]; violations:{category:string|null;count:number}[] };
type Row = (string | number)[];
const dateString = (d:Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const nextDay = (s:string) => { const d=new Date(s+"T12:00:00"); d.setDate(d.getDate()+1); return dateString(d); };
const number = (n:unknown) => Number(n)||0;
const round = (n:unknown) => Math.round(number(n)*10)/10;
const csvCell = (v:string|number) => '"' + String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""') + '"';
function exportCsv(name:string, headers:string[], rows:Row[]) {
  const url=URL.createObjectURL(new Blob(["\uFEFF"+[headers,...rows].map(r=>r.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="relmm-"+name+".csv";a.click();URL.revokeObjectURL(url);
}
function Table({headers,rows}:{headers:string[];rows:Row[]}) {
  const [page,setPage]=useState(1);
  const [query,setQuery]=useState("");
  useEffect(()=>{setPage(1);},[query,rows]);
  const filtered=rows.filter(r=>r.join(" ").toLowerCase().includes(query.toLowerCase().trim()));
  const pages=Math.max(1,Math.ceil(filtered.length/25)), current=Math.min(page,pages);
  return <section className="rounded-2xl border bg-card p-5 shadow-sm">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Report records</h2>
      <input className="rounded-lg border bg-background px-3 py-2 text-sm text-foreground" placeholder="Search records" value={query} onChange={e=>setQuery(e.target.value)} /></div>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-muted-foreground"><tr>{headers.map(h=><th key={h} className="whitespace-nowrap px-3 py-3">{h}</th>)}</tr></thead>
      <tbody className="divide-y">{filtered.slice((current-1)*25,current*25).map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j} className="whitespace-nowrap px-3 py-3">{v}</td>)}</tr>)}</tbody></table></div>
    {!filtered.length && <p className="py-6 text-sm text-muted-foreground">No matching records for this period.</p>}
    <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground"><span>{filtered.length} records · Page {current} of {pages}</span><div className="flex gap-2">
      <Button size="sm" variant="outline" disabled={current<=1} onClick={()=>setPage(current-1)}>Previous</Button>
      <Button size="sm" variant="outline" disabled={current>=pages} onClick={()=>setPage(current+1)}>Next</Button></div></div>
  </section>;
}
export function InsightsPage({section}:{section:ReportSection}) {
  const me=useMe(), s=useStore(), all=useVisibleCases();
  const [start,setStart]=useState(()=>{const d=new Date();d.setDate(d.getDate()-29);return dateString(d);});
  const [through,setThrough]=useState(()=>dateString(new Date()));
  const [field,setField]=useState<Insights>();
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  const [retry,setRetry]=useState(0);
  const fieldAllowed=!!me && ["owner","manager"].includes(me.role);
  const valid=!!start && !!through && through>=start && Date.parse(through)-Date.parse(start)<366*86400000;
  const needsField=["overview","services","crew","violations","attendance","gps","productivity","profitability"].includes(section);
  useEffect(()=>{
    setField(undefined);setError("");
    if(!needsField || !fieldAllowed || !valid){setLoading(false);return;}
    let live=true;setLoading(true);
    void api<Insights>("/taskboard/insights?"+new URLSearchParams({start,end:nextDay(through),section:section==="overview"?"overview":section}))
      .then(v=>{if(live)setField(v);}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setLoading(false);});
    return ()=>{live=false;};
  },[start,through,section,needsField,fieldAllowed,valid,retry]);
  const cases=useMemo(()=>valid?all.filter(c=>c.createdAt.slice(0,10)>=start && c.createdAt.slice(0,10)<=through):[],[all,start,through,valid]);
  const report=useMemo(()=>buildReports(cases,s.invoices,s.users,s.clients),[cases,s.invoices,s.users,s.clients]);
  const people=field?.people??[];
  const total=(key:keyof Person)=>people.reduce((n,p)=>n+number(p[key]),0);
  const groups=new Map<string,number>();
  for(const c of cases){const key=[c.state,c.county,c.city].filter(Boolean).join(" / ")||"Not recorded";groups.set(key,(groups.get(key)||0)+1);}
  let headers:string[]=[], rows:Row[]=[], note="";
  let metrics:[string,string|number][]=[];
  switch(section){
    case "cases":
      headers=["Status","Cases"];rows=report.statuses.map(x=>[x.status,x.count]);metrics=[["Cases created",report.total],["Open",report.open],["Completed",report.completed],["Completion",report.completionRate+"%"]];note="Cases are grouped by creation date.";break;
    case "services":
      headers=["Crew member","Assigned services","Completed"];rows=people.map(p=>[p.name,p.assignments,p.completed]);metrics=[["Assignments",total("assignments")],["Completed",total("completed")]];note="Services scheduled in the selected period. A shared assignment can count for multiple crew members.";break;
    case "crew":
      headers=["Crew member","Standing KPI","Status","Rank","Standing adjustment","Open violations"];rows=people.map(p=>[p.name,p.score==null?"No data":p.score,p.status||"—",p.rank||"Unassigned",round(p.adjustment),p.open_violations]);metrics=[["Crew members",people.length],["Open violations",total("open_violations")]];note="Standing KPI uses the rolling 30-day window and saved adjustments. Daily recovery is applied by the standing workflow in Task Board.";break;
    case "violations":
      headers=["Violation type","Count"];rows=(field?.violations??[]).map(v=>[v.category||"Other",v.count]);metrics=[["Recorded",total("violations")],["Unresolved in period",total("open_violations")]];note="Violations are counted by recorded date.";break;
    case "attendance":
      headers=["Crew member","Shifts","Hours","Pending","Approved"];rows=people.map(p=>[p.name,p.shifts,round(p.hours),p.pending,p.approved]);metrics=[["Shifts",total("shifts")],["Shift hours",round(total("hours"))],["Pending",total("pending")]];note="Shift hours include breaks and are clipped to the selected period.";break;
    case "gps":
      headers=["Crew member","Drives","Drive minutes"];rows=people.map(p=>[p.name,p.drives,round(p.drive_minutes)]);metrics=[["Drives",total("drives")],["Drive minutes",round(total("drive_minutes"))]];note="Drives starting in the selected period. Detailed routes remain in Task Board → Clock.";break;
    case "productivity":
      headers=["Crew member","Assigned","Completed","Shift hours"];rows=people.map(p=>[p.name,p.assignments,p.completed,round(p.hours)]);metrics=[["Assignments",total("assignments")],["Completed",total("completed")],["Shift hours",round(total("hours"))]];note="Assignment counts use scheduled dates and shift hours use clock records.";break;
    case "financial":
      headers=["Invoice status","Invoices","Amount"];rows=report.billing.map(x=>[x.status,x.count,money(x.amount)]);metrics=[["Recorded payments",money(report.paid)],["Outstanding",money(report.outstanding)],["Overdue",money(report.overdue)]];note="Invoices linked to cases created in the selected period. Amounts include tax and use recorded invoice statuses.";break;
    case "profitability":
      headers=["Group","Days entered","Revenue","Supplies","Other costs","Before labor"];rows=(field?.profitability??[]).map(g=>[g.name,g.days,g.days?money(number(g.revenue)):"Not entered",g.days?money(number(g.supplies)):"—",g.days?money(number(g.other)):"—",g.days?money(number(g.revenue)-number(g.supplies)-number(g.other)):"—"]);metrics=[["Groups",rows.length]];note="Recorded daily revenue less supplies and other costs, before labor and travel. For estimated net margin use Task Board → Clock → Group profitability.";break;
    case "customers":
      headers=["Customer","Cases","Completed","Paid","Outstanding"];rows=report.clients.map(c=>[c.name,c.total,c.completed,money(c.paid),money(c.outstanding)]);metrics=[["Customers",report.clients.length],["Cases",report.total]];note="Customer totals for cases created in the selected period.";break;
    case "geography":
      headers=["State / county / city","Cases"];rows=[...groups.entries()].sort((a,b)=>b[1]-a[1]);metrics=[["Locations",groups.size],["Cases",report.total]];note="Locations from cases created in the selected period.";break;
    default:
      headers=["Measure","Value"];metrics=[["Cases",report.total],["Completed cases",report.completed],["Service assignments",total("assignments")],["Recorded payments",money(report.paid)]];
      rows=[["Open cases",report.open],["Pending shifts",total("pending")],["Recorded violations",total("violations")],["Drives",total("drives")],["Outstanding",money(report.outstanding)]];note="Case metrics use creation dates. Field metrics use the selected period.";break;
  }
  const chartData = section==="overview" ? {headers:["Case status","Cases"],rows:report.statuses.map(x=>[x.status,x.count])}
    : section==="financial" ? {headers:["Invoice status","Amount (USD)"],rows:report.billing.map(x=>[x.status,x.amount])}
    : section==="profitability" ? {headers:["Group","Revenue (USD)"],rows:(field?.profitability??[]).filter(x=>x.days>0).map(x=>[x.name,number(x.revenue)])}
    : {headers,rows};
  const title=reportSections.find(([id])=>id===section)?.[1]??"Executive overview";
  const fieldUnavailable=needsField && (!fieldAllowed || !!error || loading || !field);
  return <>
    <PageHeader title={title} subtitle="Explore workspace activity and export the current report." actions={<Button variant="outline" disabled={!valid||fieldUnavailable} onClick={()=>exportCsv(section,headers,rows)}><Download/> Export CSV</Button>} />

    <div className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-4">
      <label className="grid gap-1 text-xs">From<input type="date" value={start} onChange={e=>setStart(e.target.value)} className="rounded-lg border bg-background px-3 py-2 text-sm text-foreground"/></label>
      <label className="grid gap-1 text-xs">Through<input type="date" value={through} onChange={e=>setThrough(e.target.value)} className="rounded-lg border bg-background px-3 py-2 text-sm text-foreground"/></label>
    </div>
    {!valid && <p className="mb-4 text-sm text-destructive">Choose a valid range of up to 366 days.</p>}
    {needsField && !fieldAllowed && <p className="mb-4 text-sm text-muted-foreground">Field reports require office access.</p>}
    {loading && <p className="mb-4 text-sm text-muted-foreground">Loading field records…</p>}
    {error && <div className="mb-4 rounded-xl border p-4 text-sm text-destructive">{error} <Button variant="outline" size="sm" onClick={()=>setRetry(n=>n+1)}>Retry</Button></div>}
    <p className="mb-4 flex items-start gap-2 text-xs text-muted-foreground"><BarChart3 className="size-4 shrink-0"/>{note}</p>
    {valid && !fieldUnavailable && <>
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(([label,value])=><div key={label} className="metric-card"><p className="metric-label">{label}</p><p className="metric-value">{value}</p></div>)}</div>
      <ReportCharts section={section} headers={chartData.headers} rows={chartData.rows} />
      <Table key={section} headers={headers} rows={rows}/>
    </>}
  </>;
}
