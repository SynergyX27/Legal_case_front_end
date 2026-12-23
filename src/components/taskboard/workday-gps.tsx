import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
import {LiveDriveMap,type DriveMapPoint} from "./live-drive-map";

type Member={id:string;name:string};
type Session={id:string;member:string;name:string;started_at:string;ended_at:string|null;live:boolean;last_at:string|null;samples:number};
type Detail=Session&{points:DriveMapPoint[];gaps:{start:string;end:string}[];truncated:boolean};
const localDay=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);};
const when=(s:string|null)=>s?new Date(s).toLocaleString():"—";
export function WorkdayGps(){
 const [from,setFrom]=useState(localDay),[through,setThrough]=useState(localDay),[member,setMember]=useState(""),
  [status,setStatus]=useState("all"),[page,setPage]=useState(1),[rows,setRows]=useState<Session[]>([]),
  [members,setMembers]=useState<Member[]>([]),[next,setNext]=useState(false),[selected,setSelected]=useState(""),
  [detail,setDetail]=useState<Detail>(),[error,setError]=useState(""),[detailError,setDetailError]=useState(""),
  [loading,setLoading]=useState(false),[refresh,setRefresh]=useState(0);
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
 useEffect(()=>{
  if(!from||!through||from>through||(Date.parse(through)-Date.parse(from))/86400000>30){setLoading(false);return;}
  let active=true;setLoading(true);
  const query=new URLSearchParams({from,through,zone,member,status,page:String(page)});
  let pending=false;
  const load=()=>{
   if(pending)return;pending=true;
   void api<{rows:Session[];members:Member[];hasNext:boolean}>("/taskboard/workday-gps?"+query)
    .then(r=>{if(active){setRows(r.rows);setMembers(r.members);setNext(r.hasNext);setError("");}})
    .catch(e=>{if(active){setError(e.message);setRows([]);setNext(false);}})
    .finally(()=>{pending=false;if(active)setLoading(false);});
  };
  load();const timer=setInterval(load,30000);
  return()=>{active=false;clearInterval(timer);};
 },[from,through,zone,member,status,page,refresh]);
 useEffect(()=>{
  if(!selected)return;
  let active=true;setDetail(undefined);setDetailError("");
  const load=()=>void api<Detail>("/taskboard/workday-gps/"+encodeURIComponent(selected))
   .then(r=>{if(active){setDetail(r);setDetailError("");}})
   .catch(e=>{if(active)setDetailError(e.message);});
  load();const timer=setInterval(load,15000);
  return()=>{active=false;clearInterval(timer);};
 },[selected,refresh]);
 function reset(){setPage(1);setSelected("");setDetail(undefined);}
 const rangeError=from&&through&&(from>through||(Date.parse(through)-Date.parse(from))/86400000>30);
 return <section className="space-y-4 p-4 sm:p-5">
  <div><h2 className="text-lg font-semibold">Workday GPS</h2>
   <p className="text-sm text-muted-foreground">Review workday sharing sessions and recorded routes. Dates and times use {zone}.</p></div>
  <div className="grid gap-3 rounded-xl border bg-muted/20 p-3 sm:grid-cols-2 xl:grid-cols-4">
   <label>From<input className="w-full" type="date" value={from} onChange={e=>{setFrom(e.target.value);reset();}}/></label>
   <label>Through<input className="w-full" type="date" value={through} onChange={e=>{setThrough(e.target.value);reset();}}/></label>
   <label>Crew member<select className="w-full" value={member} onChange={e=>{setMember(e.target.value);reset();}}>
    <option value="">All authorized crew</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
   </select></label>
   <label>Session status<select className="w-full" value={status} onChange={e=>{setStatus(e.target.value);reset();}}>
    <option value="all">All sessions</option><option value="live">Sharing now</option><option value="recorded">Recorded</option>
   </select></label>
  </div>
  {rangeError&&<p role="alert">Choose a date range of up to 31 days.</p>}
  {error&&<p role="alert" className="text-destructive">{error}</p>}
  <div className="flex flex-wrap items-center justify-between gap-2">
   <span className="text-sm text-muted-foreground">{loading?"Loading sessions…":"Sharing sessions"}</span>
   <Button variant="outline" size="sm" onClick={()=>setRefresh(n=>n+1)}>Refresh</Button>
  </div>
  {!loading&&!error&&!rangeError&&!rows.length&&<p className="rounded-xl border p-4 text-sm">No workday sharing sessions match these filters.</p>}
  <div className="grid gap-2">
   {rows.map(r=><button type="button" key={r.id} onClick={()=>setSelected(r.id)} aria-pressed={selected===r.id}
    className={`rounded-xl border p-3 text-left ${selected===r.id?"border-primary bg-primary/5":"bg-card"}`}>
    <div className="flex items-center justify-between gap-2"><strong>{r.name}</strong>
     <span className={`rounded-full px-2 py-1 text-xs ${r.live?"bg-emerald-100 text-emerald-800":"bg-muted text-muted-foreground"}`}>{r.live?"Sharing active":"Recorded"}</span></div>
    <div className="text-sm text-muted-foreground">{when(r.started_at)} – {r.live?"Active":when(r.ended_at)}</div>
    <div className="text-xs text-muted-foreground">{r.samples} GPS points · Last update {when(r.last_at)}</div>
   </button>)}
  </div>
  <div className="flex items-center gap-3"><Button variant="outline" disabled={page===1} onClick={()=>{setPage(p=>p-1);setSelected("");}}>Previous</Button>
   <span className="text-sm">Page {page}</span><Button variant="outline" disabled={!next} onClick={()=>{setPage(p=>p+1);setSelected("");}}>Next</Button></div>
  {selected&&<div className="space-y-3 rounded-xl border p-3">
   <div className="flex items-center justify-between"><h3 className="font-semibold">Session route</h3><Button size="sm" variant="ghost" onClick={()=>setSelected("")}>Close</Button></div>
   {detailError&&<p role="alert">{detailError}</p>}{!detail&&!detailError&&<p>Loading route…</p>}
   {detail&&<>
    <p className="text-sm">{detail.name} · {when(detail.started_at)} – {detail.live?"Sharing active":when(detail.ended_at)}</p>
    {detail.points.length?<><p className="text-xs text-muted-foreground">Last received GPS · {when(detail.points[detail.points.length-1].at)}</p>
     <LiveDriveMap points={detail.points} live={detail.live && Date.now()-Date.parse(detail.points[detail.points.length-1].at)<=15*60000} driveTitle={detail.name} workday/></>:<p>No GPS points have been received for this session.</p>}
    {detail.truncated&&<p className="text-amber-700">Showing the first 10,000 points. Route and gap coverage are incomplete.</p>}
    {!detail.truncated&&<div className="space-y-1 text-sm"><strong>GPS gaps over 15 minutes · {detail.gaps.length}</strong>
     {detail.gaps.map(g=><p key={g.start} className="text-muted-foreground">{when(g.start)} – {when(g.end)}</p>)}
     <p className="text-xs text-muted-foreground">Gaps may reflect signal or network loss. Review before drawing conclusions.</p></div>}
   </>}
  </div>}
 </section>;
}
