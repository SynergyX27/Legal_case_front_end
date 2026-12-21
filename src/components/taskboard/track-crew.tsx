import {useEffect,useState} from "react";
import {MapPin} from "lucide-react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {LiveDriveMap,type DriveMapPoint} from "./live-drive-map";
type Drive={id:string;name:string;title:string;started_at:string;points:DriveMapPoint[]};
export function TrackCrew({assignment}:{assignment:string}){
 const [open,setOpen]=useState(false),[drives,setDrives]=useState<Drive[]>([]),[selected,setSelected]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(false);
 useEffect(()=>{if(!open)return;let live=true;let pending=false;
 setLoading(true);setError("");setDrives([]);setSelected("");
 async function refresh(){if(pending)return;pending=true;try{
 const rows=await api<Drive[]>("/taskboard/assignment-live-drive/"+encodeURIComponent(assignment));
 if(live){setDrives(rows);setSelected(id=>rows.some(r=>r.id===id)?id:rows[0]?.id||"");setError("");}
 }catch(e){if(live){setError((e as Error).message);setDrives([]);}}finally{pending=false;if(live)setLoading(false);}}
 void refresh();const timer=setInterval(()=>void refresh(),15000);
 return()=>{live=false;clearInterval(timer);};
 },[open,assignment]);
 const drive=drives.find(d=>d.id===selected);
 return <><Button type="button" variant="default" className="inline-flex gap-2 rounded-lg" onClick={()=>setOpen(true)}><MapPin className="size-4"/>Track crew member</Button>
 <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
 <DialogTitle>Track crew member</DialogTitle><DialogDescription>Live GPS for authorized viewers during this service’s drive.</DialogDescription>
 {loading&&<p>Loading drive location…</p>}{error&&<p role="alert">{error}</p>}
 {!loading&&!error&&!drives.length&&<p>No active drive for this service.</p>}
 {drives.length>1&&<select className="rounded border p-2" value={selected} onChange={e=>setSelected(e.target.value)}>{drives.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select>}
 {drive&&<><strong>{drive.name}</strong>
 {drive.points.length?<><LiveDriveMap points={drive.points} live driveTitle={drive.title||"Service drive"}/>
 <p className="text-xs text-muted-foreground">Last GPS update · {new Date(drive.points[drive.points.length-1].at).toLocaleString()}</p></>:<p>Waiting for GPS updates from the crew device.</p>}
 </>}
 </DialogContent></Dialog></>;
}
