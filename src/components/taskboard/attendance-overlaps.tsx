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
   {r.end&&onCorrect&&<Button size="sm" variant="outline" onClick={()=>onCorrect(r.id)}>Correct other record</Button>}
  </div>)}
 </div>;
}
const local=(s:string)=>{const d=new Date(s);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
export function DelegatedAttendanceCorrection({record,onClose,onSaved}:{record:{id:string;started_at:string;ended_at:string;breaks?:{start:string;end:string}[]};onClose:()=>void;onSaved:()=>void}){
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
   <label className="block">Start<input type="datetime-local" required value={start} onChange={e=>setStart(e.target.value)}/></label>
   <label className="block">Finish<input type="datetime-local" required value={end} onChange={e=>setEnd(e.target.value)}/></label>
   {breaks.map((b,i)=><div key={i} className="space-y-1">
    {(["start","end"] as const).map(k=><label key={k} className="block">Break {i+1} {k}<input type="datetime-local" required value={b[k]} onChange={e=>setBreaks(old=>old.map((v,j)=>j===i?{...v,[k]:e.target.value}:v))}/></label>)}
    <Button type="button" variant="outline" onClick={()=>setBreaks(old=>old.filter((_,j)=>i!==j))}>Remove break</Button>
   </div>)}
   <Button type="button" variant="outline" onClick={()=>setBreaks(old=>[...old,{start:"",end:""}])}>Add break</Button>
   <label className="block">Correction reason<textarea required minLength={3} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   {error&&<p role="alert">{error}</p>}<Button disabled={busy}>Save correction for review</Button>
  </form>
 </DialogContent></Dialog>;
}
