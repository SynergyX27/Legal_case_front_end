import {useState} from "react";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
export type IncidentReport={id:string;reason:string;submitted_at:string;member?:string};
export function IncidentHistory({reports,legacy,legacyAt,member}:{reports?:IncidentReport[];legacy?:string|null;legacyAt?:string|null;member?:string}){
 const [open,setOpen]=useState(false);
 const entries=reports?.length?reports:legacy?[{id:"legacy",reason:legacy,submitted_at:legacyAt||""}]:[];
 return <>
  <Button type="button" variant="outline" size="sm" onClick={()=>setOpen(true)}>View incident reports ({entries.length})</Button>
  <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[85vh] overflow-y-auto">
   <DialogTitle>Travel incident reports</DialogTitle>
   <DialogDescription>{member?member+" · ":""}Submitted delay reasons and incident details.</DialogDescription>
   {!entries.length&&<p className="text-sm text-muted-foreground">No reports submitted yet.</p>}
   {entries.map((r,i)=><article key={r.id} className="grid gap-2 rounded-xl border p-4">
    <strong>Report {entries.length-i}</strong>
    <time className="text-xs text-muted-foreground" dateTime={r.submitted_at||undefined}>{r.submitted_at?new Date(r.submitted_at).toLocaleString():"Time unavailable"}</time>
    <p className="whitespace-pre-wrap break-words text-sm">{r.reason}</p>
   </article>)}
   <Button variant="outline" onClick={()=>setOpen(false)}>Close</Button>
  </DialogContent></Dialog>
 </>;
}
