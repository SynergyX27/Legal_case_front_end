import {useEffect,useRef,useState} from "react";
import {Download,File,FileImage,FileSpreadsheet,FileText,LoaderCircle,X} from "lucide-react";
export type ChatFile={name:string;mime:string;bytes:number};
export function ChatAttachment({url,file}:{url:string;file:ChatFile}){
 const [preview,setPreview]=useState(""),[error,setError]=useState(""),[attempt,setAttempt]=useState(0);
 const dialog=useRef<HTMLDialogElement>(null);
 const image=file.mime.startsWith("image/");
 const sheet=/spreadsheet|csv/.test(file.mime);
 const Icon=image?FileImage:sheet?FileSpreadsheet:/pdf|word|text/.test(file.mime)?FileText:File;
 const ext=file.name.includes(".")?file.name.split(".").at(-1)?.toUpperCase():"FILE";
 const size=file.bytes>=1048576?(file.bytes/1048576).toFixed(1)+" MB":Math.max(1,Math.ceil(file.bytes/1024))+" KB";
 useEffect(()=>{
  if(!image)return;
  const controller=new AbortController();let objectUrl="";
  setPreview("");setError("");
  void (async()=>{
   try{
    const r=await fetch("/api"+url,{credentials:"same-origin",signal:controller.signal});
    if(!r.ok)throw new Error("Preview unavailable");
    const blob=await r.blob();
    if(controller.signal.aborted)return;
    objectUrl=URL.createObjectURL(blob);setPreview(objectUrl);
   }catch{if(!controller.signal.aborted)setError("Preview unavailable");}
  })();
  return()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[url,image,attempt]);
 return <div className="mt-2 min-w-0 max-w-sm overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
  {image&&(preview?<button type="button" onClick={()=>dialog.current?.showModal()} aria-label={"Expand "+file.name} className="block w-full bg-muted/40">
    <img src={preview} alt={file.name} className="max-h-72 w-full object-contain"/>
   </button>:<div className="flex min-h-24 items-center justify-center bg-muted/40 p-3 text-xs text-muted-foreground">
    {error?<button type="button" onClick={()=>setAttempt(n=>n+1)}>Preview unavailable · Retry</button>:<LoaderCircle className="size-5 animate-spin"/>}
   </div>)}
  <div className="flex items-center gap-3 p-3">
   {!image&&<span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-6"/></span>}
   <div className="min-w-0 flex-1"><p title={file.name} className="truncate text-sm font-semibold">{file.name}</p>
    <p className="text-xs text-muted-foreground">{ext} · {size}</p></div>
   <a href={"/api"+url} download aria-label={"Download "+file.name} title="Download file"
    className="grid size-9 shrink-0 place-items-center rounded-lg border text-muted-foreground hover:bg-muted hover:text-foreground"><Download className="size-4"/></a>
  </div>
  {image&&<dialog ref={dialog} className="fixed inset-0 m-auto max-h-[90vh] max-w-[90vw] rounded-2xl bg-background p-3 text-foreground backdrop:bg-black/70"
   onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close();}}>
   <div className="mb-2 flex items-center justify-between gap-4"><span className="truncate text-sm font-semibold">{file.name}</span>
    <button type="button" aria-label="Close preview" onClick={()=>dialog.current?.close()} className="rounded-lg p-2 hover:bg-muted"><X className="size-5"/></button></div>
   {preview&&<img src={preview} alt={file.name} className="max-h-[75vh] max-w-[85vw] rounded-lg object-contain"/>}
  </dialog>}
 </div>;
}

export function downloadConversation(rows:{sentAt:string;authorName:string;body:string;attachment?:ChatFile|null}[],format:"word"|"csv"){
 const data=rows.map(m=>[new Date(m.sentAt).toLocaleString(),m.authorName,m.body,m.attachment?.name||""]);
 const cell=(v:string)=>'"'+(/^\s*[=+@-]|^[\t\r]/.test(v)?"'":"")+v.replace(/"/g,'""')+'"';
 const esc=(v:string)=>v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\n/g,"<br>");
 const content=format==="csv"?"\ufeff"+[["Date","Author","Message","Attachment"],...data].map(r=>r.map(cell).join(",")).join("\r\n"):
  "<html><meta charset=utf-8><body>"+data.map(r=>"<p><b>"+esc(r[0]+" · "+r[1])+"</b><br>"+esc(r[2])+"<br>"+esc(r[3])+"</p>").join("")+"</body></html>";
 const href=URL.createObjectURL(new Blob([content],{type:format==="csv"?"text/csv;charset=utf-8":"application/msword"}));
 const a=document.createElement("a");a.href=href;a.download="office-conversation."+(format==="csv"?"csv":"doc");a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
}

