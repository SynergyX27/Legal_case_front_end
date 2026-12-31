import {ThreadView,type Thread} from "@/components/lf/connect-thread";
import {useMe} from "@/lib/store";
import {SafetyActions,SafetySettingsButton,useOwnBlock} from "@/components/lf/content-safety";
import {ChatComposer} from "@/components/lf/chat-composer";
import {ChatAttachment} from "@/components/lf/chat-attachment";
import {ChatToolbar} from "@/components/lf/chat-toolbar";
import {uploadChatFiles,type UploadAttempt} from "@/lib/chat-upload";
import {messageLinkParts} from "@/lib/assignment-links";
import {ProfileAvatar} from "@/components/lf/profile-avatar";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, MessageSquare, Search, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

type Attachment={name:string;mime:string;bytes:number};
type Message = { attachment?:Attachment|null; avatarVersion?:string|null; id: string; authorId: string; authorName: string; body: string; sentAt: string };
type History = { messages: Message[]; hasOlder: boolean; canSend?:boolean };

function mergeMessages(existing: Message[], incoming: Message[]) {
  const byId = new Map([...existing, ...incoming].map(message => [message.id, message]));
  return [...byId.values()].sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
}

function PrivateThread({ assignmentId, member,userId, canSend, fullScreen = false, conversation, onBack }: {
  member:string;
  assignmentId: string;
  userId: string;
  canSend: boolean;
  fullScreen?: boolean;
  conversation?: Row;
  onBack?: () => void;
}) {
  const peer=conversation?.peerId||(member!==userId?member:undefined),peerName=conversation?.peerName||conversation?.name||"Assignment contact";
  const blocked=useOwnBlock(peer);
  const url = "/taskboard/assignments/" + encodeURIComponent(assignmentId) + "/private/"+encodeURIComponent(member)+"/messages";
  const [serverCanSend,setServerCanSend]=useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [older, setOlder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [paging, setPaging] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [file,setFile]=useState<File[]>([]);
  const fileRequest=useRef(new Map<File,UploadAttempt>());
  const [searchInput,setSearchInput]=useState("");
  const [search,setSearch]=useState("");
  const [exporting,setExporting]=useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const draftRequest = useRef<{ body: string; clientId: string } | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const markedRead = useRef("");
  const pagesLoaded=useRef(1);

  useEffect(() => {
    let active = true;
    pagesLoaded.current=1;
    let inFlight = false;
    let initial = true;
    let queued = false;
    async function refresh() {
      if (inFlight) { queued = true; return; }
      inFlight = true;
      try {
        let result = await api<History>(url+(search?"?"+new URLSearchParams({q:search}):""));
        if(active)setServerCanSend(result.canSend===true);
        let all=result.messages;
        for(let page=1;page<pagesLoaded.current&&result.hasOlder&&all.length;page++){
          result=await api<History>(url+"?"+new URLSearchParams({before:all[0].id,...(search?{q:search}:{})}));
          all=mergeMessages(result.messages,all);
        }
        if (!active) return;
        setMessages(all);setOlder(result.hasOlder);
        initial = false;
        setLoadError("");
      } catch (error) {
        if (!active) return;
        if ([401, 403, 404].includes((error as { status?: number }).status ?? 0)) {
          setMessages([]);
          setOlder(false);
        }
        setServerCanSend(false);setLoadError((error as Error).message);
      } finally {
        if (active) setLoading(false);
        inFlight = false;
        if (active && queued) { queued = false; void refresh(); }
      }
    }
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30000);
    window.addEventListener("legalflow-assignment-chat", refresh);
    window.addEventListener("relmm-moderation-changed", refresh);
    return () => {
      active = false;
      window.removeEventListener("legalflow-assignment-chat", refresh);
      window.removeEventListener("relmm-moderation-changed", refresh);
      window.clearInterval(timer);
    };
  }, [url,search]);

  const latestMessageId = messages.at(-1)?.id;
  useEffect(() => {
    if (stickToBottom.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (!latestMessageId || search) return;
    const through = latestMessageId;
    function markRead() {
      if (document.visibilityState !== "visible" || markedRead.current === through) return;
      markedRead.current = through;
      void api(url + "/read", { method: "POST", body: { through } }).catch(() => {
        if (markedRead.current === through) markedRead.current = "";
      });
    }
    markRead();
    document.addEventListener("visibilitychange", markRead);
    const retry = window.setInterval(markRead, 15000);
    return () => {
      document.removeEventListener("visibilitychange", markRead);
      window.clearInterval(retry);
    };
  }, [latestMessageId, url,search]);

  async function loadOlder() {
    if (paging || !messages[0]) return;
    setPaging(true);
    setActionError("");
    try {
      const result = await api<History>(url + "?" + new URLSearchParams({ before: messages[0].id, ...(search?{q:search}:{}) }));
      stickToBottom.current = false;
      pagesLoaded.current++;
      setMessages(current => mergeMessages(current, result.messages));
      setOlder(result.hasOlder);
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setPaging(false);
    }
  }

  function download(name:string,content:string,type:string){
    const href=URL.createObjectURL(new Blob([content],{type}));
    const a=document.createElement("a");a.href=href;a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(href),1000);
  }
  async function exportThread(format:"word"|"csv"){
    setExporting(true);setActionError("");
    try{
      let all:Message[]=[],before:string|undefined;
      for(let page=0;page<200;page++){
        const result=await api<History>(url+(before?"?"+new URLSearchParams({before}):""));
        all=mergeMessages(all,result.messages);
        if(!result.hasOlder||!result.messages.length)break;
        before=result.messages[0].id;
        if(page===199)throw new Error("Conversation exceeds the export limit of 10,000 messages.");
      }
      const rows=all.map(m=>[new Date(m.sentAt).toLocaleString(),m.authorName,m.body]);
      if(format==="csv"){
        const cell=(v:string)=>'"'+(/^\s*[=+@\-]|^[\t\r]/.test(v)?"'":"")+v.replace(/"/g,'""')+'"';
        download("assignment-conversation.csv","\ufeff"+[["Date","Author","Message"],...rows].map(row=>row.map(cell).join(",")).join("\r\n"),"text/csv;charset=utf-8");
      }else{
        const escape=(v:string)=>v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\n/g,"<br>");
        download("assignment-conversation.doc","<html><meta charset=utf-8><body>"+rows.map(row=>"<p><b>"+escape(row[0]+" · "+row[1])+"</b><br>"+escape(row[2])+"</p>").join("")+"</body></html>","application/msword");
      }
    }catch(e){setActionError((e as Error).message);}finally{setExporting(false);}
  }

  async function send() {
    const body = draft.trim();
    if (!canSend || !serverCanSend || blocked || (!body&&!file.length) || sending) return;
    if(file.length){
      setSending(true);setActionError("");
      try{
        await uploadChatFiles(file,body,fileRequest.current,()=>crypto.randomUUID(),async(f,caption,id)=>{
          const form=new FormData();form.append("file",f);form.append("body",caption);form.append("clientId",id);
          await api(url+"/attachment",{method:"POST",body:form});
        },(f,sentBody)=>{setFile(current=>current.filter(x=>x!==f));setDraft(current=>sentBody&&current.trim()===sentBody?"":current);});
        stickToBottom.current=true;
      }catch(error){setActionError((error as Error).message+" Remaining attachments can be retried.");}
      finally{setSending(false);}
      try{const result=await api<History>(url);setMessages(current=>mergeMessages(current,result.messages));}catch(error){setActionError((error as Error).message);}
      return;
    }
    if (draftRequest.current?.body !== body) draftRequest.current = { body, clientId: crypto.randomUUID() };
    setSending(true);
    setActionError("");
    try {
      const message = await api<Message>(url, { method: "POST", body: draftRequest.current });
      draftRequest.current = null;
      stickToBottom.current = true;
      setMessages(current => mergeMessages(current, [message]));
      setDraft("");
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className={fullScreen ? "flex h-full min-h-0 flex-col bg-background" : "tb-panel space-y-4"} aria-label="Assignment chat">
      {fullScreen ? (
        <header className="flex min-h-[76px] items-center gap-3 border-b px-4 sm:px-6">
          {onBack && <Button type="button" variant="ghost" size="icon" onClick={onBack} aria-label="Back to conversations"><ArrowLeft /></Button>}
          {conversation&&<ProfileAvatar id={conversation.member} name={conversation.name} version={conversation.avatarVersion} className="size-12"/>}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-semibold">{conversation?.name || "Assignment conversation"}</h2>
            <p className="truncate text-sm text-muted-foreground">{conversation?.address || conversation?.title || "Private property conversation"}</p>
          </div>
          {peer&&peer!==userId&&<SafetyActions userId={peer} name={peerName}/>}<SafetySettingsButton/>
        </header>
      ) : (
        <div><h3>Assignment chat</h3><p className="text-muted-foreground">Private property conversation with the office and authorized participants.</p></div>
      )}
      <ChatToolbar value={searchInput} onChange={setSearchInput} search={search} exporting={exporting}
       onSearch={()=>{const q=searchInput.trim();if(q!==search){setMessages([]);setSearch(q);}}}
       onClear={()=>{setSearchInput("");if(search){setMessages([]);setSearch("");}}}
       onExport={format=>void exportThread(format)}/>
      <div className={fullScreen ? "flex min-h-0 flex-1 flex-col overflow-hidden" : "space-y-4"}>
        <div className={fullScreen ? "flex min-h-0 flex-1 flex-col bg-muted/20" : "space-y-3"}>
          {older && <div className={fullScreen ? "border-b px-4 py-2 text-center" : ""}><Button type="button" variant="outline" size="sm" disabled={paging} onClick={loadOlder}>{paging ? "Loading…" : "Load older messages"}</Button></div>}
          {loadError && <p role="alert" className="px-4 py-2 text-sm text-destructive">{loadError}</p>}
          <div ref={log} aria-label="Messages" tabIndex={0}
            className={fullScreen ? "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-5 sm:px-8" : "max-h-80 min-h-24 space-y-3 overflow-y-auto rounded-xl bg-muted/30 p-3"}
            onScroll={event => { const el = event.currentTarget; stickToBottom.current = el.scrollHeight - el.clientHeight - el.scrollTop < 32; }}>
            {loading && <p role="status" className="m-auto text-sm text-muted-foreground">Loading messages…</p>}
            {!loading && !loadError && !messages.length && <p className="m-auto text-sm text-muted-foreground">No messages yet. Start the conversation below.</p>}
            {messages.map((message,index) => (
              <div key={message.id} className="contents">
              {(index===0||new Date(message.sentAt).toDateString()!==new Date(messages[index-1].sentAt).toDateString())&&
                <div className="self-center rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">{new Date(message.sentAt).toLocaleDateString([], {dateStyle:"long"})}</div>}
              <article key={message.id} className={`w-fit max-w-[88%] rounded-2xl px-4 py-2.5 shadow-sm ${message.authorId === userId ? "ml-auto rounded-br-md bg-primary !text-white" : "rounded-bl-md border bg-card"}`}>
                <div className={`mb-1 flex flex-wrap items-baseline gap-x-2 text-xs ${message.authorId === userId ? "!text-white" : "text-muted-foreground"}`}>
                  <strong className={message.authorId === userId ? "!text-white" : "text-foreground"}>{message.authorId === userId ? "You" : message.authorName}</strong>
                  <time dateTime={message.sentAt}>{new Date(message.sentAt).toLocaleString([], {dateStyle:"medium",timeStyle:"short"})}</time>
                </div>
                <p className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${message.authorId === userId ? "!text-white" : ""}`}>{message.attachment&&message.body===message.attachment.name?null:messageLinkParts(message.body).map((part,i)=>part.id?<a key={i} className="underline font-semibold" href={"/task-board?assignment="+encodeURIComponent(part.id)}>Open assignment</a>:part.text)}</p>
                {message.attachment&&<ChatAttachment url={url+"/"+message.id+"/attachment"} file={message.attachment}/>}
                {message.authorId!==userId&&<SafetyActions userId={message.authorId} name={message.authorName} source={{kind:"property_message",id:message.id}}/>}
                
              </article></div>
            ))}
          </div>
        </div>
        {canSend && serverCanSend && <>
          {blocked&&<p className="border-t p-2 text-center text-sm text-muted-foreground">You have blocked this contact. Unblock them to send direct property messages.</p>}
          <ChatComposer value={draft} onChange={setDraft} onSend={()=>void send()} files={file} onFiles={setFile} busy={sending} disabled={!!loadError||blocked} variant="property" capturePhoto/>
          {actionError&&<p role="alert" className="px-4 pb-2 text-sm text-destructive">{actionError}</p>}
        </>}
      </div>
    </section>
  );
}

type Row={peerId?:string;peerName?:string;avatarVersion?:string|null;assignment:string;member:string;name:string;title:string;address:string;unread:number;preview?:string|null;lastAt?:string|null};
type InboxPage={items:Row[];hasMore:boolean;nextOffset:number};
const inboxPageSize=50;
function mergeRows(...groups:Row[][]){const rows=new Map<string,Row>();for(const group of groups)for(const row of group){const key=JSON.stringify([row.assignment,row.member]);if(!rows.has(key))rows.set(key,row);}return [...rows.values()];}
function shortTime(value?:string|null){if(!value)return "";const date=new Date(value);if(Number.isNaN(date.getTime()))return "";const now=new Date();return date.toDateString()===now.toDateString()?date.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):date.toLocaleDateString([],{month:"short",day:"numeric"});}
function PrivateAssignmentInbox({assignmentId,userId,canSend,fullScreen=false,sidePanel=false}:{assignmentId?:string;userId:string;canSend:boolean;fullScreen?:boolean;sidePanel?:boolean}){
 const [q,search]=useState(""),[rows,list]=useState<Row[]>([]),[key,choose]=useState(""),[error,fail]=useState(""),[loading,setLoading]=useState(true),[loadingMore,setLoadingMore]=useState(false),[hasMore,setHasMore]=useState(false);
 const offset=useRef(0),loadMoreRef=useRef<(()=>void)|null>(null);
 useEffect(()=>{let active=true,rev=0,moreInFlight=false;offset.current=0;list([]);choose("");setLoading(true);setLoadingMore(false);setHasMore(false);fail("");
  async function load(append=false){if(moreInFlight)return;if(append)moreInFlight=true;const n=++rev,requestedOffset=append?offset.current:0;if(append)setLoadingMore(true);else setLoading(true);
   try{const params=new URLSearchParams({q,limit:String(inboxPageSize),offset:String(requestedOffset),...(assignmentId?{assignment:assignmentId}:{})});const response=await api<InboxPage|Row[]>("/taskboard/inbox?"+params);const page:InboxPage=Array.isArray(response)?{items:response,hasMore:false,nextOffset:response.length}:response;if(!active||n!==rev)return;
    if(append){offset.current=page.nextOffset;list(current=>mergeRows(current,page.items));}
    else{offset.current=Math.max(offset.current,page.nextOffset);list(current=>requestedOffset===0&&current.length>inboxPageSize?mergeRows(page.items,current.slice(inboxPageSize)):page.items);}
    setHasMore(page.hasMore);fail("");
   }catch(e){if(active&&n===rev){if(!append)list([]);fail((e as Error).message);}}
   finally{if(active&&n===rev){setLoading(false);setLoadingMore(false);}if(append)moreInFlight=false;}
  }
  const initial=window.setTimeout(()=>void load(),250),timer=window.setInterval(()=>{if(!document.hidden&&!moreInFlight)void load()},15000);
  loadMoreRef.current=()=>void load(true);
  const refresh=()=>void load();window.addEventListener("legalflow-assignment-chat",refresh);
  return()=>{active=false;rev++;clearInterval(timer);clearTimeout(initial);window.removeEventListener("legalflow-assignment-chat",refresh);loadMoreRef.current=null;};},[q,userId,assignmentId]);
 const thread=rows.find(r=>JSON.stringify([r.assignment,r.member])===key);
 async function markAllRead(){
  try{await api("/taskboard/chat/read-all",{method:"POST",body:{}});list(current=>current.map(r=>({...r,unread:0})));window.dispatchEvent(new Event("legalflow-assignment-chat"));}
  catch(e){fail((e as Error).message);}
 }
 const inboxList=<>
   <div className="min-h-0 flex-1 overflow-y-auto">
     {!assignmentId && <button type="button" className="px-4 py-2 text-xs font-semibold text-primary" onClick={()=>void markAllRead()}>Mark all assignment messages read</button>}
     {!loading&&!rows.length&&!error&&<div className="px-6 py-14 text-center"><MessageSquare className="mx-auto mb-3 size-8 text-muted-foreground/60"/><p className="font-medium">No conversations found</p><p className="mt-1 text-sm text-muted-foreground">Try a different name, address, or keyword.</p></div>}
     {loading&&!rows.length&&!error&&<p role="status" className="px-5 py-8 text-center text-sm text-muted-foreground">Loading conversations…</p>}
     {rows.map(r=>{const id=JSON.stringify([r.assignment,r.member]),active=id===key;return <button type="button" key={id} onClick={()=>choose(id)} aria-current={active?"true":undefined} className={`flex w-full items-center gap-3 border-b px-4 py-3.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${active?"bg-primary/10":""}`}>
       <span className="relative shrink-0"><ProfileAvatar id={r.member} name={r.name} version={r.avatarVersion} className="size-12"/>
       {r.unread>0&&<span aria-label={r.unread+" unread messages"} className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full border-2 border-card bg-primary px-1 text-[10px] font-bold text-primary-foreground">{r.unread}</span>}</span>
       <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><strong className="truncate text-sm">{r.name}</strong><time className="shrink-0 text-[11px] text-muted-foreground">{shortTime(r.lastAt)}</time></span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{r.address||r.title}</span><span className="mt-1 flex items-center justify-between gap-2"><span className="truncate text-xs text-muted-foreground">{r.preview||r.title||"Assignment conversation"}</span></span></span>
     </button>})}
     {error&&<p role="alert" className="px-4 py-3 text-sm text-destructive">{error}</p>}
   </div>
   <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground"><span>{rows.length} conversation{rows.length===1?"":"s"}{hasMore?" loaded":""}</span>{hasMore&&<Button type="button" variant="outline" size="sm" disabled={loadingMore} onClick={()=>loadMoreRef.current?.()}>{loadingMore?"Loading…":"Load more"}</Button>}</div>
 </>;
 const searchBox=<label className="relative block"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><span className="sr-only">Search crew, address or message</span><input className="h-10 w-full rounded-full border bg-muted/40 pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Search crew, address or message" value={q} maxLength={200} onChange={e=>search(e.target.value)}/></label>;
 if(sidePanel) return <section className="flex h-[min(640px,68vh)] min-h-[420px] flex-col overflow-hidden rounded-xl border bg-card" aria-label="Assignment chat">
   {thread ? <PrivateThread key={JSON.stringify([thread.assignment,thread.member])} assignmentId={thread.assignment} member={thread.member} userId={userId} canSend={canSend} fullScreen conversation={thread} onBack={()=>choose("")} /> : <>
     <header className="border-b px-4 py-4">
       <div className="mb-3 flex items-start justify-between gap-3">
         <div><h3 className="text-base font-semibold">Private conversations</h3><p className="mt-1 text-xs text-muted-foreground">Individual conversations for this service</p></div>
         <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{rows.length}{hasMore?"+":""}</span>
       </div>
       {searchBox}
     </header>
     {inboxList}
   </>}
 </section>;
 if(fullScreen) return <section className="flex min-h-0 flex-1 overflow-hidden bg-card" aria-label="Messages inbox">
   <aside className={`${thread ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r md:w-[340px] lg:w-[390px]`}>
     <div className="border-b px-4 pb-4 pt-5 sm:px-5"><div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-semibold">Inbox</h2><p className="text-xs text-muted-foreground">Property and crew conversations</p></div><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">{rows.length}{hasMore?"+":""}</span></div>
       {searchBox}
     </div>
     {inboxList}
   </aside>
   <div className={`${thread ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
     {thread?<PrivateThread key={JSON.stringify([thread.assignment,thread.member])} assignmentId={thread.assignment} member={thread.member} userId={userId} canSend={canSend} fullScreen conversation={thread} onBack={()=>choose("")}/>:<div className="m-auto hidden max-w-sm px-8 text-center md:block"><span className="mx-auto mb-4 grid size-16 place-items-center rounded-full bg-primary/10 text-primary"><MessageSquare className="size-7"/></span><h2 className="text-lg font-semibold">Your messages</h2><p className="mt-2 text-sm text-muted-foreground">Choose a conversation to see the full thread and reply.</p></div>}
   </div>
 </section>;
 return <section className="tb-panel !space-y-0 overflow-hidden !p-0" aria-label="Group Chat">
   <div className="flex h-[min(720px,72vh)] min-h-[480px] flex-col overflow-hidden rounded-xl bg-card md:flex-row">
     <aside className={`${thread?"hidden md:flex":"flex"} w-full shrink-0 flex-col border-b md:w-[320px] md:border-b-0 md:border-r lg:w-[360px]`}>
       <div className="border-b px-4 pb-4 pt-4"><div className="mb-3 flex items-center justify-between"><div><h3 className="text-base font-semibold">Group Chat</h3><p className="text-xs text-muted-foreground">Find a conversation by crew, address, or message</p></div><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">{rows.length}{hasMore?"+":""}</span></div>{searchBox}</div>
       {inboxList}
     </aside>
     <div className={`${thread?"flex":"hidden md:flex"} min-h-0 min-w-0 flex-1 flex-col`}>
       {thread?<PrivateThread key={JSON.stringify([thread.assignment,thread.member])} assignmentId={thread.assignment} member={thread.member} userId={userId} canSend={canSend} fullScreen conversation={thread} onBack={()=>choose("")}/>:<div className="m-auto hidden max-w-sm px-8 text-center md:block"><span className="mx-auto mb-4 grid size-16 place-items-center rounded-full bg-primary/10 text-primary"><MessageSquare className="size-7"/></span><h3 className="text-lg font-semibold">Choose a conversation</h3><p className="mt-2 text-sm text-muted-foreground">Search the inbox, then select a property thread to read and reply.</p></div>}
     </div>
   </div>
 </section>;
}

type SiteCard={id:string;title:string;status:string;date?:string;address?:string;threadId?:string;closed_at?:string;crewCount:number};
type SiteChannels={id:string;title:string;status:string;closed:boolean;group:Thread|null;walkies:Thread[]};
type SitePage={items:SiteCard[];nextOffset:number;hasMore:boolean};
type AssignmentChatProps={assignmentId?:string;userId:string;canSend:boolean;fullScreen?:boolean;sidePanel?:boolean};

// All entry points share this assignment workspace. Private messages use their
// original taskboard endpoints; shared and Walkie threads use the canonical Connect IDs.
export function AssignmentChat(props:AssignmentChatProps){
 const [chosen,setChosen]=useState<string|null>(props.assignmentId||null);
 const [search,setSearch]=useState(""),[offset,setOffset]=useState(0),[page,setPage]=useState<SitePage|null>(null),[error,setError]=useState("");
 useEffect(()=>{setChosen(props.assignmentId||null);},[props.assignmentId]);
 useEffect(()=>{if(props.assignmentId||chosen)return;let alive=true;const timer=setTimeout(()=>{void api<SitePage>("/connect/site-groups?"+new URLSearchParams({q:search,limit:"50",offset:String(offset)})).then(r=>{if(alive){setPage(r);setError("");}}).catch(e=>{if(alive){setPage(null);setError(e.message);}});},150);return()=>{alive=false;clearTimeout(timer);};},[props.assignmentId,chosen,search,offset]);
 const sizing=props.fullScreen?"flex min-h-0 flex-1 flex-col overflow-hidden":props.sidePanel?"flex h-[min(640px,68vh)] min-h-[420px] flex-col overflow-hidden rounded-xl border":"flex h-[min(760px,78vh)] min-h-[480px] flex-col overflow-hidden rounded-xl border";
 return <section className={sizing+" bg-card"} aria-label="Site Groups">
 {chosen?<AssignmentChannels key={chosen} id={chosen} userId={props.userId} canSend={props.canSend} onBack={props.assignmentId?undefined:()=>setChosen(null)}/>:<>
 <header className="space-y-3 border-b p-4"><h2 className="text-lg font-semibold">Site Groups</h2><input aria-label="Search assignments" placeholder="Search assignment or address" value={search} onChange={e=>{setSearch(e.target.value);setOffset(0);setPage(null);}} className="w-full rounded-lg border bg-background px-3 py-2 text-sm"/></header>
 <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
 {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}{!page&&!error&&<p className="text-sm text-muted-foreground">Loading assignments…</p>}
 {page&&!page.items.length&&<p className="text-sm text-muted-foreground">No assigned site groups found.</p>}
 {page?.items.map(g=><button key={g.id} onClick={()=>setChosen(g.id)} className="flex w-full items-center gap-3 rounded-xl border p-4 text-left hover:bg-muted"><MessageSquare className="size-5 shrink-0 text-primary"/><span className="min-w-0 flex-1"><span className="block font-semibold">{g.title||"Assignment"}</span><span className="block text-xs text-muted-foreground">{[g.address,g.date,g.crewCount+" crew members"].filter(Boolean).join(" · ")}</span></span><span className="text-xs text-muted-foreground">{g.closed_at?"History":g.status}</span></button>)}
 </div><div className="flex items-center justify-between border-t p-3"><Button variant="outline" size="sm" disabled={!offset} onClick={()=>setOffset(x=>Math.max(0,x-50))}>Previous</Button><Button variant="outline" size="sm" disabled={!page?.hasMore} onClick={()=>setOffset(page!.nextOffset)}>Next</Button></div>
 </>}
 </section>;
}
function AssignmentChannels({id,userId,canSend,onBack}:{id:string;userId:string;canSend:boolean;onBack?:()=>void}){
 const me=useMe(),[data,setData]=useState<SiteChannels|null>(null),[tab,setTab]=useState<"group"|"private"|"walkie">("group"),[selected,setSelected]=useState<Thread|null>(null),[error,setError]=useState(""),[peers,setPeers]=useState<{id:string;name:string}[]>([]);
 const path="/connect/assignments/"+encodeURIComponent(id);
 useEffect(()=>{let alive=true;const load=async()=>{try{const result=await api<SiteChannels>(path+"/channels");if(alive){setData(result);setError("");}}catch(e){if(alive){setData(null);setError((e as Error).message);}}};void load();const timer=setInterval(()=>void load(),8000);return()=>{alive=false;clearInterval(timer);};},[path]);
 useEffect(()=>{let alive=true;if(tab==="walkie"&&data&&!data.closed&&me?.role==="crew"){void api<{id:string;name:string}[]>(path+"/peers").then(r=>{if(alive)setPeers(r);}).catch(e=>{if(alive)setError(e.message);});}else setPeers([]);return()=>{alive=false;};},[tab,data?.closed,me?.role,path]);
 async function peer(p:{id:string;name:string}){try{const r=await api<{id:string}>(path+"/walkie",{method:"POST",body:{peerId:p.id}});setSelected({id:r.id,kind:"walkie",assignment_id:id,assignment_title:data?.title,peer_name:p.name});}catch(e){setError((e as Error).message);}}
 function open(t:Thread){setTab("walkie");setSelected(t);}
 const current=selected&&(data?.walkies.find(t=>t.id===selected.id)||selected);
 return <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
 <header className="space-y-3 border-b p-3"><div className="flex items-center gap-2">{onBack&&<Button size="icon" variant="ghost" aria-label="Back to site groups" onClick={onBack}><ArrowLeft/></Button>}<div><h2 className="font-semibold">{data?.title||"Assignment communication"}</h2>{data&&<p className="text-xs text-muted-foreground">{data.closed?"Completed communication · Read only":data.status}</p>}</div></div>
 <div className="flex flex-wrap gap-1"><Button size="sm" variant={tab==="group"?"default":"outline"} onClick={()=>{setTab("group");setSelected(null);}}>Group Chat</Button><Button size="sm" variant={tab==="private"?"default":"outline"} onClick={()=>{setTab("private");setSelected(null);}}>Private conversations</Button>{me?.role==="crew"&&<Button size="sm" variant={tab==="walkie"?"default":"outline"} onClick={()=>{setTab("walkie");setSelected(null);}}>Walkie Talkie</Button>}</div></header>
 {error&&<p role="alert" className="p-3 text-sm text-destructive">{error}</p>}
 {!data&&!error&&<p className="p-4 text-sm text-muted-foreground">Loading communication…</p>}
 {data&&tab==="group"&&(data.group?<ThreadView key={data.group.id} t={data.group} back={()=>setTab("private")} open={open}/>:<p className="p-4 text-sm text-muted-foreground">No shared group history for this assignment. Private conversations are available separately.</p>)}
 {data&&tab==="private"&&<PrivateAssignmentInbox assignmentId={id} userId={userId} canSend={canSend&&!data.closed} fullScreen/>}
 {data&&tab==="walkie"&&me?.role==="crew"&&(current?<ThreadView key={current.id} t={{...current,closed_at:data.closed?(current.closed_at||"closed"):current.closed_at}} back={()=>setSelected(null)} open={open}/>:<div className="min-h-0 flex-1 space-y-2 overflow-auto p-3"><h3 className="font-medium">Private crew conversations</h3>{data.walkies.map(t=><Button key={t.id} className="w-full justify-start" variant="outline" onClick={()=>setSelected(t)}>{t.peer_name||"Walkie Talkie"}</Button>)}{!data.closed&&<><h3 className="pt-2 text-sm font-medium">Start a conversation with assigned crew</h3>{peers.map(p=><Button className="w-full justify-start" key={p.id} variant="outline" onClick={()=>void peer(p)}>{p.name}</Button>)}</>}{!data.walkies.length&&!peers.length&&<p className="text-sm text-muted-foreground">No private crew conversations.</p>}</div>)}
 </div>;
}
