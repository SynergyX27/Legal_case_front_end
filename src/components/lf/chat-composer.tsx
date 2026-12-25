import {useEffect,useId,useRef,useState} from "react";
import {File,ImagePlus,LoaderCircle,Paperclip,Send,UploadCloud,X} from "lucide-react";

export const MAX_CHAT_FILES=10;
export function ChatComposer({value,onChange,onSend,files,onFiles,busy=false,disabled=false}:{
 value:string;onChange:(v:string)=>void;onSend:()=>void;files:File[];onFiles:(f:File[])=>void;busy?:boolean;disabled?:boolean;variant?:"office"|"property"
}){
 const id=useId(),locked=busy||disabled,depth=useRef(0);
 const [dragging,setDragging]=useState(false),[error,setError]=useState("");
 function add(incoming:File[]){
  if(locked)return;
  if(incoming.some(f=>f.size>10*1024*1024)){setError("Each attachment must be 10 MB or smaller.");return;}
  if(files.length+incoming.length>MAX_CHAT_FILES){setError("Select up to 10 attachments at a time.");return;}
  setError("");onFiles([...files,...incoming]);
 }
 useEffect(()=>{
  if(locked)return;
  const isFiles=(e:DragEvent)=>Array.from(e.dataTransfer?.types||[]).includes("Files");
  const enter=(e:DragEvent)=>{if(isFiles(e)){e.preventDefault();depth.current++;setDragging(true);}};
  const over=(e:DragEvent)=>{if(isFiles(e)){e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect="copy";}};
  const leave=(e:DragEvent)=>{if(isFiles(e)){depth.current=Math.max(0,depth.current-1);if(!depth.current)setDragging(false);}};
  const drop=(e:DragEvent)=>{if(isFiles(e)){e.preventDefault();depth.current=0;setDragging(false);add(Array.from(e.dataTransfer?.files||[]));}};
  window.addEventListener("dragenter",enter);window.addEventListener("dragover",over);window.addEventListener("dragleave",leave);window.addEventListener("drop",drop);
  return()=>{window.removeEventListener("dragenter",enter);window.removeEventListener("dragover",over);window.removeEventListener("dragleave",leave);window.removeEventListener("drop",drop);depth.current=0;setDragging(false);};
 },[files,onFiles,locked]);
 return <form className="border-t bg-background px-3 py-3 sm:px-5" onSubmit={e=>{e.preventDefault();if(!locked&&(value.trim()||files.length))onSend();}}>
  {dragging&&<div className="pointer-events-none fixed inset-4 z-50 grid place-items-center rounded-2xl border-2 border-dashed border-primary bg-background/95 text-primary"><div className="text-center"><UploadCloud className="mx-auto size-12"/><p className="mt-3 font-semibold">Drop files to attach</p></div></div>}
  {files.length>0&&<div className="mb-2 flex max-h-36 flex-wrap gap-2 overflow-y-auto">{files.map((f,i)=><div key={i} className="flex max-w-full items-center gap-2 rounded-xl border bg-muted/40 px-3 py-2 text-xs">
   <File className="size-4 shrink-0 text-primary"/><span className="max-w-48 truncate">{f.name}</span>
   <button disabled={locked} type="button" aria-label={"Remove "+f.name} onClick={()=>onFiles(files.filter((_,n)=>n!==i))} className="rounded p-1 hover:bg-muted"><X className="size-4"/></button>
  </div>)}</div>}
  {error&&<p role="alert" className="mb-2 text-xs text-destructive">{error}</p>}
  <div className="flex items-end gap-2">
   <div className="flex min-w-0 flex-1 items-end gap-1 rounded-[24px] border bg-muted/35 px-2 py-1.5 focus-within:border-primary">
    <label htmlFor={id} className="sr-only">Message</label>
    <textarea id={id} value={value} onChange={e=>onChange(e.target.value)} disabled={locked} maxLength={4000} rows={1} placeholder="Write a message…" className="max-h-36 min-h-10 min-w-0 flex-1 resize-y bg-transparent px-3 py-2.5 text-sm outline-none"/>
    {([{label:"Attach files",icon:Paperclip,accept:".jpg,.jpeg,.png,.webp,.gif,.avif,.pdf,.docx,.xlsx,.txt,.csv"},{label:"Add photos",icon:ImagePlus,accept:"image/jpeg,image/png,image/webp,image/gif,image/avif"}]).map(({label,icon:Icon,accept})=><label key={label} title={label} className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-primary">
     <Icon className="size-5"/><span className="sr-only">{label}</span>
     <input type="file" multiple className="sr-only" disabled={locked} accept={accept} onChange={e=>{add(Array.from(e.target.files||[]));e.currentTarget.value="";}}/>
    </label>)}
   </div>
   <button type="submit" aria-label="Send message" disabled={locked||(!value.trim()&&!files.length)} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50">
    {busy?<LoaderCircle className="size-5 animate-spin"/>:<Send className="size-5"/>}
   </button>
  </div>
 </form>;
}
