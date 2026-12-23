import {useId} from "react";
import {ImagePlus,LoaderCircle,Paperclip,Send, X} from "lucide-react";

export function ChatComposer({value,onChange,onSend,file,onFile,busy=false,disabled=false,variant="office"}:{
 value:string;onChange:(v:string)=>void;onSend:()=>void;file:File|null;onFile:(f:File|null)=>void;busy?:boolean;disabled?:boolean;variant?:"office"|"property"
}){
 const id=useId(),locked=busy||disabled;
 return <form className="border-t bg-background px-3 py-3 sm:px-5" onSubmit={e=>{e.preventDefault();if(!locked&&(value.trim()||file))onSend();}}>
  {file&&<div className="mb-2 flex items-center gap-2 rounded-xl border bg-muted/40 px-3 py-2 text-xs">
   <Paperclip className="size-4 shrink-0 text-primary"/><span className="min-w-0 flex-1 truncate">{file.name}</span>
   <button type="button" aria-label="Remove attachment" onClick={()=>onFile(null)} className="rounded-md p-1 hover:bg-muted"><X className="size-4"/></button>
  </div>}
  <div className="flex items-end gap-2">
   <div className="flex min-w-0 flex-1 items-end gap-1 rounded-[24px] border bg-muted/35 px-2 py-1.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
    <label htmlFor={id} className="sr-only">Message</label>
    <textarea id={id} value={value} onChange={e=>onChange(e.target.value)} disabled={locked} maxLength={4000} rows={1}
     placeholder="Write a message…" className="max-h-36 min-h-10 min-w-0 flex-1 resize-y bg-transparent px-3 py-2.5 text-sm outline-none placeholder:text-muted-foreground"/>
    <label title="Attach file" className={`grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-primary ${locked?"opacity-50":"cursor-pointer"}`}>
     <Paperclip className="size-5"/><span className="sr-only">Attach file</span>
     <input type="file" className="sr-only" disabled={locked} accept="image/jpeg,image/png,image/webp,image/gif,image/avif,application/pdf,.docx,.xlsx,.txt,.csv" onChange={e=>{onFile(e.target.files?.[0]||null);e.currentTarget.value="";}}/>
    </label>
    <label title="Add photo" className={`grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-primary ${locked?"opacity-50":"cursor-pointer"}`}>
     <ImagePlus className="size-5"/><span className="sr-only">Add photo</span>
     <input type="file" className="sr-only" disabled={locked} accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={e=>{onFile(e.target.files?.[0]||null);e.currentTarget.value="";}}/>
    </label>
   </div>
   <button type="submit" aria-label="Send message" title="Send message" disabled={locked||(!value.trim()&&!file)}
    className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">
    {busy?<LoaderCircle className="size-5 animate-spin"/>:<Send className="size-5"/>}
   </button>
  </div>
 </form>;
}
