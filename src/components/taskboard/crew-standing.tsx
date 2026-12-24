import {useMe} from "@/lib/store";
import {can} from "@/lib/access";
import {TravelPolicyPanel} from "./travel-policy";
import {useEffect,useId,useState} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";

type StandingEvent={id:string;kind:string;amount:string;category:string|null;reason:string;created_at:string;resolved_at:string|null;requirements:string[]};
export type Standing={score:number|null;baseScore:number|null;usingStartingKpi?:boolean;startingKpi?:number;adjustment:number;status:string;color:string;rank:string|null;recovery:number;inactivityDays:number;violations:StandingEvent[];history:StandingEvent[];counts:{category:string;day:number;week:number;month:number;year:number}[];metrics:Record<string,number|null|string>};

// Limit concurrent requests when opening a board with many crew cards.
let active=0;
const queue:Array<()=>void>=[];
async function readStanding(member:string):Promise<Standing>{
 if(active>=4)await new Promise<void>(resolve=>queue.push(resolve));
 else active++;
 try{return await api<Standing>("/taskboard/standing/"+encodeURIComponent(member));}
 finally{const next=queue.shift();if(next)next();else active--;}
}
export function useCrewStanding(member:string){
 const [data,setData]=useState<Standing>(),[error,setError]=useState("");
 useEffect(()=>{
  let alive=true;
  const load=()=>{void readStanding(member).then(v=>{if(alive){setData(v);setError("");}}).catch(e=>{if(alive)setError(e.message);});};
  setData(undefined);setError("");load();
  const changed=(e:Event)=>{if((e as CustomEvent<string>).detail===member)load();};
  window.addEventListener("relmm-standing-updated",changed);
  return ()=>{alive=false;window.removeEventListener("relmm-standing-updated",changed);};
 },[member]);
 return {data,error};
}
export const metricLabels:Record<string,string>={communications:"Communication updates",quality:"Work quality approval",efficiency:"Time efficiency",submission:"Submission turnaround",lateEdits:"On-time duty edits",mobile:"Mobile milestone tracking"};
// Suggestions remain editable so management can enter a custom category.
export const violationTypes=[
 "Late arrival","Missing photos","Missing documents","Late submission",
 "Dress code violation","Lunch break violation","Missed assignment",
 "Incomplete duties","Missing clock-in/out","Poor work quality",
 "Communication delay","Missing location updates"
];
function StandingHistory({history,kpi=false}:{history:StandingEvent[];kpi?:boolean}){
 const [limit,setLimit]=useState(10);
 const labels:Record<string,string>={adjustment:"KPI adjustment",recovery:"Daily recovery",violation:"Restriction recorded",resolved:"Restriction resolved",settings:"Settings updated",notice:"System notice"};
 return <section className="grid gap-4 rounded-2xl border bg-card p-4 shadow-sm">
  <div className="flex items-center justify-between gap-2"><div><h3 className="font-semibold">{kpi?"KPI history":"Standing history"}</h3><p className="text-xs text-muted-foreground">Recent changes and decisions</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs">{history.length} events</span></div>
  {!history.length?<p className="rounded-xl bg-muted/40 p-4 text-sm text-muted-foreground">No standing events recorded.</p>:<div className="grid gap-3">
   {history.slice(0,limit).map(h=><article key={h.id} className="flex gap-3">
    <div className="flex flex-col items-center"><span className={`mt-1 size-3 rounded-full ring-4 ${h.kind==="violation"?"bg-rose-500 ring-rose-500/15":h.kind==="resolved"||h.kind==="recovery"?"bg-emerald-500 ring-emerald-500/15":"bg-primary ring-primary/15"}`}/><span className="mt-2 w-px flex-1 bg-border"/></div>
    <div className="min-w-0 flex-1 rounded-xl border bg-muted/20 p-3">
     <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{labels[h.kind]||h.kind}</strong>{h.amount!=null&&Number(h.amount)!==0&&<span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">{Number(h.amount)>0?"+":""}{Number(h.amount)} pts</span>}</div>
     <p className="mt-1 break-words text-sm">{h.reason}</p>
     <time className="mt-2 block text-xs text-muted-foreground" dateTime={h.created_at}>{new Date(h.created_at).toLocaleString()}</time>
    </div>
   </article>)}
   {limit<history.length&&<Button variant="outline" onClick={()=>setLimit(n=>n+10)}>Show more history</Button>}
  </div>}
 </section>;
}

const adjustmentField="w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function KpiAdjustmentForm({member,onSaved}:{member:string;onSaved?:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function submit(form:HTMLFormElement){
  if(busy)return;
  const fields=new FormData(form),amount=Number(fields.get("amount")),reason=String(fields.get("reason")||"").trim();
  if(!Number.isFinite(amount)||amount===0||amount < -20||amount > 20||reason.length<3||reason.length>1000){
   setError("Enter a nonzero adjustment between −20 and +20 and a reason of at least 3 characters.");return;
  }
  setBusy(true);setError("");
  try{
   await api("/taskboard/standing/"+encodeURIComponent(member)+"/adjust",{method:"POST",body:{amount,reason}});
   form.reset();
   window.dispatchEvent(new CustomEvent("relmm-standing-updated",{detail:member}));
   toast.success("KPI adjustment saved");
   onSaved?.();
  }catch(e){setError((e as Error).message||"Could not save the adjustment.");}
  finally{setBusy(false);}
 }
 return <form className="grid gap-4 rounded-2xl border bg-card p-4 shadow-sm" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}>
  <div><h3 className="font-semibold">KPI adjustment</h3><p className="text-xs text-muted-foreground">Add or subtract points. The reason is saved in KPI history.</p></div>
  <label className="grid gap-2 text-sm font-medium">Adjust KPI (−20 to +20)
   <input className={adjustmentField} name="amount" type="number" min="-20" max="20" step="0.1" placeholder="e.g. 5 or -5" required/>
  </label>
  <label className="grid gap-2 text-sm font-medium">Reason
   <textarea className={adjustmentField} name="reason" rows={3} minLength={3} maxLength={1000} placeholder="Explain why the KPI is changing" required/>
  </label>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  <Button type="submit" disabled={busy}>{busy?"Saving…":"Apply adjustment"}</Button>
 </form>;
}

// Uses the same standing calculation and access checks as the full performance page.
export function CrewProfileKpi({member}:{member:string}){
 const me=useMe(),canManage=can(me,"kpi.manage");
 const [adjusting,setAdjusting]=useState(false);
 const adjustmentId=useId();
 const {data,error}=useCrewStanding(member);
 if(error)return <p role="alert" className="text-sm text-destructive">KPI unavailable: {error}</p>;
 if(!data)return <p role="status" className="text-sm text-muted-foreground">Loading KPI and history…</p>;
 const increase=data.history.find(h=>h.kind==="adjustment"&&Number(h.amount)>0);
 const metrics=Object.entries(metricLabels).flatMap(([key,label])=>{
  const value=data.metrics?.[key];
  return typeof value==="number"?[{key,label,value}]:[];
 });
 return <div className="grid gap-4">
  <section className="grid gap-4 rounded-2xl border bg-card p-4 shadow-sm" aria-label="Crew KPI summary">
   <div className="flex flex-wrap items-start justify-between gap-3">
    <div><h3 className="font-semibold">Crew KPI</h3><p className="text-xs text-muted-foreground">Current standing score</p></div>
    <span className="rounded-full border px-3 py-1 text-xs font-medium" style={{color:data.color}}>{data.status}</span>
   </div>
   <div className="grid grid-cols-2 gap-3">
    <div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Current KPI</p>
     <p className="mt-1 text-2xl font-semibold tabular-nums" style={{color:data.color}}>{data.score??"—"}<span className="text-sm text-muted-foreground"> / 100</span></p></div>
    <div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Standing adjustment</p>
     <p className="mt-1 text-2xl font-semibold tabular-nums">{data.adjustment>0?"+":""}{data.adjustment}<span className="text-sm text-muted-foreground"> pts</span></p></div>
   </div>
   <div className="rounded-xl border p-3">
    <p className="text-xs text-muted-foreground">Latest manual increase</p>
    {increase?<><p className="mt-1 font-semibold text-emerald-700 dark:text-emerald-400">+{Number(increase.amount)} / 20 max per adjustment</p>
     <p className="mt-1 break-words text-sm">{increase.reason}</p>
     <time dateTime={increase.created_at} className="mt-1 block text-xs text-muted-foreground">{new Date(increase.created_at).toLocaleString()}</time></>:
     <p className="mt-1 text-sm text-muted-foreground">No manual increase recorded.</p>}
   </div>
   {metrics.length>0&&<details className="rounded-xl border p-3">
    <summary className="cursor-pointer text-sm font-medium">KPI metrics</summary>
    <dl className="mt-3 grid gap-2">{metrics.map(m=><div key={m.key} className="flex justify-between gap-3 text-sm"><dt className="text-muted-foreground">{m.label}</dt><dd className="font-medium tabular-nums">{m.value}%</dd></div>)}</dl>
   </details>}
  </section>
  {canManage&&<div className="grid gap-3">
   <Button type="button" variant="outline" aria-expanded={adjusting} aria-controls={adjustmentId}
    onClick={()=>setAdjusting(v=>!v)}>{adjusting?"Close adjustment form":"Adjust KPI"}</Button>
   <div id={adjustmentId} hidden={!adjusting}>{adjusting&&<KpiAdjustmentForm member={member} onSaved={()=>setAdjusting(false)}/>}</div>
  </div>}
  <StandingHistory key={member} history={data.history} kpi/>
 </div>;
}
export function CrewStandingPanel({member,section="all"}:{member:string;section?:"all"|"settings"|"violations"}){
 const me=useMe(),canManage=can(me,"kpi.manage");
 const {data,error}=useCrewStanding(member);
 const [busy,setBusy]=useState(false);
 const violationListId=useId();
 const url="/taskboard/standing/"+encodeURIComponent(member);
 async function send(path:string,method:string,body:unknown){
  setBusy(true);
  try{await api(url+path,{method,body});window.dispatchEvent(new CustomEvent("relmm-standing-updated",{detail:member}));toast.success("Crew standing updated");}
  catch(e){toast.error((e as Error).message);}finally{setBusy(false);}
 }
 if(error)return <p role="alert">{error}</p>;
 if(!data)return <p>Loading crew standing…</p>;
 const panel="grid gap-4 rounded-2xl border bg-card p-5 shadow-sm [&_label]:grid [&_label]:gap-2 [&_label]:text-sm [&_label]:font-medium";
 const field="w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
 return <section className="grid gap-5">
 <div className="rounded-xl border p-4"><strong style={{color:data.color}}>{data.score===null?"—":data.score+"%"} · {data.status}</strong><p>Rank {data.rank||"Unassigned"}</p><p className="text-sm text-muted-foreground">{data.usingStartingKpi?"Starting KPI":"Base KPI"} {data.baseScore??data.startingKpi??"—"} · Standing adjustment {data.adjustment} points</p></div>
 {section!=="violations"&&<TravelPolicyPanel member={member}/>}
 {canManage&&section!=="violations"&&<form className={panel} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void send("","PUT",{rank:f.get("rank")||null,recovery:Number(f.get("recovery")),inactivityDays:Number(f.get("days"))});}}>
 <div><h3 className="text-lg font-semibold">Standing settings</h3><p className="text-sm text-muted-foreground">Set the crew rank and automatic recovery rules.</p></div>
 <label>Management rank<select className={field} name="rank" defaultValue={data.rank||""}><option value="">Unassigned</option>{["C1","C2","C3","L1","L2","L3"].map(r=><option key={r}>{r}</option>)}</select></label>
 <label>Daily recovery points<input className={field} name="recovery" type="number" min=".1" max="1" step=".1" defaultValue={data.recovery} required/></label>
 <label>Inactive after days<input className={field} name="days" type="number" min="1" max="365" defaultValue={data.inactivityDays} required/></label>
 <Button disabled={busy}>Save standing settings</Button></form>}
 {canManage&&section!=="violations"&&<KpiAdjustmentForm key={member} member={member}/>}
 {canManage&&<><form className={panel} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void send("/violation","POST",{category:f.get("category"),reason:f.get("reason"),deduction:Number(f.get("deduction")),requirements:String(f.get("requirements")||"").split("\n").map(x=>x.trim()).filter(Boolean)});}}>
 <div><h3 className="text-lg font-semibold">Record restriction</h3><p className="text-sm text-muted-foreground">Record a violation, deduction and required actions.</p></div>
 <label>Violation type
  <input className={field} name="category" list={violationListId} placeholder="Select or enter a violation type" minLength={2} maxLength={100} autoComplete="off" required/>
  <datalist id={violationListId}>{violationTypes.map(type=><option key={type} value={type}/>)}</datalist>
  <span className="text-xs text-muted-foreground">Choose a suggested type or enter a custom one.</span>
 </label>
 <label>Reason<input className={field} name="reason" minLength={3} required/></label><label>KPI deduction<input className={field} name="deduction" type="number" min="0" max="20" step=".1" defaultValue="0" required/></label><label>Required actions (one per line)<textarea className={field} rows={3} name="requirements"/></label><Button disabled={busy}>Record violation</Button></form>
 {data.violations.map(v=><form key={v.id} className={panel} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void send("/resolve/"+v.id,"POST",{reason:f.get("reason"),waive:true});}}><strong>{v.category}</strong><p>{v.reason}</p><label>Management resolution reason<input className={field} name="reason" minLength={3} required/></label><Button disabled={busy}>Clear restriction</Button></form>)}
 </>}
 {section==="all"&&<>
 <section className="grid gap-3 rounded-2xl border bg-card p-4 shadow-sm"><div><h3 className="font-semibold">Violation totals</h3><p className="text-xs text-muted-foreground">Counts by rolling period</p></div>
 {!data.counts.length&&<p className="text-sm text-muted-foreground">No violations recorded.</p>}
 {data.counts.map(c=><article key={c.category} className="rounded-xl border bg-muted/20 p-3"><h4 className="text-sm font-semibold">{c.category}</h4><div className="mt-3 grid grid-cols-4 gap-2">{[["24h",c.day],["7 days",c.week],["30 days",c.month],["365 days",c.year]].map(([label,count])=><div key={label} className="rounded-lg bg-background p-2 text-center"><strong className="block text-lg tabular-nums">{count}</strong><span className="text-xs text-muted-foreground">{label}</span></div>)}</div></article>)}</section>
 <StandingHistory history={data.history}/>
 </>}
 </section>;
}
