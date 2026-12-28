import {useMe} from "@/lib/store";
import {can} from "@/lib/access";
import {TravelReview} from "./travel-review";
import {IncidentHistory,type IncidentReport} from "./incident-history";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {useWorkdayGpsEnabled} from "@/lib/use-workday-gps";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
type Policy={mode:"off"|"warning"|"enforce";grace_minutes:number;missing_points:number;late_max:number;restriction_hours:number};
type Eta={id:string;title:string;sent_at:string;expected_at:string;arrived_at:string|null;incident:string|null;incident_at?:string|null;reports?:IncidentReport[];reviewed_at:string|null;review_reason?:string|null;result:({suggestedPoints:number;lateSeconds?:number})|null};
export function TravelPolicyPanel({member}:{member:string}){
 const me=useMe(),canManage=can(me,"kpi.manage");
 const workdayGpsEnabled=useWorkdayGpsEnabled();
 const [p,setP]=useState<Policy>(),[rows,setRows]=useState<Eta[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [gps,setGps]=useState<{id:string;points:{at:string;lat:number;lng:number}[];plannedSeconds:number;actualSeconds:number|null}>();
 useEffect(()=>{if(!workdayGpsEnabled)setGps(undefined);},[workdayGpsEnabled]);
 const [historyOpen,setHistoryOpen]=useState(false),[page,setPage]=useState(0),[filter,setFilter]=useState("");
 const [hasNext,setHasNext]=useState(false),[query,setQuery]=useState("");
 const base="/taskboard/";
 useEffect(()=>{let live=true;setP(undefined);setRows([]);setError("");api<Policy>(base+"travel-policy/"+encodeURIComponent(member)).then(a=>{if(live)setP(a);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[member]);
 useEffect(()=>{let live=true;if(!historyOpen)return;const timer=setTimeout(()=>{api<{rows:Eta[];hasNext:boolean}>(base+"travel-eta/"+encodeURIComponent(member)+"?"+new URLSearchParams({page:String(page),search:query})).then(v=>{if(live){setRows(v.rows);setHasNext(v.hasNext);}}).catch(e=>toast.error(e.message));},200);return()=>{live=false;clearTimeout(timer);};},[member,historyOpen,page,query]);
 async function save(){if(!p)return;setBusy(true);try{await api(base+"travel-policy/"+encodeURIComponent(member),{method:"PUT",body:{mode:p.mode,graceMinutes:p.grace_minutes,missingPoints:p.missing_points,lateMax:p.late_max,restrictionHours:p.restriction_hours||72}});toast.success("Travel settings saved");}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}

 if(error)return <p role="alert">{error}</p>;
 if(!p)return <p>Loading travel settings…</p>;
 return <section className="grid gap-4 rounded-xl border p-4">
  <h3 className="font-semibold">Travel and ETA rules</h3>
  <p className="text-sm text-muted-foreground">Warning mode records events for optional manual review. Enforcement closes the workday clock for missing ETAs. Late deductions can be applied or waived by a manager in either warning or enforce mode.</p>
  <label className="grid gap-1 text-sm">Enforcement
   <select disabled={!canManage} className="rounded-md border p-2" value={p.mode} onChange={e=>setP({...p,mode:e.target.value as Policy["mode"]})}>
    <option value="off">Off</option><option value="warning">Warning only</option><option value="enforce">Enforce</option>
   </select>
  </label>
  {([["grace_minutes","Grace period (minutes)",0,60],["missing_points","Missing ETA points",1,5],["late_max","Maximum late points",2,5],["restriction_hours","Restrict unresolved reports after hours",1,720]] as const).map(([key,label,min,max])=><label key={key} className="grid gap-1 text-sm">{label}<input disabled={!canManage} type="number" min={min} max={max} className="rounded-md border p-2" value={p[key]} onChange={e=>setP({...p,[key]:Math.max(min,Math.min(max,Number(e.target.value)))})}/></label>)}
  {canManage&&<Button disabled={busy} onClick={()=>void save()}>Save travel rules</Button>}
  <div className="flex items-center justify-between gap-3"><h4 className="font-semibold">ETA history</h4>
  <Button variant="outline" onClick={()=>{setPage(0);setFilter("");setQuery("");setHistoryOpen(true);}}>View history</Button></div>
  <Dialog open={historyOpen} onOpenChange={setHistoryOpen}><DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
  <DialogTitle>Travel history</DialogTitle><DialogDescription>{workdayGpsEnabled?"Review arrival times, GPS and KPI deductions.":"Review arrival times and KPI deductions."}</DialogDescription>
  <input className="rounded-md border p-2" placeholder="Search service" value={filter} onChange={e=>{setFilter(e.target.value);setQuery(e.target.value);setPage(0);}}/>
  {!rows.length&&<p className="text-sm text-muted-foreground">No ETAs reported yet.</p>}
  {rows.map(r=><div key={r.id} className={"grid gap-2 rounded-lg border p-3 text-sm "+(r.result?.suggestedPoints&&!r.reviewed_at?"border-red-400 bg-red-50 text-red-950 dark:bg-red-950/20 dark:text-red-200":"")}>
   <strong>{r.title}</strong><span>Sent {new Date(r.sent_at).toLocaleString()}</span><span>Expected {new Date(r.expected_at).toLocaleString()}</span>
   <span>Arrival {r.arrived_at?new Date(r.arrived_at).toLocaleString():"Pending"}</span>
   {workdayGpsEnabled&&<Button variant="outline" onClick={()=>void api<{points:{at:string;lat:number;lng:number}[];plannedSeconds:number;actualSeconds:number|null}>(base+"travel-eta/"+r.id+"/gps").then(v=>setGps({...v,id:r.id})).catch(e=>toast.error(e.message))}>View travel GPS</Button>}
   {workdayGpsEnabled&&gps?.id===r.id&&<div className="grid gap-1 rounded-lg border p-2"><span>Planned {Math.ceil(gps.plannedSeconds/60)} min · Actual {gps.actualSeconds==null?"In progress":Math.ceil(gps.actualSeconds/60)+" min"}</span>
    {!gps.points.length&&<span>No GPS samples available.</span>}
    {gps.points.slice(0,100).map((pt,i)=><a key={i} className="underline" href={`https://www.google.com/maps?q=${pt.lat},${pt.lng}`} target="_blank" rel="noreferrer">{new Date(pt.at).toLocaleTimeString()} · {pt.lat.toFixed(4)}, {pt.lng.toFixed(4)}</a>)}
   </div>}
   <IncidentHistory reports={r.reports} legacy={r.incident} legacyAt={r.incident_at}/>
   <TravelReview row={r} member={member} onReviewed={reason=>setRows(v=>v.map(x=>x.id===r.id?{...x,reviewed_at:new Date().toISOString(),review_reason:reason}:x))}/>
  </div>)}
  <div className="flex justify-between"><Button variant="outline" disabled={page===0} onClick={()=>setPage(page-1)}>Previous</Button><span className="text-sm">Page {page+1}</span><Button variant="outline" disabled={!hasNext} onClick={()=>setPage(page+1)}>Next</Button></div>
  </DialogContent></Dialog>
 </section>;
}
