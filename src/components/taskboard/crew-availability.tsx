import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";
export function browserPosition():Promise<{lat:number;lng:number}>{
 return new Promise((resolve,reject)=>{if(!navigator.geolocation){reject(new Error("Location is unavailable."));return;}
 navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lng:p.coords.longitude}),()=>reject(new Error("Allow location access to continue.")),{enableHighAccuracy:true,timeout:20000,maximumAge:0});});
}
export type Availability={day:string;start:string|null;end:string|null;off:boolean;timezone:string;confirmed_at:string|null;paused?:boolean};
export function localDay(d=new Date()){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}
export function availabilityLabel(a?:Availability|null){
 if(a?.paused)return "Unavailable · office restriction";
 if(!a||!a.day||(!a.off&&!a.start))return "Availability not set";
 if(a.off)return "Unavailable";
 return `${a.start?.slice(0,5)}–${a.end?.slice(0,5)} · ${a.timezone} · ${a.confirmed_at?"Confirmed":"Unconfirmed"}`;
}
export function useCrewAvailability(day:string,enabled:boolean){
 const [result,setResult]=useState<{day:string;rows:Record<string,Availability>}>(),[error,setError]=useState("");
 useEffect(()=>{let live=true;setResult(undefined);setError("");if(enabled&&day)api<(Availability&{member:string})[]>("/taskboard/crew-availability?"+new URLSearchParams({day}))
 .then(v=>{if(live)setResult({day,rows:Object.fromEntries(v.map(r=>[r.member,r]))});}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[day,enabled]);
 return {rows:result?.day===day?result.rows:{},error,ready:!!day&&result?.day===day};
}
export function isUnavailable(a?:Availability){return !!(a?.paused||a?.off);}
export function useCrewAvailabilityDays(days:string[]){
 const key=[...new Set(days.filter(Boolean))].sort().join(",");
 const [result,setResult]=useState<{key:string;rows:Record<string,Availability[]>}>(),[error,setError]=useState("");
 useEffect(()=>{let live=true;setError("");setResult(undefined);
  async function load(){const dates=key?key.split(","):[],rows:Record<string,Availability[]>={};
   // Limit concurrent requests when scheduling many cases.
   for(let i=0;i<dates.length;i+=8){const batch=await Promise.all(dates.slice(i,i+8).map(day=>api<(Availability&{member:string})[]>("/taskboard/crew-availability?"+new URLSearchParams({day}))));
    if(!live)return;for(const list of batch)for(const row of list)(rows[row.member]??=[]).push(row);
   }
   if(live)setResult({key,rows});
  }
  void load().catch(e=>{if(live)setError(e.message);});return()=>{live=false;};
 },[key]);
 return {rows:result?.key===key?result.rows:{},ready:!!key&&result?.key===key,error};
}
export function AvailabilityEditor(){
 const [day,setDay]=useState(localDay()),[zone,setZone]=useState(Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC");
 const [start,setStart]=useState("09:00"),[end,setEnd]=useState("17:00"),[off,setOff]=useState(false);
 const [saved,setSaved]=useState<Availability[]>([]),[listError,setListError]=useState("");
 const [revision,setRevision]=useState(0);
 useEffect(()=>{let live=true;setListError("");const year=new Date().getFullYear();
 Promise.all([year-1,year,year+1].map(y=>api<Availability[]>("/taskboard/availability?"+new URLSearchParams({start:y+"-01-01",end:y+"-12-31"}))))
 .then(v=>{if(live)setSaved(v.flat().filter(r=>r.day>=localDay()));}).catch(e=>{if(live)setListError(e.message);});
 return()=>{live=false;};},[revision]);
 async function remove(dayToRemove:string){if(!window.confirm("Delete availability for "+dayToRemove+"?"))return;
 setBusy(true);try{const reason=window.prompt("Explain why this date should be unavailable.");if(!reason||reason.trim().length<3)return;
 const r=saved.find(x=>x.day===dayToRemove);await api("/taskboard/availability-requests",{method:"POST",body:{day:dayToRemove,off:true,timezone:r?.timezone||zone,position:await browserPosition(),reason}});setRevision(v=>v+1);
 if(day===dayToRemove){setRow(undefined);setOff(false);setStart("09:00");setEnd("17:00");}
 toast.success("Change requested");}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}
 const [row,setRow]=useState<Availability>(),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{let live=true;setRow(undefined);setError("");api<Availability[]>("/taskboard/availability?"+new URLSearchParams({start:day,end:day})).then(rows=>{
 if(!live)return;const r=rows[0];setRow(r);setStart(r?.start||"09:00");setEnd(r?.end||"17:00");setOff(r?.off||false);
 if(r)setZone(r.timezone);

 }).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[day]);
 async function save(){setBusy(true);try{
  if(!off&&end<=start)throw new Error("Choose an end time after the start time.");
  const position=await browserPosition();
  if(row){const reason=window.prompt("Explain why this saved availability needs to change.");if(!reason||reason.trim().length<3)throw new Error("A change reason is required.");
   await api("/taskboard/availability-requests",{method:"POST",body:{day,start,end,off,timezone:zone,position,reason}});toast.success("Change requested");return;}
  await api("/taskboard/availability",{method:"PUT",body:{day,start,end,off,timezone:zone,position}});
  setRevision(v=>v+1);setRow({day,start:off?null:start,end:off?null:end,off,timezone:zone,confirmed_at:null});toast.success("Availability saved");
 }catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}
 async function confirm(){setBusy(true);try{await api("/taskboard/availability/"+day+"/confirm",{method:"POST",body:{}});setRow(r=>r?{...r,confirmed_at:new Date().toISOString()}:r);setRevision(v=>v+1);toast.success("Availability confirmed");}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}
 const field="rounded-lg border bg-background p-2 text-sm";
 return <div className="grid gap-6"><section className="grid gap-4 rounded-2xl border bg-card p-5 shadow-sm">
 <h2 className="text-xl font-semibold">My daily availability</h2><p className="text-sm text-muted-foreground">Saving notifies the office. You can also confirm your availability separately.</p>
 {error&&<p role="alert">{error}</p>}
 <label className="grid gap-1">Date<input className={field} type="date" value={day} required onChange={e=>setDay(e.target.value)}/></label>
 <label className="flex items-center gap-2"><input type="checkbox" checked={off} onChange={e=>setOff(e.target.checked)}/>Unavailable all day</label>
 {!off&&<div className="grid grid-cols-2 gap-3"><label className="grid gap-1">From<input type="time" className={field} value={start} onChange={e=>setStart(e.target.value)}/></label><label className="grid gap-1">Until<input type="time" className={field} value={end} onChange={e=>setEnd(e.target.value)}/></label></div>}
 <label className="grid gap-1">Time zone<input className={field} value={zone} onChange={e=>setZone(e.target.value)}/></label>
 <div className="flex flex-wrap gap-2"><Button disabled={busy||!day} onClick={()=>void save()}>Save availability</Button>
 <Button variant="outline" disabled={busy||!row||row.off||!!row.confirmed_at||(!off&&(row.start!==start||row.end!==end))||row.timezone!==zone||row.off!==off} onClick={()=>void confirm()}>I am available</Button></div>
 {row?.confirmed_at&&<p className="text-sm text-green-700">Confirmed {new Date(row.confirmed_at).toLocaleString()}</p>}
 </section>
 <section className="grid gap-3 rounded-2xl border bg-card p-5">
 <h2 className="text-xl font-semibold">Upcoming availability</h2>
 <p className="text-sm text-muted-foreground">Upcoming saved dates. Request changes to saved dates.</p>
 {listError&&<p role="alert">{listError}</p>}
 {!saved.length&&!listError&&<p className="text-sm text-muted-foreground">No saved dates in this range.</p>}
 <div className="overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm"><thead className="bg-muted/50 text-muted-foreground"><tr><th className="p-3">Date</th><th className="p-3">Hours</th><th className="p-3">Status</th><th className="p-3">Actions</th></tr></thead><tbody>
 {saved.map(r=><tr key={r.day} className="border-t"><td className="p-3 font-semibold">{r.day}</td>
 <td className="p-3">{r.off?"All day":r.start+"–"+r.end}<div className="text-xs text-muted-foreground">{r.timezone}</div></td>
 <td className="p-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${r.off?"bg-red-100 text-red-800":"bg-emerald-100 text-emerald-800"}`}>{r.off?"Unavailable":r.confirmed_at?"Confirmed":"Available"}</span></td><td className="p-3">
 <div className="flex gap-2"><Button variant="outline" disabled={busy} onClick={()=>{if(day===r.day){setOff(r.off);setStart(r.start||"09:00");setEnd(r.end||"17:00");}else setDay(r.day);}}>Edit</Button>
 <Button variant="destructive" disabled={busy} onClick={()=>void remove(r.day)}>Request unavailable</Button></div></td></tr>)}
 </tbody></table></div>
 </section></div>;
}
