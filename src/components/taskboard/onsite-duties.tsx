import {Button} from "@/components/ui/button";
import {Camera, CheckCircle2, ClipboardCheck, Clock3, FileText} from "lucide-react";
import {onsiteGroups,type OnsiteDuties,type OnsiteProgress} from "@/lib/onsite-duties";

type Props={
 duties:OnsiteDuties; progress:OnsiteProgress; crew:string[]; user:string; lead:string;
 manage:boolean; closed:boolean; busy:boolean; name:(id:string)=>string;
 assign:(kind:string,member:string|null)=>void;
 complete:(kind:string)=>void;
 upload:(kind:string,files:FileList)=>void;
 view:(id:string)=>void;
};
export function OnsiteDutiesPanel({duties,progress,crew,user,lead,manage,closed,busy,name,assign,complete,upload,view}:Props){
 return <section className="tb-panel space-y-4" aria-label="Onsite duties">
  <header className="flex flex-wrap items-center justify-between gap-3">
   <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary"><ClipboardCheck size={20}/></span>
    <div><h3 className="!mb-0">Onsite duties</h3><p className="text-sm text-muted-foreground">Required before assignment completion</p></div>
   </div><span className="rounded-full bg-muted px-3 py-1 text-sm font-semibold">{progress.completed}/{progress.total} completed</span>
  </header>
  <div role="progressbar" aria-label="Onsite completion" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.completed} className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{width:progress.completed/progress.total*100+"%"}}/></div>
  {!Object.keys(duties).length&&<p className="text-sm text-muted-foreground">No onsite duties assigned to you.</p>}
  {onsiteGroups.map(group=>{
   const visible=group.duties.filter(d=>duties[d.kind]);
   if(!visible.length)return null;
   return <div key={group.label} className="overflow-hidden rounded-xl border">
    <h4 className="border-b bg-muted/50 px-4 py-3 text-sm font-semibold">{group.label}</h4>
    <div className="divide-y">{visible.map(def=>{
      const duty=duties[def.kind]!;
      const mine=duty.member===user, done=!!duty.completedAt, editable=mine&&!closed&&!done;
      return <article key={def.kind} className="space-y-3 p-4">
       <div className="flex items-start gap-3">
        <span className={"grid size-9 shrink-0 place-items-center rounded-lg "+(done?"bg-emerald-500/10 text-emerald-600":"bg-muted text-muted-foreground")}>
         {done?<CheckCircle2 size={19}/>:def.evidence==="photo"?<Camera size={18}/>:def.evidence==="document"?<FileText size={18}/>:<Clock3 size={18}/>}
        </span>
        <div className="min-w-0 flex-1"><div className="font-semibold">{def.label}</div>
         <p className="text-xs text-muted-foreground">{duty.member?(duty.completedByName||name(duty.member)):"Waiting for a crew lead"}{duty.auto&&!done?" · Auto-assigned":""}</p>
         {done?<p className="mt-1 text-xs font-medium text-emerald-600">Completed {new Date(duty.completedAt!).toLocaleString()}</p>:<p className="mt-1 text-xs text-muted-foreground">{def.evidence&&!duty.files.length?"Evidence required":"Pending completion"}</p>}
        </div>
       </div>
       {manage&&!closed&&!done&&<label className="text-xs">Assigned team member
        <select className="mt-1 w-full rounded-lg border bg-background p-2 text-sm" value={duty.auto?"":duty.member||""} disabled={busy} onChange={e=>assign(def.kind,e.target.value||null)}>
         <option value="">Automatic — {lead?name(lead):"crew lead"}</option>{crew.map(id=><option key={id} value={id}>{name(id)}</option>)}
        </select>
       </label>}
       {!!duty.files.length&&<div className="flex flex-wrap gap-2">{duty.files.map((id,index)=><Button key={id} variant="outline" size="sm" type="button" disabled={busy} onClick={()=>view(id)}>{def.evidence==="document"?<FileText size={14}/>:<Camera size={14}/>} Evidence {index+1}</Button>)}</div>}
       {editable&&def.evidence&&<label className="text-xs font-medium">Add {def.evidence==="document"?"photo or PDF":"separate photo"}
        <input aria-label={"Upload "+def.label} className="mt-1 block w-full text-sm" type="file" accept={def.evidence==="document"?"image/*,application/pdf":"image/*"} disabled={busy} onChange={e=>{if(e.target.files?.length)upload(def.kind,e.target.files);e.target.value="";}}/>
       </label>}
       {editable&&<Button type="button" size="sm" disabled={busy||!!def.evidence&&!duty.files.length} onClick={()=>complete(def.kind)}>Mark complete</Button>}
      </article>;
    })}</div>
   </div>;
  })}
 </section>;
}
