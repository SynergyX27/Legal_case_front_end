import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {can} from "@/lib/access";
import type {User} from "@/lib/domain";
import {Button} from "@/components/ui/button";
import {EmployeeOnboardingPanel} from "./employee-onboarding";
import type {Settings} from "./crew-ppi";
type Pay={hourly:number;mileage:number;paidDrive:boolean;paidBreak:boolean;mpg:number|null;gallon:number|null;rank:string};
const field="min-h-10 w-full rounded-lg border bg-background px-3 text-sm";
export function CrewDefaults({me}:{me:User|null|undefined}){
 const manage=can(me,"crew.edit")&&can(me,"ppi.manage");
 const [pay,setPay]=useState<Pay>(),[settings,setSettings]=useState<Settings>(),[error,setError]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function load(){
  if(!manage)return;
  try{const [p,s]=await Promise.all([api<Pay>("/onboarding/crew-defaults"),api<Settings>("/taskboard/ppi/settings")]);setPay(p);setSettings(s);}
  catch(e){setError((e as Error).message);}
 }
 useEffect(()=>{void load();},[manage,me?.id]);
 async function run(fn:()=>Promise<unknown>,success:string){
  setBusy(true);setError("");setMessage("");
  try{await fn();await load();setMessage(success);}catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 if(!manage&&!can(me,"onboarding.templates"))return null;
 const num=(f:FormData,k:string)=>Number(f.get(k));
 return <details className="rounded-2xl border bg-card p-5">
  <summary className="cursor-pointer font-semibold">Crew defaults</summary>
  <div className="mt-4 grid gap-5">
   <p className="text-sm text-muted-foreground">New crew receive these settings at registration or creation. Existing individual settings stay unchanged.</p>
   {error&&<p role="alert" className="text-destructive">{error}</p>}{message&&<p role="status">{message}</p>}
   {manage&&pay&&settings&&<>
    <form key={JSON.stringify(pay)} className="grid gap-3 rounded-xl border p-4" onSubmit={e=>{
     e.preventDefault();const f=new FormData(e.currentTarget);
     void run(()=>api("/onboarding/crew-defaults",{method:"PUT",body:{hourly:num(f,"hourly"),mileage:num(f,"mileage"),paidDrive:f.has("drive"),paidBreak:f.has("break"),rank:f.get("rank"),mpg:f.get("mpg")===""?null:num(f,"mpg"),gallon:f.get("gallon")===""?null:num(f,"gallon")}}),"Pay and class defaults saved.");
    }}>
     <h3 className="font-semibold">Pay and vehicle defaults</h3>
     <p className="text-sm text-muted-foreground">Confirm pay rates before creating production accounts. Vehicle identity is entered individually.</p>
     <div className="grid gap-3 sm:grid-cols-2">
      {([["hourly","Hourly pay ($)"],["mileage","Mileage ($/mile)"],["mpg","Fuel efficiency (MPG)"],["gallon","Fuel price ($/gallon)"]] as const).map(([key,label])=><label key={key}>{label}<input className={field} name={key} type="number" min={key==="mpg"?".01":"0"} step=".01" required={key==="hourly"||key==="mileage"} defaultValue={pay[key]??""}/></label>)}
      <label>Starting class<select className={field} name="rank" defaultValue={pay.rank||"C1"}>{["C1","C2","C3"].map(r=><option key={r}>{r}</option>)}</select></label>
     </div>
     <label><input type="checkbox" name="drive" defaultChecked={pay.paidDrive}/> Pay drive time</label>
     <label><input type="checkbox" name="break" defaultChecked={pay.paidBreak}/> Pay break time</label>
     <Button disabled={busy}>Save pay defaults</Button>
    </form>
    <form key={JSON.stringify(settings)} className="grid gap-3 rounded-xl border p-4" onSubmit={e=>{
     e.preventDefault();const f=new FormData(e.currentTarget);
     const settingsUpdate={startingKpi:num(f,"startingKpi"),timezone:f.get("timezone"),dailyHours:num(f,"dailyHours"),weeklyHours:num(f,"weeklyHours"),fraction:num(f,"fraction"),increment:num(f,"increment"),rounding:f.get("rounding"),thresholdOverride:f.get("threshold")===""?null:num(f,"threshold"),bonusEnabled:f.has("bonus"),
      rob:[0,1,2].map(i=>num(f,"rob"+i)),multiplier:[0,1,2,3].map(i=>num(f,"m"+i)),
      points:Object.fromEntries(Object.keys(settings.points).map(k=>[k,num(f,"point"+k)])),dutyPoints:Object.fromEntries(Object.keys(settings.dutyPoints).map(k=>[k,num(f,"duty"+k)])),kpiAccept:[0,1,2].map(i=>num(f,"k"+i))};
     void run(()=>api("/taskboard/ppi/settings",{method:"PUT",body:{settings:settingsUpdate,reason:f.get("reason")}}),"Scoring defaults saved for new crew.");
    }}>
     <h3 className="font-semibold">Global scoring policy</h3>
     <div className="grid gap-3 sm:grid-cols-3">
      <label>Starting KPI<input className={field} name="startingKpi" type="number" min="0" max="100" step=".1" required defaultValue={settings.startingKpi??75}/></label>
      <label>Time zone<input className={field} name="timezone" required defaultValue={settings.timezone}/></label>
      {([["dailyHours",1,12],["weeklyHours",0,84]] as const).map(([k,min,max])=><label key={k}>{k}<input className={field} name={k} type="number" min={min} max={max} step=".25" defaultValue={settings[k]}/></label>)}
      <label>Threshold override<input className={field} name="threshold" type="number" min="0" max="100" step=".01" defaultValue={settings.thresholdOverride??""} placeholder="Automatic"/></label>
      <label>Eligible fraction<select className={field} name="fraction" defaultValue={settings.fraction}>{[0,.25,.5,.75,1].map(v=><option key={v} value={v}>{v*100}%</option>)}</select></label>
      <label>Point increment<select className={field} name="increment" defaultValue={settings.increment}>{[.5,.75,1,1.5].map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Rounding<select className={field} name="rounding" defaultValue={settings.rounding}><option value="proportional">Proportional</option><option value="whole">Whole</option></select></label>
      {settings.rob.map((v,i)=><label key={i}>C{i+1} $ per increment<input className={field} name={"rob"+i} type="number" min="0" max=".5" step=".01" defaultValue={v}/></label>)}
      {settings.multiplier.map((v,i)=><label key={i}>KPI multiplier {i+1}<input className={field} name={"m"+i} type="number" min="0" max="10" step=".01" defaultValue={v}/></label>)}
      {settings.kpiAccept.map((v,i)=><label key={i}>Acceptance band {i+1}<input className={field} name={"k"+i} type="number" min="-4" max="5" step=".1" defaultValue={v}/></label>)}
     </div>
     <h4 className="font-semibold">Scoring points</h4>
     <div className="grid gap-3 sm:grid-cols-3">{Object.entries(settings.points).map(([k,v])=><label key={k}>{k}<input className={field} name={"point"+k} type="number" min="-100" max="100" step=".01" defaultValue={v}/></label>)}
      {Object.entries(settings.dutyPoints).map(([k,v])=><label key={k}>{k}<input className={field} name={"duty"+k} type="number" min="-100" max="100" step=".01" defaultValue={v}/></label>)}</div>
     <label><input type="checkbox" name="bonus" defaultChecked={settings.bonusEnabled}/> Show draft bonus estimate</label>
     <input className={field} name="reason" required minLength={3} placeholder="Reason for scoring changes"/>
     <Button disabled={busy}>Save scoring defaults</Button>
    </form>
    <div className="rounded-xl border p-4"><h3 className="font-semibold">Fill missing settings</h3><p className="my-2 text-sm text-muted-foreground">Fill missing pay and scoring values for existing crew. Saved values and earnings history are retained.</p>
     <Button variant="outline" disabled={busy} onClick={()=>{if(window.confirm("Fill missing defaults for all existing crew?"))void run(()=>api("/onboarding/crew-defaults/fill-missing",{method:"POST",body:{}}),"Missing settings filled.");}}>Apply to missing values</Button>
    </div>
   </>}
   <EmployeeOnboardingPanel me={me} templatesOnly/>
  </div>
 </details>;
}
