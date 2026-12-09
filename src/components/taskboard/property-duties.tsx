import {useState} from "react";
import {Button} from "@/components/ui/button";
export const dutyNames=["SET-1","SET-2","TRA","VAL","LOC"] as const;
export type Duties=Record<string,{member:string;submitted?:string;lastEditedAt?:string;files?:string[];lockCount?:number}>;
type Props={job:{id:string;crew:string[];duties?:Duties};user:string;manage:boolean;closed:boolean;busy:boolean;
  release?:(kind:string,file:string,enable:boolean)=>void;
  name:(id:string)=>string;assign:(kind:string,member:string|null,expected:string|null)=>void;
  upload:(kind:string,files:FileList,count?:string)=>void;view:(id:string)=>void};
export function PropertyDuties({job,user,manage,closed,busy,name,assign,upload,view,release}:Props){
  const [count,setCount]=useState(String(job.duties?.['LOC']?.lockCount ?? ""));
  return <section className="tb-panel space-y-3"><h3>Property tasks</h3>
    {dutyNames.map(kind=>{
      const duty=job.duties?.[kind];
      if(!manage && duty?.member!==user)return null;
      return <div key={kind} className="space-y-2 border-t py-2"><b>{kind}</b>
        {manage && <select aria-label={kind+" assigned crew"} disabled={closed||busy} value={duty?.member||""}
          onChange={e=>assign(kind,e.target.value||null,duty?.member??null)}><option value="">Unassigned</option>
          {job.crew.map(member=><option key={member} value={member}>{name(member)}</option>)}</select>}
        {duty && <p>{duty.submitted?"Submitted "+new Date(duty.submitted).toLocaleString():"Awaiting photos"}{duty.lockCount!=null && " · "+duty.lockCount+" locks"}</p>}
        {duty?.files?.map((id,i)=><div key={id}><Button variant="outline" key={id} onClick={()=>view(id)}>Photo {i+1}</Button>
          {release && ["SET-1","SET-2","TRA"].includes(kind) && [true,false].map(enable=><Button key={String(enable)} disabled={busy} variant="outline" onClick={()=>release(kind,id,enable)}>{kind==="TRA"?(enable?"Include on invoice":"Revoke guest link"):(enable?"Approve for customer":"Hide from customer")}</Button>)}</div>)}
        {duty?.member===user && !closed && <form onSubmit={e=>{e.preventDefault();const files=(e.currentTarget.elements.namedItem("photos") as HTMLInputElement).files;
          if(files?.length)upload(kind,files,kind==="LOC"?count:undefined);}}>
          {kind==="LOC" && <label>Lock count<input required type="number" min={0} max={9999} value={count} onChange={e=>setCount(e.target.value)}/></label>}
          <label>Task photos<input required multiple type="file" accept="image/*" name="photos"/></label><Button disabled={busy}>Submit photos</Button></form>}
      </div>;
    })}
  </section>
}
