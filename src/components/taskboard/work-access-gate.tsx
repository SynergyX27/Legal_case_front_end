import {useEffect,useState,type ReactNode} from "react";
import {api} from "@/lib/api";
import {useStore} from "@/lib/store";
import {WebEmployeeOnboarding} from "./web-employee-onboarding";
import {Button} from "@/components/ui/button";
import {browserPosition,localDay} from "./crew-availability";
export function WorkAccessGate({children}:{children:ReactNode}){
 const logout=useStore(s=>s.logout);
 const [access,setAccess]=useState<{blocked:boolean;onboardingRequired?:boolean;onboardingModern?:boolean;onboardingStatus?:string;needsInitialAvailability?:boolean;gaps:{id:string;gap_start:string;gap_end:string}[]}|null>(null);
 const [day,setDay]=useState(localDay()),[start,setStart]=useState("09:00"),[end,setEnd]=useState("17:00"),[reason,setReason]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[sent,setSent]=useState(false);
 useEffect(()=>{let live=true;async function check(){try{const r=await api<any>("/taskboard/work-access");if(live){setAccess(r);setError("");if(!r.blocked)setSent(false);}}catch(e){if(live){setAccess(null);setError((e as Error).message);}}}void check();const t=setInterval(()=>void check(),15000);return()=>{live=false;clearInterval(t);};},[]);
 async function saveInitial(){
  setBusy(true);setError("");
  try{
   if(end<=start)throw Error("Until must be later than From.");
   await api("/taskboard/availability",{method:"PUT",body:{day:localDay(),start,end,off:false,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,position:await browserPosition()}});
   setAccess(await api<any>("/taskboard/work-access"));
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function submit(){setBusy(true);setError("");try{if(access&&!access.blocked&&access.gaps?.length){await api("/taskboard/gps-gap-reports/"+access.gaps[0].id+"/explain",{method:"POST",body:{reason}});setAccess({...access,gaps:access.gaps.slice(1)});}else{await api("/taskboard/availability-requests",{method:"POST",body:{day,start,end,off:false,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,reason,position:await browserPosition()}});setSent(true);}setReason("");}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 if(access?.onboardingModern)return <>{access.onboardingRequired&&<div className="rounded-xl border border-destructive p-3">Onboarding access restricted. Open your onboarding requirements to resolve it. <a className="underline" href="/manage-onboarding">Open onboarding</a></div>}{children}</>;
 if(access?.onboardingRequired)return <WebEmployeeOnboarding status={access.onboardingStatus} logout={()=>void logout()}/>;
 if(access?.needsInitialAvailability)return <div className="fixed inset-0 z-50 grid place-items-center bg-background p-4">
  <div className="grid w-full max-w-md gap-3 rounded-2xl border bg-card p-6">
   <h1 className="text-xl font-semibold">Set today’s availability</h1>
   <p className="text-sm text-muted-foreground">Your onboarding is complete. Save your first working hours to access work.</p>
   <label>From<input className="block w-full rounded border p-2" type="time" value={start} onChange={e=>setStart(e.target.value)}/></label>
   <label>Until<input className="block w-full rounded border p-2" type="time" value={end} onChange={e=>setEnd(e.target.value)}/></label>
   {error&&<p role="alert">{error}</p>}
   <Button disabled={busy} onClick={()=>void saveInitial()}>Save availability</Button>
   <Button variant="outline" onClick={()=>void logout()}>Log out</Button>
  </div></div>;
 if(access&&!access.blocked&&!access.gaps?.length)return <>{children}</>;
 const gap=access&&!access.blocked&&access.gaps?.[0];
 return <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-background p-4"><div role="dialog" aria-modal="true" className="grid w-full max-w-md gap-3 rounded-2xl border bg-card p-6 shadow-xl">
 <h1 className="text-xl font-semibold">{gap?"Location report required":"Work access"}</h1>
 <p className="text-sm text-muted-foreground">{gap?new Date(gap.gap_start).toLocaleString()+" – "+new Date(gap.gap_end).toLocaleString():"Request availability for owner approval to access work."}</p>
 {!gap&&<><label>Date<input className="block w-full rounded border p-2" type="date" value={day} onChange={e=>setDay(e.target.value)}/></label><div className="flex gap-2"><input type="time" value={start} onChange={e=>setStart(e.target.value)}/><input type="time" value={end} onChange={e=>setEnd(e.target.value)}/></div></>}
 <textarea className="rounded border bg-background p-3" placeholder="Explain the reason" value={reason} onChange={e=>setReason(e.target.value)}/>
 {error&&<p role="alert">{error}</p>}{sent&&<p>Request submitted. Waiting for owner approval.</p>}
 <Button disabled={busy||!access||sent||reason.trim().length<(gap?10:3)} onClick={()=>void submit()}>{busy?"Submitting…":gap?"Submit report":"Request approval"}</Button>
 <Button variant="outline" onClick={()=>void logout()}>Log out</Button></div></div>;
}
