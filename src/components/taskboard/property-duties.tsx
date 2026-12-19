import {useState} from "react";
import {Button} from "@/components/ui/button";
import {ModernSelect} from "@/components/ui/modern-select";
import {Camera, CheckCircle2, Clock3, MapPin, PackageCheck, UserRound} from "lucide-react";

export const dutyNames=["SET-1","SET-2","TRA","VAL","LOC"] as const;
export type Duties=Record<string,{member:string;submitted?:string;lastEditedAt?:string;files?:string[];lockCount?:number}>;
type Props={job:{id:string;crew:string[];duties?:Duties};user:string;manage:boolean;closed:boolean;busy:boolean;
  release?:(kind:string,file:string,enable:boolean)=>void;
  name:(id:string)=>string;assign:(kind:string,member:string|null,expected:string|null)=>void;
  submit?:(kind:string)=>void;
  upload:(kind:string,files:FileList,count?:string)=>void;view:(id:string)=>void};

export function PropertyDuties({job,user,manage,closed,busy,name,assign,upload,view,release,submit}:Props){
  const [count,setCount]=useState(String(job.duties?.["LOC"]?.lockCount ?? ""));
  const assigned=dutyNames.filter(kind=>Boolean(job.duties?.[kind]?.member)).length;
  const iconFor=(kind:string)=>kind.startsWith("SET")?<Camera size={17}/>:kind==="LOC"?<MapPin size={17}/>:<PackageCheck size={17}/>;

  return <section className="tb-panel space-y-4" aria-label="Property tasks">
    <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3">
      <div>
        <h3 className="!mb-1">Property tasks</h3>
        <p className="text-sm text-muted-foreground">Assign each duty to a crew member and track its photo submission.</p>
      </div>
      <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">{assigned} of {dutyNames.length} assigned</span>
    </div>

    {dutyNames.map(kind=>{
      const duty=job.duties?.[kind];
      if(!manage && duty?.member!==user)return null;
      return <article key={kind} className="overflow-hidden rounded-xl border bg-background shadow-sm transition-colors hover:border-primary/25">
        <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">{iconFor(kind)}</span>
            <div className="min-w-0">
              <div className="font-semibold tracking-tight">{kind}</div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                {duty?.submitted ? <><CheckCircle2 size={13} className="text-emerald-600"/>Submitted {new Date(duty.submitted).toLocaleString()}{duty.lockCount!=null&&<span>· {duty.lockCount} locks</span>}</> :
                  duty?.member ? <><Clock3 size={13}/>Awaiting photos</> : <><UserRound size={13}/>Crew member not assigned</>}
              </div>
            </div>
          </div>
          {manage&&<div className="w-full sm:w-56 sm:shrink-0">
            <ModernSelect aria-label={kind+" assigned crew"} disabled={closed||busy} value={duty?.member||""}
              onChange={e=>assign(kind,e.target.value||null,duty?.member??null)}>
              <option value="">Unassigned</option>
              {job.crew.map(member=><option key={member} value={member}>{name(member)}</option>)}
            </ModernSelect>
          </div>}
        </div>

        {!job.crew.length&&manage&&<p className="border-t bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          Add crew to this service in the Assigned crew section below before assigning this task.
        </p>}

        {duty?.files?.length ? <div className="space-y-2 border-t bg-muted/20 p-3 sm:px-4">
          <p className="text-xs font-medium text-muted-foreground">Submitted photos · {duty.files.length}</p>
          {duty.files.map((id,i)=><div key={id} className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={()=>view(id)}><Camera size={14}/>Photo {i+1}</Button>
            {release&&["SET-1","SET-2","TRA"].includes(kind)&&[true,false].map(enable=><Button key={String(enable)} disabled={busy} variant="outline" size="sm" onClick={()=>release(kind,id,enable)}>{kind==="TRA"?(enable?"Include on invoice":"Revoke guest link"):(enable?"Approve for customer":"Hide from customer")}</Button>)}
          </div>)}
        </div>:null}

        {duty?.member===user&&!closed&&!!duty.files?.length&&!duty.submitted&&<div className="p-3"><Button disabled={busy} onClick={()=>submit?.(kind)}>Submit {kind} duty</Button></div>}
        {duty?.member===user&&!closed&&<form className="grid gap-3 border-t bg-muted/20 p-3 sm:grid-cols-[1fr_auto] sm:items-end sm:px-4" onSubmit={e=>{
          e.preventDefault();
          const files=(e.currentTarget.elements.namedItem("photos") as HTMLInputElement).files;
          if(files?.length)upload(kind,files,kind==="LOC"?count:undefined);
        }}>
          {kind==="LOC"&&<label className="text-sm">Lock count<input className="mt-1" required type="number" min={0} max={9999} value={count} onChange={e=>setCount(e.target.value)}/></label>}
          <label className="text-sm">Task photos<input className="mt-1" required multiple type="file" accept="image/*" name="photos"/></label>
          <Button className="w-full sm:w-auto" disabled={busy}><Camera size={15}/>Upload photos</Button>
        </form>}
      </article>;
    })}
  </section>;
}
