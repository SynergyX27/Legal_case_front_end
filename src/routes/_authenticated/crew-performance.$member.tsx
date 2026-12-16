import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {useMe} from "@/lib/store";
import {CrewStandingPanel,useCrewStanding,metricLabels} from "@/components/taskboard/crew-standing";
import {Button} from "@/components/ui/button";

export const Route=createFileRoute("/_authenticated/crew-performance/$member")({component:PerformancePage});
type Kind="assignments"|"history"|"violations"|"attendance";
type Row={id:string;title?:string;date?:string;status?:string;address?:string;number?:string;kind?:string;amount?:string;category?:string;reason?:string;actor?:string;created_at?:string;resolved_at?:string;started_at?:string;ended_at?:string};
type Result={rows:Row[];total:number;page:number;limit:number};
const tabs=["Overview","Assignments","KPI history","Violations","Attendance","Settings"] as const;
type Tab=typeof tabs[number];
const kinds:Partial<Record<Tab,Kind>>={"Assignments":"assignments","KPI history":"history","Violations":"violations","Attendance":"attendance"};
function date(value?:string){return value?new Date(value.length===10?value+"T12:00:00":value).toLocaleString():"—";}
function PerformancePage(){
 const {member}=Route.useParams();
 const me=useMe();
 const [tab,setTab]=useState<Tab>("Overview");
 const {data,error}=useCrewStanding(member);
 const [name,setName]=useState("");
 useEffect(()=>{let alive=true;void api<{name:string}>("/taskboard/performance/"+encodeURIComponent(member)+"/profile").then(r=>{if(alive)setName(r.name||"");}).catch(()=>{});return()=>{alive=false;};},[member]);
 if(!me||!["owner","manager"].includes(me.role))return <p>Management access required.</p>;
 return <main className="mx-auto grid max-w-7xl gap-6 pb-12">
  <Link to="/task-board" className="text-sm text-primary hover:underline">← Back to Task Board</Link>
  <header className="rounded-2xl border bg-card p-6"><p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Crew management</p><h1 className="mt-2 text-3xl font-semibold">{name||"Crew member"} · Performance</h1><p className="mt-2 text-sm text-muted-foreground">Review standing, assignments, attendance and management decisions.</p></header>
  <nav className="flex flex-wrap gap-2" aria-label="Performance sections">{tabs.map(t=><Button key={t} variant={t===tab?"default":"outline"} onClick={()=>setTab(t)} aria-pressed={t===tab}>{t}</Button>)}</nav>
  {tab==="Overview"&&<section className="grid gap-5">
   {error?<p role="alert">{error}</p>:!data?<p>Loading standing…</p>:<>
    <div className="grid gap-4 sm:grid-cols-3">{[["Standing KPI",data.score==null?"—":data.score+"%"],["Status",data.status],["Rank",data.rank||"Unassigned"]].map(([label,value])=><div className="rounded-xl border bg-card p-5" key={label}><p className="text-sm text-muted-foreground">{label}</p><strong className="text-2xl">{value}</strong></div>)}</div>
    <div className="grid gap-3 rounded-xl border bg-card p-5"><h2 className="font-semibold">KPI breakdown · last 30 days</h2>{Object.entries(metricLabels).map(([key,label])=><div key={key} className="flex justify-between gap-3 border-b py-2 text-sm"><span>{label}</span><strong>{typeof data.metrics?.[key]==="number"?data.metrics[key]+"%":"—"}</strong></div>)}<p className="text-sm text-muted-foreground">Base KPI {data.baseScore??"—"} · Standing adjustment {data.adjustment} points</p></div>
   </>}
  </section>}
  {kinds[tab]&&<Records key={member+tab} member={member} kind={kinds[tab]!}/>}
  {tab==="Settings"&&<CrewStandingPanel key={member} member={member}/>}
  {tab==="Violations"&&<div className="rounded-xl border p-4"><p className="mb-3 text-sm">Record a violation or clear a restriction in the existing profile controls.</p><CrewStandingPanel key={member} member={member}/></div>}
 </main>;
}
function Records({member,kind}:{member:string;kind:Kind}){
 const [search,setSearch]=useState(""),[status,setStatus]=useState(""),[start,setStart]=useState(""),[end,setEnd]=useState(""),[page,setPage]=useState(1);
 const [result,setResult]=useState<Result>(),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 useEffect(()=>{
  let alive=true;setLoading(true);setError("");
  const timer=window.setTimeout(()=>{
   const params=new URLSearchParams({page:String(page),limit:"25",search,status});
   if(start)params.set("start",start);if(end)params.set("end",end);
   void api<Result>("/taskboard/standing/"+encodeURIComponent(member)+"/records/"+kind+"?"+params).then(r=>{if(alive)setResult(r);}).catch(e=>{if(alive)setError(e.message);}).finally(()=>{if(alive)setLoading(false);});
  },250);
  return()=>{alive=false;clearTimeout(timer);};
 },[member,kind,page,search,status,start,end]);
 const options=kind==="assignments"?["Scheduled","In Progress","Completed","Rescheduled","Cancelled"]:kind==="attendance"?["Running","Pending","Approved"]:kind==="history"?["adjustment","recovery","violation","resolved","settings","notice"]:[];
 return <section className="grid gap-4 rounded-xl border bg-card p-5">
  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
   <label className="grid gap-1 text-sm">Search<input className="rounded-md border bg-background p-2" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Search records"/></label>
   {options.length>0&&<label className="grid gap-1 text-sm">Status / type<select className="rounded-md border bg-background p-2" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}><option value="">All</option>{options.map(x=><option key={x}>{x}</option>)}</select></label>}
   <label className="grid gap-1 text-sm">From<input type="date" className="rounded-md border bg-background p-2" value={start} onChange={e=>{setStart(e.target.value);setPage(1);}}/></label>
   <label className="grid gap-1 text-sm">Through<input type="date" className="rounded-md border bg-background p-2" value={end} onChange={e=>{setEnd(e.target.value);setPage(1);}}/></label>
  </div>
  {loading?<p>Loading records…</p>:error?<p role="alert">{error}</p>:!result?.rows.length?<p>No matching records.</p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-muted-foreground"><th className="p-3">Record</th><th className="p-3">Date</th><th className="p-3">Details</th></tr></thead><tbody>{result.rows.map(r=><tr className="border-b" key={r.id}><td className="p-3 font-medium">{r.title||r.category||r.kind||"Day attendance"}{r.number&&<p>{r.number}</p>}</td><td className="p-3">{date(r.date||r.created_at||r.started_at)}</td><td className="p-3">{[r.status,r.reason].filter(Boolean).join(" · ")}{r.amount!=null&&<p>Points {r.amount}</p>}{r.actor&&<p>By {r.actor}</p>}{r.resolved_at&&<p>Resolved {date(r.resolved_at)}</p>}{r.ended_at&&<p>Ended {date(r.ended_at)}</p>}</td></tr>)}</tbody></table></div>}
  <footer className="flex flex-wrap items-center justify-between gap-3"><span className="text-sm text-muted-foreground">{result?.total??0} records · Page {page}</span><div className="flex gap-2"><Button variant="outline" disabled={page===1||loading} onClick={()=>setPage(p=>p-1)}>Previous</Button><Button variant="outline" disabled={loading||!result||page*25>=result.total} onClick={()=>setPage(p=>p+1)}>Next</Button></div></footer>
 </section>;
}
