import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";

type Rates={vehicle:string|null;hourly:number|null;mpg:number|null;mileage:number|null;gallon:number|null;paid_drive:boolean;paid_break:boolean};
const field="mt-1 block min-h-11 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground";

export function VehiclePaySettings({member,section="pay"}:{member:string;section?:"pay"|"vehicle"}){
 const [rates,setRates]=useState<Rates|null>(),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  let live=true;const now=new Date(),start=new Date(+now-86400000);
  setRates(undefined);setError("");
  void api<{rates:Rates|null}>("/taskboard/field-clock/"+encodeURIComponent(member)+"?"+new URLSearchParams({start:start.toISOString(),end:now.toISOString()}))
   .then(r=>{if(live)setRates(r.rates);}).catch(e=>{if(live)setError(e.message);});
  return()=>{live=false;};
 },[member]);
 async function save(form:FormData){
  setBusy(true);setError("");
  try{
   if(section==="pay"){
    const body={hourly:Number(form.get("hourly")),mileage:form.get("mileage")===""?null:Number(form.get("mileage")),paidDrive:form.has("drive"),paidBreak:form.has("break")};
    await api("/taskboard/crew-pay/"+encodeURIComponent(member),{method:"PATCH",body});
    setRates(r=>({vehicle:null,mpg:null,gallon:null,...r,...body,paid_drive:body.paidDrive,paid_break:body.paidBreak}));
   }else{
    const body={vehicle:String(form.get("vehicle")),mpg:Number(form.get("mpg")),gallon:Number(form.get("gallon"))};
    await api("/taskboard/crew-vehicle/"+encodeURIComponent(member),{method:"PATCH",body});
    setRates(r=>({hourly:null,mileage:null,paid_drive:false,paid_break:false,...r,...body}));
   }
   toast.success(section==="pay"?"Pay settings saved":"Vehicle settings saved");
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <section className="grid gap-4 rounded-2xl border bg-card p-5 shadow-sm">
  <div><h2 className="text-lg font-semibold">{section==="pay"?"Base pay settings":"Vehicle settings"}</h2>
   <p className="text-sm text-muted-foreground">{section==="pay"?"Set the crew member’s hourly pay and paid time rules. Attendance is reviewed separately.":"Manage vehicle and fuel information for travel estimates."}</p></div>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {rates===undefined?<p>Settings unavailable or loading.</p>:<form key={member+section+JSON.stringify(rates)} className="grid gap-4" onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget));}}>
   {section==="pay"?<>
    <label className="text-sm">Base hourly pay ($/hour)<input className={field} name="hourly" type="number" min="0" step=".01" required defaultValue={rates?.hourly??""}/></label>
    <label className="text-sm">Mileage reimbursement ($/mile)<input className={field} name="mileage" type="number" min="0" step=".01" defaultValue={rates?.mileage??""}/></label>
    <label className="flex gap-2 text-sm"><input type="checkbox" name="drive" defaultChecked={rates?.paid_drive}/>Pay drive time</label>
    <label className="flex gap-2 text-sm"><input type="checkbox" name="break" defaultChecked={rates?.paid_break}/>Pay break time</label>
   </>:<>
    <label className="text-sm">Type, make and model<input className={field} name="vehicle" required defaultValue={rates?.vehicle??""}/></label>
    <label className="text-sm">Fuel efficiency (miles/gallon)<input className={field} name="mpg" type="number" min=".01" step=".01" required defaultValue={rates?.mpg??""}/></label>
    <label className="text-sm">Fuel price ($/gallon)<input className={field} name="gallon" type="number" min="0" step=".01" required defaultValue={rates?.gallon??""}/></label>
   </>}
   <Button disabled={busy}>{busy?"Saving…":section==="pay"?"Save pay settings":"Save vehicle settings"}</Button>
  </form>}
 </section>;
}
