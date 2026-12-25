import {useEffect,useMemo,useState} from "react";
import {Button} from "@/components/ui/button";
import {api} from "@/lib/api";
import {localDay} from "./crew-availability";

type Entry={member:string;name:string;paused:boolean;day:string|null;start:string|null;end:string|null;off:boolean|null;timezone:string|null;confirmed_at:string|null};
function addDays(day:string,n:number){
 const d=new Date(day+"T12:00:00");d.setDate(d.getDate()+n);return localDay(d);
}
function monday(day:string){return addDays(day,-((new Date(day+"T12:00:00").getDay()+6)%7));}
function shortDate(day:string){return new Date(day+"T12:00:00").toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});}
export function CrewAvailabilityCalendar(){
 const [anchor,setAnchor]=useState(localDay()),[rows,setRows]=useState<Entry[]>([]),[loaded,setLoaded]=useState(""),
  [error,setError]=useState(""),[revision,setRevision]=useState(0),[search,setSearch]=useState("");
 const start=monday(anchor),end=addDays(start,6);
 const days=useMemo(()=>Array.from({length:7},(_,i)=>addDays(start,i)),[start]);
 useEffect(()=>{
  let live=true;setError("");setLoaded("");
  api<Entry[]>("/taskboard/crew-availability/calendar?"+new URLSearchParams({start,end}))
   .then(v=>{if(live){setRows(v);setLoaded(start);}}).catch(e=>{if(live)setError(e.message);});
  return()=>{live=false;};
 },[start,end,revision]);
 const members=useMemo(()=>{
  const result=new Map<string,{name:string;paused:boolean;days:Map<string,Entry>}>();
  if(loaded!==start)return [];
  for(const row of rows){
   let member=result.get(row.member);
   if(!member){member={name:row.name,paused:row.paused,days:new Map()};result.set(row.member,member);}
   if(row.day)member.days.set(row.day,row);
  }
  return [...result.entries()].filter(([,m])=>m.name.toLowerCase().includes(search.trim().toLowerCase()));
 },[rows,loaded,start,search]);
 return <section className="grid gap-4 rounded-2xl border bg-card p-4 sm:p-6">
  <div><h2 className="text-xl font-semibold">Crew availability calendar</h2>
   <p className="text-sm text-muted-foreground">Review daily availability before scheduling services. Times are shown in each crew member’s saved time zone.</p></div>
  <div className="flex flex-wrap items-center gap-2">
   <Button variant="outline" onClick={()=>setAnchor(addDays(start,-7))}>Previous week</Button>
   <Button variant="outline" onClick={()=>setAnchor(localDay())}>This week</Button>
   <Button variant="outline" onClick={()=>setAnchor(addDays(start,7))}>Next week</Button>
   <label className="flex items-center gap-2 text-sm">Go to date
    <input type="date" value={anchor} onChange={e=>{if(e.target.value)setAnchor(e.target.value);}}/></label>
   <Button variant="outline" onClick={()=>setRevision(v=>v+1)}>Refresh</Button>
  </div>
  <input aria-label="Search crew" placeholder="Search crew members…" value={search} onChange={e=>setSearch(e.target.value)}/>
  <p className="text-sm text-muted-foreground">{shortDate(start)} – {shortDate(end)} · {members.length} crew members</p>
  {error&&<p role="alert" className="text-destructive">{error}</p>}
  {!error&&loaded!==start&&<p role="status">Loading availability…</p>}
  {loaded===start&&<div className="overflow-x-auto rounded-xl border">
   <table className="w-full min-w-[850px] text-left text-sm">
    <thead className="bg-muted/50"><tr><th scope="col" className="p-3">Crew member</th>
     {days.map(d=><th key={d} scope="col" className="p-3">{shortDate(d)}</th>)}</tr></thead>
    <tbody>{members.map(([id,m])=><tr key={id} className="border-t align-top">
     <th scope="row" className="p-3 font-semibold">{m.name}</th>
     {days.map(d=>{const a=m.days.get(d);const blocked=m.paused||a?.off;
      return <td key={d} className="p-2"><div className={"rounded-lg px-2 py-2 text-xs "+(blocked?"bg-red-100 text-red-900":a?"bg-emerald-100 text-emerald-900":"bg-muted text-muted-foreground")}>
       {m.paused?"Office restriction":a?.off?"Unavailable":a?<>{a.start}–{a.end}<br/>{a.timezone}<br/>{a.confirmed_at?"Confirmed":"Saved"}</>:"Not set"}
      </div></td>;
     })}
    </tr>)}</tbody>
   </table>
   {!members.length&&<p className="p-4 text-sm text-muted-foreground">No matching crew members.</p>}
  </div>}
  <p className="text-xs text-muted-foreground">Unavailable and office-restricted crew cannot be selected for that date. Not set means no daily availability has been submitted.</p>
 </section>;
}
