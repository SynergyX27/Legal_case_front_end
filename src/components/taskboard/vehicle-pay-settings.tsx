import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";

type Rates={vehicle:string;hourly:number;mpg:number;mileage:number;gallon:number;paid_drive:boolean;paid_break:boolean};
const field="mt-1 block min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground";
export function VehiclePaySettings({member}:{member:string}){
 const [rates,setRates]=useState<Rates|null>(),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  let live=true;const now=new Date(),start=new Date(+now-86400000);
  void api<{rates:Rates|null}>("/taskboard/field-clock/"+encodeURIComponent(member)+"?"+new URLSearchParams({start:start.toISOString(),end:now.toISOString()}))
   .then(r=>{if(live)setRates(r.rates);}).catch(e=>{if(live)setError(e.message);});
  return()=>{live=false;};
 },[member]);
 async function save(form:FormData){
  setBusy(true);setError("");
  try{
   const body={vehicle:String(form.get("vehicle")),hourly:Number(form.get("hourly")),mileage:Number(form.get("mileage")),mpg:Number(form.get("mpg")),gallon:Number(form.get("gallon")),paidDrive:form.has("drive"),paidBreak:form.has("break")};
   await api("/taskboard/field-clock/"+encodeURIComponent(member)+"/rates",{method:"PUT",body});
   setRates({...body,paid_drive:body.paidDrive,paid_break:body.paidBreak});toast.success("Vehicle and pay settings saved");
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <section className="grid gap-4 rounded-2xl border bg-card p-5 shadow-sm">
  <div><h2 className="text-lg font-semibold">Vehicle and pay settings</h2><p className="text-sm text-muted-foreground">Used for pay, mileage and fuel estimates.</p></div>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {rates===undefined&&!error?<p>Loading settings…</p>:<form key={member+JSON.stringify(rates)} className="grid gap-5" onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget));}}>
   <fieldset className="grid gap-3"><legend className="mb-2 text-sm font-semibold">Vehicle</legend>
    <label className="text-sm">Type, make and model<input className={field} name="vehicle" defaultValue={rates?.vehicle} required/></label>
    <div className="grid gap-3 sm:grid-cols-2">{[["mpg","Fuel efficiency (miles/gallon)"],["gallon","Fuel price ($/gallon)"]].map(([key,label])=><label key={key} className="text-sm">{label}<input className={field} name={key} type="number" min={key==="mpg"?0.01:0} step=".01" required defaultValue={rates?.[key as "mpg"|"gallon"]}/></label>)}</div>
   </fieldset>
   <fieldset className="grid gap-3 border-t pt-4"><legend className="text-sm font-semibold">Pay and reimbursement</legend>
    <div className="grid gap-3 sm:grid-cols-2">{[["hourly","Hourly pay ($/hour)"],["mileage","Mileage reimbursement ($/mile)"]].map(([key,label])=><label key={key} className="text-sm">{label}<input className={field} name={key} type="number" min="0" step=".01" required defaultValue={rates?.[key as "hourly"|"mileage"]}/></label>)}</div>
    <div className="flex flex-wrap gap-4"><label className="flex gap-2 text-sm"><input type="checkbox" name="drive" defaultChecked={rates?.paid_drive}/>Pay drive time</label><label className="flex gap-2 text-sm"><input type="checkbox" name="break" defaultChecked={rates?.paid_break}/>Pay break time</label></div>
   </fieldset>
   <Button disabled={busy}>{busy?"Saving…":"Save vehicle and pay settings"}</Button>
  </form>}
 </section>;
}
