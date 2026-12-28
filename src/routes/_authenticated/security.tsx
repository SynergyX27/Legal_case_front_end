import {AvailabilityReviews,VisitReviews,GapReviews} from "@/components/taskboard/security-reviews";
import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {useWorkdayGpsEnabled} from "@/lib/use-workday-gps";
import {useMe} from "@/lib/store";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {ServiceLocationPicker,type ServicePoint} from "@/components/taskboard/service-location-picker";
import {ServiceLocationsMap} from "@/components/taskboard/service-locations-map";
import {MapPin,ShieldCheck} from "lucide-react";
import {toast} from "sonner";
export const Route=createFileRoute("/_authenticated/security")({component:Security});
type LocationRow={id:string;title:string;date:string;address:string;point:ServicePoint|null};
function Security(){
 const me=useMe();
 const workdayGpsEnabled=useWorkdayGpsEnabled();
 const manager=me?.role==="manager";
 const tabs=[["gaps","GPS gap reports"],["availability","Availability requests"],["visits","Site visits"],["locations","Service locations"]]
  .filter(([id])=>(!manager||id==="gaps")&&(workdayGpsEnabled||!["gaps","visits"].includes(id)));
 const [tab,setTab]=useState(()=>new URLSearchParams(window.location.search).get("section")||"gaps");
 const [rows,setRows]=useState<LocationRow[]>([]),[page,setPage]=useState(1),[next,setNext]=useState(false),[search,setSearch]=useState(""),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [view,setView]=useState<LocationRow|null>(null),[busy,setBusy]=useState("");
 const active=tabs.some(([id])=>id===tab)?tab:(tabs[0]?.[0]||"");
 useEffect(()=>{if(me?.role!=="owner"||active!=="locations")return;let live=true;setLoading(true);setError("");
 const t=setTimeout(()=>{api<{rows:LocationRow[];hasNext:boolean}>("/taskboard/security/service-locations?"+new URLSearchParams({page:String(page),search})).then(r=>{if(live){setRows(r.rows);setNext(r.hasNext);}}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setLoading(false);});},200);
 return()=>{live=false;clearTimeout(t);};},[page,search,me?.role,active]);
 async function mark(row:LocationRow){setBusy(row.id);try{
  const r=await api<{point:ServicePoint}>("/taskboard/security/service-locations/"+encodeURIComponent(row.id)+"/mark",{method:"POST",body:{}});
  setRows(v=>v.map(x=>x.id===row.id?{...x,point:r.point}:x));setView(v=>v?.id===row.id?{...v,point:r.point}:v);toast.success("Service location marked");
 }catch(e){toast.error((e as Error).message);}finally{setBusy("");}}
 if(!manager&&(me?.role!=="owner" || (me.roleProfile && me.roleProfile!=="super_admin")))return <p>Office access required.</p>;
 if(!tabs.length)return <p className="text-sm text-muted-foreground">Workday GPS reports are currently disabled.</p>;
 return <main className="mx-auto grid max-w-6xl gap-5 pb-10">
  <header className="rounded-2xl border bg-card p-6"><div className="flex items-center gap-2 text-primary"><ShieldCheck size={20}/><span className="text-xs font-bold uppercase tracking-widest">Management</span></div><h1 className="mt-2 text-3xl font-semibold">Security</h1><p className="mt-2 text-sm text-muted-foreground">Review service addresses and saved GPS locations. Mark older services to locate them on Google Maps.</p></header>
  <nav className="flex flex-wrap gap-2 rounded-xl border bg-card p-3" aria-label="Security sections">
   {tabs.map(([id,label])=><Button key={id} variant={active===id?"default":"outline"} onClick={()=>setTab(id)}>{label}</Button>)}
  </nav>
  {active==="availability"&&<AvailabilityReviews/>}
  {active==="visits"&&<VisitReviews/>}
  {active==="gaps"&&<GapReviews/>}
  {active==="locations"&&<section className="grid gap-3 rounded-2xl border bg-card p-4"><h2 className="font-semibold">Service locations</h2>
   <ServiceLocationsMap locations={rows}/>
   <p className="text-xs text-muted-foreground">Map shows marked locations on this page.</p>
   <input className="rounded-lg border bg-background p-2 text-sm" placeholder="Search service or address" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/>
   {loading&&<p>Loading locations…</p>}{error&&<p role="alert">{error}</p>}
   {!loading&&!rows.length&&<p>No matching services.</p>}
   {rows.map(row=><article key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
    <div className="grid gap-1"><strong>{row.title||"Service"}</strong><span className="text-sm">{row.address||"Address missing"}</span><span className="text-xs text-muted-foreground">{row.date} · {row.point?"GPS marked":"Not marked"}</span></div>
    <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={()=>setView(row)}><MapPin size={15}/> View location</Button>
    {!row.point&&<Button disabled={!!busy||!row.address} onClick={()=>void mark(row)}>{busy===row.id?"Marking…":"Mark on map"}</Button>}</div>
   </article>)}
   <div className="flex justify-between"><Button variant="outline" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</Button><span>Page {page}</span><Button variant="outline" disabled={!next} onClick={()=>setPage(page+1)}>Next</Button></div>
  </section>}
  <Dialog open={!!view} onOpenChange={open=>{if(!open)setView(null);}}><DialogContent className="max-w-2xl">
   <DialogTitle>{view?.title||"Service location"}</DialogTitle><DialogDescription>{view?.address}</DialogDescription>
   {view&&<ServiceLocationPicker address={view.address} point={view.point} readOnly/>}
   {view&&!view.point&&<Button disabled={!!busy||!view.address} onClick={()=>void mark(view)}>Mark on map</Button>}
  </DialogContent></Dialog>
 </main>;
}
