import {Plus,Trash2,ChevronUp,ChevronDown} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {choiceField,defaultFieldRule,fieldRuleError,fieldSources,type StudioFieldRule} from "@/lib/studio-field-rules";

/** Shared editor and send-dialog controls so both use the same rule model. */
export function StudioFieldProperties({kind,rule,onChange,disabled=false}:{kind?:string;rule?:StudioFieldRule;onChange:(value:StudioFieldRule)=>void;disabled?:boolean}){
 const r=rule||defaultFieldRule(kind);
 const isChoice=choiceField(kind),isCheck=kind==="signerCheckbox";
 const options=r.options||(isChoice?["",""]:[]);
 const patch=(v:Partial<StudioFieldRule>)=>onChange({...r,...v});
 const issue=fieldRuleError(kind,r);
 const move=(i:number,d:number)=>{const next=[...options];[next[i],next[i+d]]=[next[i+d],next[i]];patch({options:next});};
 return <fieldset disabled={disabled} className="studio-field-options min-w-0 space-y-3">
  <label className="grid gap-1 text-xs font-medium">Signer label (optional)<Input value={r.label||""} maxLength={150} placeholder={isCheck?"e.g. I accept the terms":"e.g. Service type"} onChange={e=>patch({label:e.target.value})}/></label>
  <label className="flex flex-row gap-2 items-center text-xs font-medium"><input type="checkbox" checked={r.required!==false} onChange={e=>patch({required:e.target.checked})}/> Required field</label>
  {isCheck&&<label className="grid gap-1 text-xs">Checkbox type<select className="w-full rounded-md border bg-background p-2" value={options.length?"multiple":"single"} onChange={e=>patch({options:e.target.value==="multiple"?["",""]:[]})}><option value="single">Single confirmation</option><option value="multiple">Multiple selections</option></select></label>}
  {(isChoice||(isCheck&&options.length>0))&&<div className="space-y-2">
   <div className="flex items-center justify-between gap-2"><strong className="text-xs">Choices</strong><span className="text-xs text-muted-foreground">{options.length}/30</span></div>
   {options.map((option,i)=><div key={i} className="flex gap-1 items-center">
    <Input aria-label={"Option "+(i+1)} placeholder={"Option "+(i+1)} value={option} maxLength={100} onChange={e=>patch({options:options.map((v,j)=>i===j?e.target.value:v)})} className="min-w-0 flex-1"/>
    <button className="rounded border p-1" type="button" title="Move choice up" aria-label={"Move option "+(i+1)+" up"} disabled={i===0} onClick={()=>move(i,-1)}><ChevronUp size={13}/></button>
    <button className="rounded border p-1" type="button" title="Move choice down" aria-label={"Move option "+(i+1)+" down"} disabled={i===options.length-1} onClick={()=>move(i,1)}><ChevronDown size={13}/></button>
    <button className="rounded border p-1" type="button" title="Remove choice" aria-label={"Remove option "+(i+1)} onClick={()=>patch({options:options.filter((_,j)=>i!==j)})}><Trash2 size={14}/></button>
   </div>)}
   <Button type="button" variant="outline" size="sm" className="w-full" disabled={options.length>=30} onClick={()=>patch({options:[...options,""]})}><Plus size={14}/> Add option</Button>
   <p className="text-xs text-muted-foreground">{isCheck?"Recipients may select any number of choices. Required means at least one.":"Recipients choose one option from this list."}</p>
  </div>}
  {!isChoice&&!isCheck&&<label className="grid gap-1 text-xs">Automatically populate from<select className="w-full rounded-md border bg-background p-2" value={r.source||""} onChange={e=>patch({source:e.target.value||undefined})}><option value="">Signer enters value</option>{fieldSources.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>}
  {issue&&<p role="status" className="text-xs text-amber-700">{issue} Finish configuring before sending.</p>}
 </fieldset>;
}
