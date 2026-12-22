import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
type Settings={thresholdOverride:number|null;timezone:string;multiplier:number[];rob:number[];increment:number;rounding:string;dailyHours:number;weeklyHours:number;fraction:number;points:Record<string,number>;dutyPoints:Record<string,number>;kpiAccept:number[];bonusEnabled:boolean};
type Data={day:string;settings:Settings;rank:string|null;kpi:number|null;score:number;threshold:number|null;rate:number;hourly:number|null;worked:string;eligible:string;base:string;incentive:string;approved_base:string;approved_incentive:string;bonusRate:number;average:string|null;history:{id:string;kind:string;points:string;reason:string;occurred_at:string;score_after:string}[];slots:{slot_start:string;ppi:string;kpi:string;threshold:string;incentive_amount:string;approved:boolean}[]};
const field="min-h-10 rounded-lg border bg-background px-3 text-sm";
export function CrewPpi({member}:{member:string}){
 const [period,setPeriod]=useState("day"),[day,setDay]=useState(""),[data,setData]=useState<Data>(),[error,setError]=useState(""),[busy,setBusy]=useState(false),[edit,setEdit]=useState(false),[revision,refresh]=useState(0);
 useEffect(()=>{let live=true;setError("");void api<Data>("/taskboard/ppi/"+encodeURIComponent(member)+"?"+new URLSearchParams({period,...(day?{date:day}:{})})).then(r=>{if(live){setData(r);if(!day)setDay(r.day);}}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[member,period,day,revision]);
 async function submit(path:string,method:string,body:unknown){setBusy(true);setError("");try{await api("/taskboard/ppi/"+path,{method,body});setEdit(false);refresh(x=>x+1);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 const money=(v:unknown)=>Number(v||0).toLocaleString("en-US",{style:"currency",currency:"USD"});
 return <section className="grid gap-4 rounded-2xl border bg-card p-5">
  <div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-xl font-semibold">PPI · Incentive pay</h2><p className="text-sm text-muted-foreground">Separate base pay and performance earnings. Completed 15-minute intervals are tracked.</p></div><Button variant="outline" onClick={()=>setEdit(!edit)}>{edit?"Close controls":"Manage PPI"}</Button></div>
  <div className="flex flex-wrap gap-2">{["day","week","month"].map(p=><Button key={p} variant={period===p?"default":"outline"} onClick={()=>setPeriod(p)}>{p}</Button>)}<input type="date" className={field} value={day} onChange={e=>setDay(e.target.value)}/><Button variant="outline" onClick={()=>refresh(x=>x+1)}>Refresh</Button></div>
  {error&&<p role="alert" className="text-destructive">{error}</p>}
  {data&&<>
   <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Base pay",money(data.base)],["PPI incentive",money(data.incentive)],["Approved incentive",money(data.approved_incentive)],["Eligible hours",(Number(data.eligible)/3600).toFixed(2)]].map(([k,v])=><div key={k} className="rounded-xl border bg-muted/30 p-4"><p className="text-xs text-muted-foreground">{k}</p><strong className="text-xl">{v}</strong></div>)}</div>
   <p className="text-sm">Class {data.rank||"unassigned"} · KPI {data.kpi??"unavailable"} · PPI {data.score.toFixed(2)} · Threshold {data.threshold??"ineligible"} · {money(data.rate)}/hour incentive</p>
   {data.settings.bonusEnabled&&<p>Separate estimated bonus {money(Number(data.base)*data.bonusRate)} ({(data.bonusRate*100).toFixed(0)}%)</p>}
   {edit&&<div className="grid gap-4 rounded-xl border p-4">
    <form className="grid gap-3" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void submit(encodeURIComponent(member)+"/settings","PUT",{reason:f.get("reason"),settings:{rank:f.get("rank"),dailyHours:Number(f.get("daily")),weeklyHours:Number(f.get("weekly")),fraction:Number(f.get("fraction")),increment:Number(f.get("increment")),rob:[Number(f.get("c1")),Number(f.get("c2")),Number(f.get("c3"))],multiplier:[0,1,2,3].map(i=>Number(f.get("m"+i))),rounding:f.get("rounding"),thresholdOverride:f.get("threshold")===""?null:Number(f.get("threshold")),dutyPoints:Object.fromEntries(["SET-1","SET-2","TRA","VAL","LOC"].map(k=>[k,Number(f.get("duty"+k))]))}});}}>
     <h3 className="font-semibold">Member earning settings</h3>
     <div className="grid gap-3 sm:grid-cols-3">
      <label>Threshold override (blank = automatic)<input className={field} name="threshold" type="number" min="0" max="100" step=".01" defaultValue={data.settings.thresholdOverride??""}/></label>
      <label>Class<select className={field} name="rank" defaultValue={data.rank||"C1"}>{["C1","C2","C3"].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Daily hours<input className={field} name="daily" type="number" min="1" max="12" step=".25" defaultValue={data.settings.dailyHours}/></label>
      <label>Weekly hours<input className={field} name="weekly" type="number" min="0" max="84" step=".25" defaultValue={data.settings.weeklyHours}/></label>
      <label>Daily fraction<select className={field} name="fraction" defaultValue={data.settings.fraction}>{[0,.25,.5,.75,1].map(x=><option key={x} value={x}>{x*100}%</option>)}</select></label>
      <label>Point increment<select className={field} name="increment" defaultValue={data.settings.increment}>{[.5,.75,1,1.5].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Rounding<select className={field} name="rounding" defaultValue={data.settings.rounding}><option value="proportional">Proportional</option><option value="whole">Whole increments</option></select></label>
      {data.settings.rob.map((x,i)=><label key={i}>C{i+1} $ per increment<input className={field} name={"c"+(i+1)} type="number" min="0" max=".5" step=".01" defaultValue={x}/></label>)}
      {data.settings.multiplier.map((x,i)=><label key={i}>MR · KPI {80-i*5}+<input className={field} name={"m"+i} type="number" min="0" max="10" step=".01" defaultValue={x}/></label>)}
     </div>
     <div className="grid gap-3 sm:grid-cols-3">{Object.entries(data.settings.dutyPoints).map(([k,v])=><label key={k}>{k} DSG points<input className={field} name={"duty"+k} type="number" min="-100" max="100" step=".01" defaultValue={v}/></label>)}</div>
     <input className={field} name="reason" required minLength={3} placeholder="Reason for change"/><Button disabled={busy}>Save member settings</Button>
    </form>
    <form className="grid gap-2 border-t pt-3" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void submit(encodeURIComponent(member)+"/adjust","POST",{points:Number(f.get("points")),reason:f.get("reason"),requestId:crypto.randomUUID()});}}><h3 className="font-semibold">Adjust daily PPI</h3><input className={field} name="points" type="number" min="-100" max="100" step=".01" required placeholder="Points (+ or −)"/><input className={field} name="reason" required minLength={3} placeholder="Reason"/><Button disabled={busy}>Record adjustment</Button></form>
   </div>}
   {edit&&<PpiPolicyControls member={member} settings={data.settings} onSaved={()=>refresh(x=>x+1)}/>}
   <details><summary className="cursor-pointer font-semibold">PPI event history ({data.history.length})</summary>{data.history.map(r=><p key={r.id} className="border-b py-2 text-sm">{new Date(r.occurred_at).toLocaleString()} · {r.kind} · {r.points} points · {r.reason}</p>)}</details>
   <details><summary className="cursor-pointer font-semibold">15-minute earnings history</summary><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{["Time","PPI","KPI","Threshold","Incentive","Status"].map(x=><th className="p-2" key={x}>{x}</th>)}</tr></thead><tbody>{data.slots.map(r=><tr className="border-t" key={r.slot_start}><td>{new Date(r.slot_start).toLocaleString()}</td><td>{r.ppi}</td><td>{r.kpi??"—"}</td><td>{r.threshold??"—"}</td><td>{money(r.incentive_amount)}</td><td>{r.approved?"Approved":"Provisional"}</td></tr>)}</tbody></table></div></details>
  </>}
 </section>;
}

export function PpiPolicyControls({member,settings,onSaved}:{member:string;settings:Settings;onSaved:()=>void}){
 const [error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function save(path:string,method:string,body:unknown){setBusy(true);setError("");try{await api("/taskboard/ppi/"+path,{method,body});onSaved();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 const read=(f:FormData)=>({thresholdOverride:f.get("threshold")===""?null:Number(f.get("threshold")),dailyHours:Number(f.get("daily")),weeklyHours:Number(f.get("weekly")),fraction:Number(f.get("fraction")),increment:Number(f.get("increment")),rounding:f.get("rounding"),bonusEnabled:f.has("bonus")});
 return <details className="rounded-xl border p-3"><summary className="cursor-pointer font-semibold">Daily and weekly policy overrides</summary>
  <form className="mt-3 grid gap-3" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void save("period-settings","PUT",{member:f.has("global")?null:member,period:f.get("period"),starts:f.get("date"),settings:read(f),reason:f.get("reason")});}}>
   <div className="grid gap-3 sm:grid-cols-3">
    <label>Threshold override<input className={field} name="threshold" type="number" min="0" max="100" step=".01" placeholder="Automatic"/></label>
    <label>Period<select className={field} name="period"><option value="day">Day</option><option value="week">Week starting Monday</option></select></label>
    <label>Start date<input className={field} name="date" type="date" required/></label>
    <label>Daily hours<input className={field} name="daily" type="number" min="1" max="12" step=".25" defaultValue={settings.dailyHours}/></label>
    <label>Weekly hours<input className={field} name="weekly" type="number" min="0" max="84" step=".25" defaultValue={settings.weeklyHours}/></label>
    <label>Eligible fraction<select className={field} name="fraction" defaultValue={settings.fraction}>{[0,.25,.5,.75,1].map(v=><option key={v} value={v}>{v*100}%</option>)}</select></label>
    <label>Increment<select className={field} name="increment" defaultValue={settings.increment}>{[.5,.75,1,1.5].map(v=><option key={v} value={v}>{v}</option>)}</select></label>
    <label>Rounding<select className={field} name="rounding" defaultValue={settings.rounding}><option value="proportional">Proportional</option><option value="whole">Whole increments</option></select></label>
   </div>
   <label><input type="checkbox" name="global"/> Apply to all crew (owner only)</label>
   <label><input type="checkbox" name="bonus" defaultChecked={settings.bonusEnabled}/> Enable separate estimated percentage bonus</label>
   <input className={field} name="reason" placeholder="Reason for policy override" required minLength={3}/>
   <Button disabled={busy}>Save period policy</Button>
  </form>
  <form className="mt-4 grid gap-3 border-t pt-3" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void save("settings","PUT",{settings:{timezone:f.get("timezone"),points:Object.fromEntries(Object.keys(settings.points).map(k=>[k,Number(f.get(k))])),kpiAccept:[0,1,2].map(i=>Number(f.get("k"+i)))},reason:f.get("reason")});}}>
   <h3 className="font-semibold">Global scoring policy · owner only</h3>
   <label>Time zone<input className={field} name="timezone" required defaultValue={settings.timezone}/></label>
   <div className="grid gap-3 sm:grid-cols-3">{Object.entries(settings.points).map(([k,v])=><label key={k}>{k}<input className={field} name={k} type="number" min="-100" max="100" step=".01" defaultValue={v}/></label>)}
    {settings.kpiAccept.map((v,i)=><label key={i}>KPI acceptance band {i+1}<input className={field} name={"k"+i} type="number" min="-4" max="5" step=".1" defaultValue={v}/></label>)}</div>
   <input className={field} name="reason" required minLength={3} placeholder="Reason for global policy change"/><Button disabled={busy}>Save global policy</Button>
  </form>{error&&<p role="alert" className="text-destructive">{error}</p>}
 </details>;
}
