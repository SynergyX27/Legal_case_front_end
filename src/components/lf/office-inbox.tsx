import {SafetyActions,SafetySettingsButton,useOwnBlock} from "@/components/lf/content-safety";
import {ChatComposer} from "./chat-composer";
import {ChatToolbar} from "./chat-toolbar";
import {uploadChatFiles,type UploadAttempt} from "@/lib/chat-upload";
import {ChatAttachment,downloadConversation,type ChatFile} from "./chat-attachment";
import {messageLinkParts} from "@/lib/assignment-links";
import {useEffect,useRef,useState} from "react";
import {MessageCircle,Send,Search} from "lucide-react";
import {api} from "@/lib/api";
import {ProfileAvatar} from "./profile-avatar";
type Person={id:string;name:string;avatarVersion?:string;preview?:string;unread?:number};
type Message={attachment?:ChatFile|null;id:string;authorId:string;authorName:string;avatarVersion?:string;body:string;sentAt:string};
export function OfficeInbox({userId,crewView=false}:{userId:string;crewView?:boolean}){
 const [people,setPeople]=useState<Person[]>([]),[selected,select]=useState(""),[messages,setMessages]=useState<Message[]>([]),[query,setQuery]=useState(""),[draft,setDraft]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [file,setFile]=useState<File[]>([]),[searchInput,setSearchInput]=useState(""),[search,setSearch]=useState(""),[exporting,setExporting]=useState(false);
 const filePending=useRef(new Map<File,UploadAttempt>());
 const endpoint=crewView?"/taskboard/office-inbox":"/taskboard/office-crew";
 const base=endpoint+"/"+encodeURIComponent(selected);
 const pending=useRef<{body:string;clientId:string}|null>(null),log=useRef<HTMLDivElement>(null);
 const person=people.find(p=>p.id===selected);
 const blocked=useOwnBlock(selected);
 useEffect(()=>{let active=true;
  async function load(){try{
   const rows=await api<Person[]>(endpoint);if(!active)return;setPeople(rows);
   if(selected){const r=await api<{messages:Message[]}>(base+"/messages"+(search?"?"+new URLSearchParams({q:search}):""));if(active){setMessages(r.messages);const last=r.messages.at(-1);
    if(last&&!search){await api(base+"/read",{method:"POST",body:{lastMessageId:last.id}});window.dispatchEvent(new Event("office-read"));}
   }}
   if(active)setError("");
  }catch(e){if(active)setError((e as Error).message);}}
  setMessages([]);void load();const timer=setInterval(()=>{if(!document.hidden)void load()},8000);
  window.addEventListener("relmm-moderation-changed",load);return()=>{active=false;clearInterval(timer);window.removeEventListener("relmm-moderation-changed",load)};
 },[selected,search,endpoint]);
 useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[messages]);
 async function send(){const body=draft.trim();if((!body&&!file.length)||busy||!selected||blocked)return;
  if(file.length){
   setBusy(true);setError("");
   try{
    await uploadChatFiles(file,body,filePending.current,()=>crypto.randomUUID(),async(f,caption,id)=>{
     const form=new FormData();form.append("file",f);form.append("body",caption);form.append("clientId",id);
     await api(base+"/attachment",{method:"POST",body:form});
    },(f,sentBody)=>{setFile(current=>current.filter(x=>x!==f));setDraft(current=>sentBody&&current.trim()===sentBody?"":current);});
    setSearch("");setSearchInput("");
   }catch(e){setError((e as Error).message+" Remaining attachments can be retried.");}
   finally{setBusy(false);}
   try{const r=await api<{messages:Message[]}>(base+"/messages");setMessages(r.messages);}catch(e){setError((e as Error).message);}
   return;
  }
  if(pending.current?.body!==body)pending.current={body,clientId:crypto.randomUUID()};
  setBusy(true);
  try{await api(base+"/messages",{method:"POST",body:pending.current});
   pending.current=null;setDraft("");const r=await api<{messages:Message[]}>(base+"/messages");setMessages(r.messages);setError("");
  }catch(e){setError((e as Error).message)}finally{setBusy(false)}
 }
 async function exportChat(format:"word"|"csv"){
  setExporting(true);setError("");
  try{const r=await api<{messages:Message[]}>(base+"/messages?export=1");downloadConversation(r.messages,format);}
  catch(e){setError((e as Error).message);}finally{setExporting(false);}
 }
 return <section className="flex min-h-0 flex-1 flex-col border-t bg-card md:flex-row">
  <aside className={`${selected?"hidden md:flex":"flex"} w-full shrink-0 flex-col border-r md:w-[340px]`}>
   <div className="space-y-3 p-4"><h2 className="text-lg font-semibold">Office messages</h2>
    <label className="flex items-center gap-2 rounded-full bg-muted px-3"><Search className="size-4 text-muted-foreground"/><input className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="Search people" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
   <div className="overflow-y-auto">{people.filter(p=>p.name.toLowerCase().includes(query.toLowerCase())).map(p=><button key={p.id} onClick={()=>{select(p.id);setDraft("");setFile([]);filePending.current.clear();setSearch("");setSearchInput("");pending.current=null}} className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted ${selected===p.id?"bg-primary/10":""}`}>
    <span className="relative shrink-0"><ProfileAvatar id={p.id} name={p.name} version={p.avatarVersion} className="size-12"/>
    {!!p.unread&&<span aria-label={p.unread+" unread messages"} className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full border-2 border-card bg-primary px-1 text-[10px] font-bold text-primary-foreground">{p.unread}</span>}</span>
    <span className="min-w-0"><strong className="block truncate text-sm">{p.name}</strong><span className="block truncate text-xs text-muted-foreground">{p.preview||"Start conversation"}</span></span>

   </button>)}</div>
  </aside>
  <div className={`${selected?"flex":"hidden md:flex"} min-h-0 min-w-0 flex-1 flex-col`}>
   {person?<><header className="flex items-center gap-3 border-b p-4"><button className="md:hidden" onClick={()=>select("")}>Back</button><ProfileAvatar id={person.id} name={person.name} version={person.avatarVersion}/><strong className="flex-1">{person.name}</strong><SafetyActions userId={person.id} name={person.name}/><SafetySettingsButton/></header>
    <ChatToolbar value={searchInput} onChange={setSearchInput} search={search} exporting={exporting}
     onSearch={()=>setSearch(searchInput.trim())} onClear={()=>{setSearch("");setSearchInput("");}}
     onExport={format=>void exportChat(format)}/>
    <div ref={log} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-muted/20 p-5">{messages.map(m=><div key={m.id} className={`flex max-w-[85%] items-end gap-2 ${m.authorId===userId?"self-end":"self-start"}`}>
     {m.authorId!==userId&&<ProfileAvatar id={m.authorId} name={m.authorName} version={m.avatarVersion} className="size-8"/>}
     <div className={`rounded-2xl px-4 py-2.5 ${m.authorId===userId?"rounded-br-sm bg-primary !text-white":"rounded-bl-sm border bg-card"}`}><p className="whitespace-pre-wrap break-words text-sm">{m.attachment&&m.body===m.attachment.name?null:messageLinkParts(m.body).map((part,i)=>part.id?<a key={i} className="underline font-semibold" href={"/task-board?assignment="+encodeURIComponent(part.id)}>Open assignment</a>:part.text)}</p>{m.attachment&&<ChatAttachment file={m.attachment} url={base+"/messages/"+encodeURIComponent(m.id)+"/attachment"}/>}<time className="mt-1 block text-right text-[10px] opacity-70">{new Date(m.sentAt).toLocaleString([],{dateStyle:"medium",timeStyle:"short"})}</time>{m.authorId!==userId&&<SafetyActions userId={m.authorId} name={m.authorName} source={{kind:"message",id:m.id}}/>}</div>
    </div>)}</div>
    {blocked&&<p className="border-t p-3 text-center text-sm text-muted-foreground">You have blocked this user. Unblock from Safety options to send messages.</p>}
    <ChatComposer disabled={blocked} value={draft} onChange={setDraft} onSend={()=>void send()} files={file} onFiles={setFile} busy={busy}/>
   </>:<div className="m-auto text-center text-muted-foreground"><MessageCircle className="mx-auto mb-3 size-10"/><p>Select a conversation</p></div>}
  </div>
  {error&&<p role="alert" className="p-3 text-sm text-destructive">{error}</p>}
 </section>;
}
