import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";
export type Availability={day:string;start:string|null;end:string|null;off:boolean;timezone:string;confirmed_at:string|null;reminder_at?:string|null};
export function localDay(d=new Date()){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}
export function availabilityLabel(a?:Availability|null){
 if(!a||!a.day)return "Availability not set";
 if(a.off)return "Unavailable";
 return `${a.start?.slice(0,5)}–${a.end?.slice(0,5)} · ${a.timezone} · ${a.confirmed_at?"Confirmed":"Unconfirmed"}`;
}
export function useCrewAvailability(day:string,enabled:boolean){
 const [rows,setRows]=useState<Record<string,Availability>>({}),[error,setError]=useState("");
 useEffect(()=>{let live=true;setRows({});setError("");if(enabled&&day)api<(Availability&{member:string})[]>("/taskboard/crew-availability?"+new URLSearchParams({day}))
 .then(v=>{if(live)setRows(Object.fromEntries(v.filter(r=>r.day).map(r=>[r.member,r])));}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[day,enabled]);
 return {rows,error};
}
export function AvailabilityEditor(){
 const [day,setDay]=useState(localDay()),[zone,setZone]=useState(Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC");
 const [start,setStart]=useState("09:00"),[end,setEnd]=useState("17:00"),[off,setOff]=useState(false),[reminder,setReminder]=useState("");
 const [row,setRow]=useState<Availability>(),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{let live=true;setRow(undefined);setError("");api<Availability[]>("/taskboard/availability?"+new URLSearchParams({start:day,end:day})).then(rows=>{
 if(!live)return;const r=rows[0];setRow(r);setStart(r?.start||"09:00");setEnd(r?.end||"17:00");setOff(r?.off||false);
 if(r)setZone(r.timezone);
 setReminder(r?.reminder_at?new Date(+new Date(r.reminder_at)-new Date(r.reminder_at).getTimezoneOffset()*60000).toISOString().slice(0,16):"");
 }).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[day]);
 async function save(){setBusy(true);try{
  if(!off&&end<=start)throw new Error("Choose an end time after the start time.");
  const reminderAt=reminder?new Date(reminder).toISOString():null;
  await api("/taskboard/availability",{method:"PUT",body:{day,start,end,off,timezone:zone,reminder:reminderAt}});
  setRow({day,start,end,off,timezone:zone,confirmed_at:null,reminder_at:reminderAt});toast.success("Availability saved");
 }catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}
 async function confirm(){setBusy(true);try{await api("/taskboard/availability/"+day+"/confirm",{method:"POST",body:{}});setRow(r=>r?{...r,confirmed_at:new Date().toISOString()}:r);toast.success("Availability confirmed");}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}
 const field="rounded-lg border bg-background p-2 text-sm";
 return <section className="grid gap-4 rounded-2xl border bg-card p-5">
 <h2 className="text-xl font-semibold">My daily availability</h2><p className="text-sm text-muted-foreground">Set your hours for each day. Confirm them to tell the office you are available.</p>
 {error&&<p role="alert">{error}</p>}
 <label className="grid gap-1">Date<input className={field} type="date" value={day} required onChange={e=>setDay(e.target.value)}/></label>
 <label className="flex items-center gap-2"><input type="checkbox" checked={off} onChange={e=>setOff(e.target.checked)}/>Unavailable all day</label>
 {!off&&<div className="grid grid-cols-2 gap-3"><label className="grid gap-1">From<input type="time" className={field} value={start} onChange={e=>setStart(e.target.value)}/></label><label className="grid gap-1">Until<input type="time" className={field} value={end} onChange={e=>setEnd(e.target.value)}/></label></div>}
 <label className="grid gap-1">Time zone<input className={field} value={zone} onChange={e=>setZone(e.target.value)}/></label>
 <label className="grid gap-1">Remind me to confirm (optional)<input type="datetime-local" className={field} value={reminder} onChange={e=>setReminder(e.target.value)}/></label>
 <div className="flex flex-wrap gap-2"><Button disabled={busy||!day} onClick={()=>void save()}>Save availability</Button>
 <Button variant="outline" disabled={busy||!row||row.off||!!row.confirmed_at||row.start!==start||row.end!==end||row.timezone!==zone||row.off!==off} onClick={()=>void confirm()}>I am available</Button></div>
 {row?.confirmed_at&&<p className="text-sm text-green-700">Confirmed {new Date(row.confirmed_at).toLocaleString()}</p>}
 </section>;
}
