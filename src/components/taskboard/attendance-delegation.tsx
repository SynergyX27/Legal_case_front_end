import {attachAttendanceClock,futureAttendanceMs,FutureAttendanceNotice} from "./future-attendance";
import {AttendanceOverlapDetails,DelegatedAttendanceCorrection,type AttendanceOverlap} from "./attendance-overlaps";
import {useCallback,useEffect,useState} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";
type Entry={id:string;crew_name:string;service_name:string|null;started_at:string;ended_at:string;future_finish?:boolean;attendance_server_now?:string;attendance_clock_offset?:number;breaks?:{start:string;end:string}[];attendance_overlaps?:AttendanceOverlap[];services?:{id:string;title:string;start:string;end:string|null;status:string}[]};
export function AttendanceDelegation(){
 const [rows,setRows]=useState<Entry[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [now,setNow]=useState(Date.now());
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[]);
 const [correction,setCorrection]=useState<{id:string;started_at:string;ended_at:string;attendance_overlaps?:AttendanceOverlap[];breaks?:{start:string;end:string}[]}|null>(null);
 const load=useCallback(async()=>{try{const rows=await api<Entry[]>("/taskboard/attendance-review");const received=Date.now();setRows(rows.map(r=>attachAttendanceClock(r,received)));setNow(received);setError("");}catch(e){setError((e as Error).message);}},[]);
 useEffect(()=>{void load();},[load]);
 async function approve(id:string){setBusy(true);try{await api("/taskboard/time/"+encodeURIComponent(id)+"/review",{method:"POST",body:{}});toast.success("Attendance approved");await load();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <main className="mx-auto max-w-5xl space-y-4 p-6"><h1 className="text-2xl font-semibold">Attendance approvals</h1>
 <p className="text-sm text-muted-foreground">Approve day attendance for payroll. Service times are shown for reference.</p>
 <Button variant="outline" disabled={busy} onClick={()=>void load()}>Refresh</Button>
 {error&&<p role="alert" className="text-red-600">{error}</p>}
 {!rows.length&&<p>No pending attendance records.</p>}
 {rows.map(r=><section key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"><div><b>{r.crew_name}</b><p>{r.service_name||"Day attendance"}</p><p className="text-sm text-muted-foreground">{new Date(r.started_at).toLocaleString()} – {new Date(r.ended_at).toLocaleString()}</p><AttendanceOverlapDetails records={r.attendance_overlaps||[]} onCorrect={id=>{
  const other=r.attendance_overlaps?.find(o=>o.id===id);
  if(other?.end)setCorrection({id:other.id,started_at:other.start,ended_at:other.end,breaks:other.breaks,attendance_overlaps:[{id:r.id,start:r.started_at,end:r.ended_at,status:"Pending",breaks:r.breaks}]});
 }}/><details className="mt-2 text-sm"><summary className="cursor-pointer text-primary">Review service time references</summary>
 {r.services?.length ? r.services.map(s=><p key={s.id}>{s.title||"Service"} · {new Date(s.start).toLocaleString()} – {s.end?new Date(s.end).toLocaleString():"Running"}</p>):<p>No service timers recorded.</p>}</details></div><div className="flex gap-2">
 <Button variant="outline" disabled={busy} onClick={()=>setCorrection(r)}>Correct</Button>
 <FutureAttendanceNotice record={r} now={now}/>
 {!futureAttendanceMs(r,now)&&!r.attendance_overlaps?.length&&<Button disabled={busy} onClick={()=>void approve(r.id)}>Approve hours</Button>}
 </div></section>)}
 {correction&&<DelegatedAttendanceCorrection key={correction.id} record={correction} onClose={()=>setCorrection(null)} onSaved={()=>{toast.success("Correction saved");void load();}}/>}
 </main>;
}
