import {ChatComposer} from "./chat-composer";
import {ChatAttachment,type ChatFile} from "./chat-attachment";
import {uploadChatFiles,type UploadAttempt} from "@/lib/chat-upload";
import {useCallback,useEffect,useRef,useState} from "react";
import {api} from "@/lib/api";
import {useMe} from "@/lib/store";
import {Button} from "@/components/ui/button";
import {ChevronLeft} from "lucide-react";
export type Thread={id:string;kind:"status"|"board"|"site"|"walkie";board_name?:string|null;participant_name?:string;assignment_title?:string;assignment_id?:string|null;peer_name?:string;preview?:string;unread?:number;status?:string;closed_at?:string;archived_at?:string};
type Person={id:string;name:string;role:string;member_type?:"staff"|"participant"};
type Msg={id:string;body:string;automaticTitle?:string|null;automaticTone?:string|null;authorName:string;sentAt:string;own:boolean;auditActorName?:string;attachment?:ChatFile|null};
type Hist={messages:Msg[];canSend:boolean;hasOlder:boolean};
export const title=(t:Thread)=>t.kind==="status"?"Status Notification":t.kind==="board"?(t.board_name||"Compliance")+(t.participant_name?" · "+t.participant_name:""):t.kind==="site"?"Site Group Chat":t.peer_name||"Walkie Talkie";
export const readOnly=(t:Thread)=>!!(t.closed_at||t.archived_at||["Completed","Cancelled"].includes(t.status||""));
const input="w-full rounded-lg border bg-background px-3 py-2 text-sm";
const message=(e:unknown)=>e instanceof Error?e.message:"Request failed";
const root="/connect";
const call=(path:string,method:string,body:unknown)=>api(root+path,{method,body});
export function ThreadView({t,back,open}:{t:Thread;back:()=>void;open:(t:Thread)=>void}){
 const me=useMe(),[rows,setRows]=useState<Msg[]>([]),[canSend,setCanSend]=useState(false),[older,setOlder]=useState(false),[draft,setDraft]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[report,setReport]=useState<Msg|null>(null),[reason,setReason]=useState("");
 const [peers,setPeers]=useState<Person[]|null>(null),[pageCount,setPageCount]=useState(1);
 const [files,setFiles]=useState<File[]>([]),filePending=useRef(new Map<File,UploadAttempt>());
 const bottom=useRef<HTMLDivElement>(null),last=useRef<string|null>(null),pending=useRef<{body:string;id:string}|null>(null),url=root+"/threads/"+t.id;
 const reload=useCallback(async(alive:()=>boolean=()=>true)=>{
  try{const r=await api<Hist>(url+"/messages");let all=r.messages,more=r.hasOlder;for(let i=1;i<pageCount&&more&&all.length;i++){const p=await api<Hist>(url+"/messages?before="+all[0].id);all=[...p.messages,...all];more=p.hasOlder;}if(!alive())return;
   setRows(all);setCanSend(r.canSend);setOlder(more);setError("");const id=r.messages.at(-1)?.id;if(id){await api(url+"/read",{method:"POST",body:{through:id}});if(last.current!==id){last.current=id;requestAnimationFrame(()=>bottom.current?.scrollIntoView({block:"end"}));}}
  }catch(e){if(alive()){setError(message(e));setRows([]);setCanSend(false);setOlder(false);}}
 },[url,pageCount]);
 useEffect(()=>{let active=true,running=false;const tick=async()=>{if(running)return;running=true;try{await reload(()=>active);}finally{running=false;}};void tick();const timer=setInterval(()=>void tick(),8000);return()=>{active=false;clearInterval(timer);};},[reload]);
 async function send(){const body=draft.trim();if(!canSend||busy||(!body&&!files.length))return;
  if(files.length){setBusy(true);let failure="";try{
    await uploadChatFiles(files,body,filePending.current,()=>crypto.randomUUID(),async(f,caption,id)=>{
      const form=new FormData();form.append("file",f);form.append("body",caption);form.append("clientId",id);
      await api(url+"/attachment",{method:"POST",body:form});
    },(f,caption)=>{setFiles(current=>current.filter(x=>x!==f));setDraft(current=>caption&&current.trim()===caption?"":current);});
  }catch(e){failure=message(e)+" Remaining attachments can be retried.";}finally{await reload();if(failure)setError(failure);setBusy(false);}return;}
  if(pending.current?.body!==body)pending.current={body,id:crypto.randomUUID()};setBusy(true);try{await api(url+"/messages",{method:"POST",body:{body,clientId:pending.current.id}});pending.current=null;setDraft("");await reload();}catch(e){setError(message(e));}finally{setBusy(false);}}
 async function loadPeers(){if(!t.assignment_id)return;try{setPeers(await api<Person[]>(root+"/assignments/"+encodeURIComponent(t.assignment_id)+"/peers"));}catch(e){setError(message(e));}}
 async function walkie(p:Person){if(!t.assignment_id)return;try{const r=await call("/assignments/"+encodeURIComponent(t.assignment_id)+"/walkie","POST",{peerId:p.id});open({id:r.id,kind:"walkie",assignment_id:t.assignment_id,assignment_title:t.assignment_title,peer_name:p.name});}catch(e){setError(message(e));}}
 async function reportMessage(){if(!report||!reason.trim())return;setBusy(true);try{await api(url+"/reports",{method:"POST",body:{messageId:report.id,reason:reason.trim()}});setReport(null);setReason("");}catch(e){setError(message(e));}finally{setBusy(false);}}
 return <section className="flex min-h-0 min-w-0 flex-1 flex-col">
  <header className="flex items-center gap-3 border-b bg-card p-4"><Button variant="ghost" size="icon" aria-label="Back to conversations" onClick={back}><ChevronLeft/></Button><div className="flex-1"><h2 className="font-semibold">{title(t)}</h2><p className="text-xs text-muted-foreground">{t.assignment_title|| (canSend?"Active conversation":"Read only")}</p></div>{t.kind==="site"&&me?.role==="crew"&&canSend&&<Button variant="outline" size="sm" onClick={()=>void loadPeers()}>Walkie Talkie</Button>}</header>
  {peers&&<div className="flex flex-wrap items-center gap-2 border-b p-3">{peers.map(p=><Button key={p.id} size="sm" variant="outline" onClick={()=>void walkie(p)}>{p.name}</Button>)}{!peers.length&&<span>No other assigned crew.</span>}<Button variant="ghost" size="sm" onClick={()=>setPeers(null)}>Close</Button></div>}
  <div className="flex-1 overflow-auto p-4">
   {error&&<p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}{older&&pageCount<20&&<Button variant="outline" onClick={()=>setPageCount(x=>x+1)}>Earlier messages</Button>}
   <div className="space-y-3">{rows.map(m=><div key={m.id} className={`flex ${m.own?"justify-end":"justify-start"}`}><div className={`max-w-[85%] rounded-2xl border px-4 py-3 ${m.own?"bg-primary/10":"bg-card"}`}><div className="text-xs font-semibold text-primary">{m.authorName}{m.auditActorName&&m.auditActorName!==m.authorName?" · "+m.auditActorName:""}</div>{m.automaticTitle&&<h3 className="my-2 text-base font-semibold">{m.automaticTitle}</h3>}{m.body!==m.attachment?.name&&<p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>}{m.attachment&&<ChatAttachment file={m.attachment} url={url+"/messages/"+encodeURIComponent(m.id)+"/attachment"}/>}<div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">{new Date(m.sentAt).toLocaleString()}{!m.own&&<button className="underline" onClick={()=>{setReport(m);setReason("");}}>Report</button>}</div></div></div>)}</div>
   <div ref={bottom}/>
  </div>
  {report&&<div className="space-y-2 border-t p-3"><label>Report reason<input className={input} value={reason} onChange={e=>setReason(e.target.value)} maxLength={1000}/></label><Button disabled={busy||!reason.trim()} onClick={()=>void reportMessage()}>Submit report</Button><Button variant="ghost" onClick={()=>setReport(null)}>Cancel</Button></div>}
  {canSend&&!readOnly(t)?<ChatComposer value={draft} onChange={setDraft} onSend={()=>void send()} files={files} onFiles={setFiles} busy={busy} capturePhoto/>:<p className="border-t p-4 text-center text-sm text-muted-foreground">Read-only conversation</p>}
 </section>;
}
