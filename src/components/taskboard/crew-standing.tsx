import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";
type Event={id:string;kind:string;amount:string;category:string|null;reason:string;created_at:string;resolved_at:string|null;requirements:string[]};
type Standing={score:number|null;status:string;color:string;rank:string|null;recovery:number;inactivityDays:number;violations:Event[];history:Event[];counts:{category:string;day:number;week:number;month:number;year:number}[]};
export function CrewStandingPanel({member}:{member:string}){
 const [data,setData]=useState<Standing>(),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const url="/taskboard/standing/"+encodeURIComponent(member);
 async function load(){try{setData(await api<Standing>(url));setError("");}catch(e){setError((e as Error).message);}}
 useEffect(()=>{void load();},[member]);
 async function send(path:string,method:string,body:unknown){setBusy(true);try{await api(url+path,{method,body});await load();toast.success("Crew standing updated");}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}
 if(error)return <p role="alert">{error}</p>;
 if(!data)return <p>Loading crew standing…</p>;
 return <section className="space-y-4">
 <div className="rounded-xl border p-4"><strong style={{color:data.color}}>{data.score??"—"}% · {data.status}</strong><p>Rank {data.rank||"Unassigned"}</p></div>
 <form className="tb-panel" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void send("","PUT",{rank:f.get("rank")||null,recovery:Number(f.get("recovery")),inactivityDays:Number(f.get("days"))});}}>
 <label>Management rank<select name="rank" defaultValue={data.rank||""}><option value="">Unassigned</option>{["C1","C2","C3","L1","L2","L3"].map(r=><option key={r}>{r}</option>)}</select></label>
 <label>Daily recovery points<input name="recovery" type="number" min=".1" max="1" step=".1" defaultValue={data.recovery} required/></label>
 <label>Inactive after days<input name="days" type="number" min="1" max="365" defaultValue={data.inactivityDays} required/></label>
 <Button disabled={busy}>Save standing settings</Button></form>
 <form className="tb-panel" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void send("/adjust","POST",{amount:Number(f.get("amount")),reason:f.get("reason")});}}>
 <label>Adjust KPI (−20 to +20)<input name="amount" type="number" min="-20" max="20" step=".1" required/></label><label>Reason<input name="reason" minLength={3} required/></label><Button disabled={busy}>Apply adjustment</Button></form>
 <form className="tb-panel" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void send("/violation","POST",{category:f.get("category"),reason:f.get("reason"),deduction:Number(f.get("deduction")),requirements:String(f.get("requirements")||"").split("\n").map(x=>x.trim()).filter(Boolean)});}}>
 <label>Violation type<input name="category" placeholder="Late arrival, missing photos…" required/></label><label>Reason<input name="reason" minLength={3} required/></label><label>KPI deduction<input name="deduction" type="number" min="0" max="20" step=".1" defaultValue="0" required/></label><label>Required actions (one per line)<textarea name="requirements"/></label><Button disabled={busy}>Record violation</Button></form>
 {data.violations.map(v=><form key={v.id} className="tb-panel" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void send("/resolve/"+v.id,"POST",{reason:f.get("reason"),waive:true});}}><strong>{v.category}</strong><p>{v.reason}</p><label>Management resolution reason<input name="reason" minLength={3} required/></label><Button disabled={busy}>Clear restriction</Button></form>)}
 <h3>Violation totals</h3>{data.counts.map(c=><p key={c.category}>{c.category} · 24h {c.day} · 7d {c.week} · 30d {c.month} · 365d {c.year}</p>)}
 <h3>Standing history</h3>{data.history.map(h=><p key={h.id} className="text-sm">{new Date(h.created_at).toLocaleString()} · {h.kind} · {h.reason}</p>)}
 </section>;
}
