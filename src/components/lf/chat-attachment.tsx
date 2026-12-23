import {useEffect,useRef,useState} from "react";
import {Download,Eye,File,FileImage,FileSpreadsheet,FileText,LoaderCircle,X} from "lucide-react";
export type ChatFile={name:string;mime:string;bytes:number};
export function ChatAttachment({url,file}:{url:string;file:ChatFile}){
 const [preview,setPreview]=useState(""),[loading,setLoading]=useState(false),[error,setError]=useState("");
 const dialog=useRef<HTMLDialogElement>(null),request=useRef(0),objectUrl=useRef("");
 const image=file.mime.startsWith("image/");
 const sheet=/spreadsheet|csv/.test(file.mime);
 const Icon=image?FileImage:sheet?FileSpreadsheet:/pdf|word|text/.test(file.mime)?FileText:File;
 const ext=file.name.includes(".")?file.name.split(".").at(-1)?.toUpperCase():"FILE";
 const size=file.bytes>=1048576?(file.bytes/1048576).toFixed(1)+" MB":Math.max(1,Math.ceil(file.bytes/1024))+" KB";
 useEffect(()=>()=>{request.current++;if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);},[url]);
 async function openPreview(){
  dialog.current?.showModal();
  if(preview||loading)return;
  const id=++request.current;setLoading(true);setError("");
  try{
   const r=await fetch("/api"+url,{credentials:"same-origin"});
   if(!r.ok)throw new Error("Preview unavailable. Try downloading the file.");
   const blob=await r.blob();if(id!==request.current)return;
   objectUrl.current=URL.createObjectURL(blob);setPreview(objectUrl.current);
  }catch(e){if(id===request.current)setError((e as Error).message);}
  finally{if(id===request.current)setLoading(false);}
 }
 return <div className="mt-2 min-w-0 max-w-sm overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
  <div className="flex items-center gap-3 p-3">
   <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${image?"bg-emerald-500/15 text-emerald-600":sheet?"bg-green-500/15 text-green-700":"bg-blue-500/15 text-blue-600"}`}><Icon className="size-6"/></span>
   <div className="min-w-0 flex-1"><p title={file.name} className="truncate text-sm font-semibold">{file.name}</p>
    <p className="text-xs text-muted-foreground">{ext} · {size}</p></div>
   {image&&<button type="button" onClick={()=>void openPreview()} aria-label={"Preview "+file.name} title="Preview image"
    className="grid size-9 shrink-0 place-items-center rounded-lg border text-muted-foreground hover:bg-muted hover:text-foreground"><Eye className="size-4"/></button>}
   <a href={"/api"+url} download aria-label={"Download "+file.name} title="Download file"
    className="grid size-9 shrink-0 place-items-center rounded-lg border text-muted-foreground hover:bg-muted hover:text-foreground"><Download className="size-4"/></a>
  </div>
  {image&&<dialog ref={dialog} className="fixed inset-0 m-auto max-h-[90vh] max-w-[90vw] rounded-2xl bg-background p-3 text-foreground backdrop:bg-black/70"
   onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close();}}>
   <div className="mb-2 flex items-center justify-between gap-4"><span className="truncate text-sm font-semibold">{file.name}</span>
    <button type="button" aria-label="Close preview" onClick={()=>dialog.current?.close()} className="rounded-lg p-2 hover:bg-muted"><X className="size-5"/></button></div>
   {loading&&<LoaderCircle className="size-6 animate-spin"/>}{error&&<p role="alert">{error}</p>}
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

export function downloadChatText(m:{id:string;sentAt:string;authorName:string;body:string}){
 const href=URL.createObjectURL(new Blob([new Date(m.sentAt).toLocaleString()+" · "+m.authorName+"\n"+m.body],{type:"text/plain;charset=utf-8"}));
 const a=document.createElement("a");a.href=href;a.download="message-"+m.id+".txt";a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
}
