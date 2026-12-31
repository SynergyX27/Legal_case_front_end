import {useEffect,useId,useRef,useState} from "react";
import {Camera,File,ImagePlus,LoaderCircle,Paperclip,Send,UploadCloud,X} from "lucide-react";

export const MAX_CHAT_FILES=10;
export function ChatComposer({value,onChange,onSend,files,onFiles,busy=false,disabled=false,capturePhoto=false}:{
 value:string;onChange:(v:string)=>void;onSend:()=>void;files:File[];onFiles:(f:File[])=>void;busy?:boolean;disabled?:boolean;variant?:"office"|"property";capturePhoto?:boolean
}){
 const id=useId(),locked=busy||disabled,depth=useRef(0);
 const [dragging,setDragging]=useState(false),[error,setError]=useState(""),[camera,setCamera]=useState(false);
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
    {capturePhoto&&<button type="button" title="Capture photo" aria-label="Capture photo" disabled={locked} onClick={()=>setCamera(true)} className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-primary disabled:opacity-50"><Camera className="size-5"/></button>}
   </div>
   <button type="submit" aria-label="Send message" disabled={locked||(!value.trim()&&!files.length)} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50">
    {busy?<LoaderCircle className="size-5 animate-spin"/>:<Send className="size-5"/>}
   </button>
  </div>
  {camera&&capturePhoto&&!locked&&<CameraCapture onClose={()=>setCamera(false)} onPhoto={f=>{add([f]);setCamera(false);}}/>}
 </form>;
}

function CameraCapture({onClose,onPhoto}:{onClose:()=>void;onPhoto:(f:File)=>void}){
 const dialog=useRef<HTMLDialogElement>(null),video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),active=useRef(false);
 const [ready,setReady]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  let alive=true;active.current=true;if(!dialog.current?.open)dialog.current?.showModal();
  if(!navigator.mediaDevices?.getUserMedia){setError("Camera access requires a compatible browser and HTTPS. Choose a photo instead.");}
  else void navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false}).then(s=>{
    if(!alive){s.getTracks().forEach(t=>t.stop());return;}
    stream.current=s;if(video.current){video.current.srcObject=s;void video.current.play().catch(()=>{});}
  }).catch(()=>{if(alive)setError("Camera unavailable or permission denied. Choose a photo instead.");});
  return()=>{alive=false;active.current=false;stream.current?.getTracks().forEach(t=>t.stop());};
 },[]);
 function take(){
  const v=video.current;if(!ready||!v?.videoWidth||!v.videoHeight)return;
  const canvas=document.createElement("canvas"),scale=Math.min(1,1920/Math.max(v.videoWidth,v.videoHeight));
  canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);
  const ctx=canvas.getContext("2d");if(!ctx){setError("Camera capture unavailable.");return;}
  ctx.drawImage(v,0,0,canvas.width,canvas.height);
  canvas.toBlob(blob=>{if(!active.current)return;if(!blob){setError("Could not capture photo.");return;}onPhoto(new globalThis.File([blob],"photo-"+Date.now()+".jpg",{type:"image/jpeg"}));},"image/jpeg",0.9);
 }
 return <dialog ref={dialog} onCancel={e=>{e.preventDefault();onClose();}} className="w-[min(92vw,520px)] rounded-xl border bg-background p-4 text-foreground shadow-xl backdrop:bg-black/60">
  <div className="mb-3 flex items-center justify-between"><strong>Capture photo</strong><button type="button" aria-label="Close camera" onClick={onClose}><X className="size-5"/></button></div>
  {error?<div className="space-y-2 text-sm"><p role="alert">{error}</p><label className="inline-block cursor-pointer rounded border px-3 py-2">Choose photo<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" capture="environment" className="sr-only" onChange={e=>{const file=e.target.files?.[0];if(file)onPhoto(file);}}/></label></div>:<><video ref={video} muted playsInline autoPlay onCanPlay={()=>setReady(true)} className="w-full rounded-lg bg-black"/><button type="button" disabled={!ready} onClick={take} className="mt-3 w-full rounded-lg bg-primary px-3 py-2 text-primary-foreground disabled:opacity-50">Take photo</button></>}
 </dialog>;
}
