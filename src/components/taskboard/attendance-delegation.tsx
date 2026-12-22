import {useCallback,useEffect,useState} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";
type Entry={id:string;crew_name:string;service_name:string|null;started_at:string;ended_at:string;services?:{id:string;title:string;start:string;end:string|null;status:string}[]};
export function AttendanceDelegation(){
 const [rows,setRows]=useState<Entry[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{try{setRows(await api<Entry[]>("/taskboard/attendance-review"));setError("");}catch(e){setError((e as Error).message);}},[]);
 useEffect(()=>{void load();},[load]);
 async function approve(id:string){setBusy(true);try{await api("/taskboard/time/"+encodeURIComponent(id)+"/review",{method:"POST",body:{}});toast.success("Attendance approved");await load();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <main className="mx-auto max-w-5xl space-y-4 p-6"><h1 className="text-2xl font-semibold">Attendance approvals</h1>
 <p className="text-sm text-muted-foreground">Approve day attendance for payroll. Service times are shown for reference.</p>
 <Button variant="outline" disabled={busy} onClick={()=>void load()}>Refresh</Button>
 {error&&<p role="alert" className="text-red-600">{error}</p>}
 {!rows.length&&<p>No pending attendance records.</p>}
 {rows.map(r=><section key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"><div><b>{r.crew_name}</b><p>{r.service_name||"Day attendance"}</p><p className="text-sm text-muted-foreground">{new Date(r.started_at).toLocaleString()} – {new Date(r.ended_at).toLocaleString()}</p><details className="mt-2 text-sm"><summary className="cursor-pointer text-primary">Review service time references</summary>
 {r.services?.length ? r.services.map(s=><p key={s.id}>{s.title||"Service"} · {new Date(s.start).toLocaleString()} – {s.end?new Date(s.end).toLocaleString():"Running"}</p>):<p>No service timers recorded.</p>}</details></div><Button disabled={busy} onClick={()=>void approve(r.id)}>Approve hours</Button></section>)}</main>;
}
