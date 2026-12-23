import {useState} from "react";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {api} from "@/lib/api";

export type AttendanceOverlap={id:string;start:string;end:string|null;status:string;breaks?:{start:string;end:string}[]};
export function AttendanceOverlapDetails({records,onCorrect}:{records:AttendanceOverlap[];onCorrect?:(id:string)=>void}) {
 if(!records.length)return null;
 return <div className="mt-2 space-y-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-xs">
  <strong>Overlapping day attendance</strong>
  <p>These day records cover some of the same time. Correct the inaccurate record before approval. Service timers are separate.</p>
  {records.map(r=><div key={r.id} className="space-y-1 border-t border-amber-500/30 pt-2">
   <div>{new Date(r.start).toLocaleString()} – {r.end?new Date(r.end).toLocaleString():"Running"} · {r.status}</div>
   <div>Record {r.id}</div>
   {r.end&&r.status!=="Approved"&&onCorrect&&<Button size="sm" variant="outline" onClick={()=>onCorrect(r.id)}>Correct other record</Button>}
  </div>)}
 </div>;
}
const local=(s:string)=>{const d=new Date(s);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19);};
const display=(n:number)=>new Date(n).toLocaleString();
export function availableIntervals(start:string,end:string,records:AttendanceOverlap[]):[number,number][] {
 let ranges:[number,number][]=[[Date.parse(start),Date.parse(end)]];
 for(const r of records){
  const a=Date.parse(r.start),b=r.end?Date.parse(r.end):Date.now();
  ranges=ranges.flatMap(([x,y]):[number,number][]=>b<=x||a>=y?[[x,y]]:[...(x<a?[[x,a] as [number,number]]:[]),...(b<y?[[b,y] as [number,number]]:[])]);
 }
 return ranges.filter(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&b>a);
}
export function OverlapGuidance({start,end,records,onUse}:{start:string;end:string;records:AttendanceOverlap[];onUse:(start:string,end:string,form:HTMLFormElement)=>void}) {
 if(!records.length)return null;
 const a=Date.parse(start),b=Date.parse(end),available=availableIntervals(start,end,records);
 return <section className="space-y-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
  <strong>Why this record overlaps</strong>
  <p>Current record: {display(a)} – {display(b)}</p>
  {records.map(r=>{
   const x=Math.max(a,Date.parse(r.start)),y=Math.min(b,r.end?Date.parse(r.end):Date.now());
   return <div key={r.id} className="border-t border-amber-500/30 pt-2">
    <p>Other record · {r.status} · {r.id}</p>
    <p>{display(Date.parse(r.start))} – {r.end?display(Date.parse(r.end)):"Running"}</p>
    {y>x&&<p>Shared time · {display(x)} – {display(y)} ({Math.round((y-x)/60000)} minutes)</p>}
    {r.end&&<p className="font-medium">To keep work after this record, start at or after {display(Date.parse(r.end))}.</p>}
    <p>To keep work before this record, finish at or before {display(Date.parse(r.start))}.</p>
    {r.status==="Approved"&&<p>Approved record is locked.</p>}
   </div>;
  })}
  {!available.length?<p className="font-medium">This record is entirely covered by other records. No time remains within its current range. Check the actual clock times before entering a different range. Leave it unapproved if it is a duplicate.</p>:
   <div><p>Uncovered time within this record</p>
    {available.map(([x,y])=><p key={x}>{display(x)} – {display(y)}</p>)}
    {available.length===1&&<Button type="button" size="sm" variant="outline" onClick={e=>{const form=e.currentTarget.closest("form");if(form)onUse(local(new Date(available[0][0]).toISOString()),local(new Date(available[0][1]).toISOString()),form);}}>Use uncovered time</Button>}
    <p>Use this only if it matches the actual work performed.</p>
   </div>}
 </section>;
}
export function DelegatedAttendanceCorrection({record,onClose,onSaved}:{record:{id:string;started_at:string;ended_at:string;attendance_overlaps?:AttendanceOverlap[];breaks?:{start:string;end:string}[]};onClose:()=>void;onSaved:()=>void}){
 const [start,setStart]=useState(local(record.started_at)),[end,setEnd]=useState(local(record.ended_at));
 const [breaks,setBreaks]=useState((record.breaks||[]).map(b=>({start:local(b.start),end:local(b.end)})));
 const [reason,setReason]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function save(e:React.FormEvent){e.preventDefault();setBusy(true);try{
  await api("/taskboard/time/"+encodeURIComponent(record.id),{method:"PATCH",body:{start:new Date(start).toISOString(),end:new Date(end).toISOString(),breaks:breaks.map(b=>({start:new Date(b.start).toISOString(),end:new Date(b.end).toISOString()})),reason}});
  onSaved();onClose();
 }catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <Dialog open onOpenChange={v=>{if(!v&&!busy)onClose();}}><DialogContent>
  <DialogTitle>Correct day attendance</DialogTitle><DialogDescription>Save the actual working hours. The record will return to pending review.</DialogDescription>
  <form onSubmit={save} className="space-y-3">
   <OverlapGuidance start={record.started_at} end={record.ended_at} records={record.attendance_overlaps||[]} onUse={(a,b)=>{setStart(a);setEnd(b);}}/>
   <label className="block">Start<input type="datetime-local" step="1" required value={start} onChange={e=>setStart(e.target.value)}/></label>
   <label className="block">Finish<input type="datetime-local" step="1" required value={end} onChange={e=>setEnd(e.target.value)}/></label>
   {breaks.map((b,i)=><div key={i} className="space-y-1">
    {(["start","end"] as const).map(k=><label key={k} className="block">Break {i+1} {k}<input type="datetime-local" step="1" required value={b[k]} onChange={e=>setBreaks(old=>old.map((v,j)=>j===i?{...v,[k]:e.target.value}:v))}/></label>)}
    <Button type="button" variant="outline" onClick={()=>setBreaks(old=>old.filter((_,j)=>i!==j))}>Remove break</Button>
   </div>)}
   <Button type="button" variant="outline" onClick={()=>setBreaks(old=>[...old,{start:"",end:""}])}>Add break</Button>
   <label className="block">Correction reason<textarea required minLength={3} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   {error&&<p role="alert">{error}</p>}<Button disabled={busy}>Save correction for review</Button>
  </form>
 </DialogContent></Dialog>;
}
