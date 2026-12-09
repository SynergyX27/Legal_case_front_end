import {useState,useEffect} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
type Report={hours:Record<string,number>;miles:number;efficiency:number|null;pay:number|null;reimbursement:number|null;fuel:number|null;sites:number;rates:null|{vehicle:string;hourly:number;mpg:number;mileage:number;gallon:number;paid_break:boolean;paid_drive:boolean}};
type Trip={id:string;user_id:string;title:string;started_at:string;ended_at:string|null};
const cash=(n:number|null)=>n==null?"—":"$"+Number(n).toFixed(2);
export function FieldReport({people,groups,edit}:{people:{id:string;name:string}[];groups:{id:string;name:string}[];edit:boolean}){
 const [member,choose]=useState(people[0]?.id||""),[group,setGroup]=useState(""),[period,setPeriod]=useState("day");
 const [day,setDay]=useState(()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);});
 const [data,setData]=useState<Report>(),[last,setLast]=useState<Report>(),[costs,setCosts]=useState<{estimated:number|null;margin:number|null;costs:{revenue:number;supplies:number;other:number}|null}>(),[trips,setTrips]=useState<Trip[]>([]),[trip,select]=useState(""),[points,setPoints]=useState<{at:string;lat:number;lng:number}[]>([]);
 const [error,fail]=useState(""),[rev,refresh]=useState(0);
 useEffect(()=>{let live=true;setData(undefined);setLast(undefined);setCosts(undefined);setTrips([]);select("");fail("");
 const a=new Date(day+"T00:00:00");if(!member||isNaN(+a))return;
 const shift=(d:Date,k:number)=>{const v=new Date(d);if(period==="month")v.setMonth(v.getMonth()+k);else v.setDate(v.getDate()+k*(period==="week"?7:1));return v;};
 if(period==="week")a.setDate(a.getDate()-a.getDay());if(period==="month")a.setDate(1);
 const url=(a:Date,b:Date)=>"/taskboard/field-clock/"+encodeURIComponent(member)+"?"+new URLSearchParams({start:a.toISOString(),end:b.toISOString()});
 void Promise.all([api<Report>(url(a,shift(a,1))),api<Report>(url(shift(a,-1),a)),api<Trip[]>("/taskboard/drive")]).then(([d,p,t])=>{if(live){setData(d);setLast(p);setTrips(t.filter(x=>x.user_id===member));}}).catch(e=>{if(live)fail(e.message)});
 if(group&&period==="day")void api<NonNullable<typeof costs>>("/taskboard/field-costs/"+encodeURIComponent(group)+"?"+new URLSearchParams({day,start:a.toISOString(),end:shift(a,1).toISOString()})).then(c=>{if(live)setCosts(c)}).catch(e=>{if(live)fail(e.message)});
 return()=>{live=false};
 },[day,period,member,group,rev]);
 useEffect(()=>{let live=true;setPoints([]);if(trip)void api<typeof points>("/taskboard/drive/"+trip+"/points").then(p=>{if(live)setPoints(p)}).catch(e=>{if(live)fail(e.message)});return()=>{live=false};},[trip]);
 async function put(url:string,body:object){try{await api(url,{method:"PUT",body});refresh(n=>n+1);}catch(e){fail((e as Error).message);}}
 const entries=Object.entries(data?.hours??{}),total=entries.reduce((a,[,h])=>a+h,0);let angle=0;
 const colors=["#286e94","#d39742","#36856f","#8c939a"],stops=entries.map(([,h],i)=>{const start=angle;angle+=total?h/total*360:0;return colors[i]+" "+start+"deg "+angle+"deg";});
 return <section className="tb-panel space-y-4"><h2>Field clock</h2>
 <div className="flex flex-wrap gap-3"><label>Crew<select value={member} onChange={e=>choose(e.target.value)}>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <label>Date<input type="date" value={day} onChange={e=>setDay(e.target.value)}/></label><label>Period<select value={period} onChange={e=>setPeriod(e.target.value)}>{["day","week","month"].map(p=><option key={p}>{p}</option>)}</select></label></div>
 {error&&<p role="alert">{error}</p>}{data&&<><div className="flex items-center flex-wrap gap-4"><div aria-hidden className="h-24 w-24 rounded-full" style={{background:total?"conic-gradient("+stops.join(",")+")":"#ccc"}}/>{entries.map(([k,h])=><p key={k}>{k} <b>{h.toFixed(2)} h</b></p>)}</div>
 <p>{data.sites} sites · {data.miles.toFixed(1)} recorded miles · Efficiency {data.efficiency??"—"}% · Previous period {last?.efficiency??"—"}%</p>
 <p>Hourly pay {cash(data.rates?.hourly??null)} · Estimated pay {cash(data.pay)} · Reimbursement {cash(data.reimbursement)} · Fuel estimate {cash(data.fuel)}</p>
 {edit&&<details><summary>Vehicle and pay settings</summary><form className="grid gap-2" key={rev+member} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void put("/taskboard/field-clock/"+member+"/rates",{vehicle:f.get("vehicle"),hourly:Number(f.get("hourly")),mileage:Number(f.get("mileage")),mpg:Number(f.get("mpg")),gallon:Number(f.get("gallon")),paidDrive:f.has("drive"),paidBreak:f.has("break")});}}>
 <label>Vehicle type, make and model<input name="vehicle" required defaultValue={data.rates?.vehicle}/></label>{(["hourly","mileage","mpg","gallon"] as const).map((k,i)=><label key={k}>{["Hourly pay","Mileage reimbursement per mile","Miles per gallon","Price per gallon"][i]}<input name={k} type="number" min={k==="mpg"?0.01:0} step="0.01" required defaultValue={data.rates?.[k]}/></label>)}<label><input type="checkbox" name="drive" defaultChecked={data.rates?.paid_drive}/>Pay drive time</label><label><input type="checkbox" name="break" defaultChecked={data.rates?.paid_break}/>Pay break time</label><Button>Save rates</Button></form></details>}</>}
 {groups.length>0 && period==="day" && <><label>Group costs<select value={group} onChange={e=>setGroup(e.target.value)}><option value="">Choose group</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>{costs&&<>
 <p>Estimated group pay and mileage {cash(costs.estimated)} · Estimated margin {cash(costs.margin)}</p>
 {edit&&<form key={group+day+rev} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void put("/taskboard/field-costs/"+group,{day,revenue:Number(f.get("revenue")),supplies:Number(f.get("supplies")),other:Number(f.get("other"))});}}>{(["revenue","supplies","other"] as const).map(k=><label key={k}>{k} ($)<input name={k} required type="number" min="0" step=".01" defaultValue={costs.costs?.[k]}/></label>)}<Button>Save daily amounts</Button></form>}</>}</>}
 <h3>Recorded drives</h3>{trips.map(t=><Button variant="outline" key={t.id} onClick={()=>select(t.id)}>{t.title} · {new Date(t.started_at).toLocaleString()}</Button>)}
 {trip&&<details open><summary>{points.length} route positions</summary><ol className="max-h-44 overflow-auto">{points.map(p=><li key={p.at}>{new Date(p.at).toLocaleTimeString()} · {p.lat.toFixed(5)}, {p.lng.toFixed(5)}</li>)}</ol></details>}
 </section>
}
