import {messageLinkParts} from "@/lib/assignment-links";
import {ProfileAvatar} from "@/components/lf/profile-avatar";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, MessageSquare, Search, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

type Attachment={name:string;mime:string;bytes:number};
type Message = { attachment?:Attachment|null; avatarVersion?:string|null; id: string; authorId: string; authorName: string; body: string; sentAt: string };
type History = { messages: Message[]; hasOlder: boolean };

function mergeMessages(existing: Message[], incoming: Message[]) {
  const byId = new Map([...existing, ...incoming].map(message => [message.id, message]));
  return [...byId.values()].sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
}

function MessageAttachment({url,file}:{url:string;file:Attachment}){
 const [preview,setPreview]=useState("");
 useEffect(()=>{
  if(!file.mime.startsWith("image/"))return;
  let active=true,objectUrl="";
  void fetch("/api"+url,{credentials:"same-origin"}).then(r=>{if(!r.ok)throw new Error("Preview unavailable");return r.blob();})
   .then(blob=>{if(active){objectUrl=URL.createObjectURL(blob);setPreview(objectUrl);}}).catch(()=>{});
  return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[url,file.mime]);
 return <div className="mt-2 space-y-1">
  {preview&&<img src={preview} alt={file.name} className="max-h-48 max-w-full rounded-lg object-contain"/>}
  <a href={"/api"+url} className="block text-xs font-semibold underline" download>{file.name} · Download</a>
 </div>;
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
  const url = "/taskboard/assignments/" + encodeURIComponent(assignmentId) + "/private/"+encodeURIComponent(member)+"/messages";
  const [messages, setMessages] = useState<Message[]>([]);
  const [older, setOlder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [paging, setPaging] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [file,setFile]=useState<File|null>(null);
  const fileRequest=useRef<{file:File;body:string;clientId:string}|null>(null);
  const [searchInput,setSearchInput]=useState("");
  const [search,setSearch]=useState("");
  const [exporting,setExporting]=useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const draftRequest = useRef<{ body: string; clientId: string } | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const markedRead = useRef("");

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let initial = true;
    let queued = false;
    async function refresh() {
      if (inFlight) { queued = true; return; }
      inFlight = true;
      try {
        const result = await api<History>(url+(search?"?"+new URLSearchParams({q:search}):""));
        if (!active) return;
        setMessages(current => initial?result.messages:mergeMessages(current, result.messages));
        if (initial) setOlder(result.hasOlder);
        initial = false;
        setLoadError("");
      } catch (error) {
        if (!active) return;
        if ([401, 403, 404].includes((error as { status?: number }).status ?? 0)) {
          setMessages([]);
          setOlder(false);
        }
        setLoadError((error as Error).message);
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
    return () => {
      active = false;
      window.removeEventListener("legalflow-assignment-chat", refresh);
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
    if (!canSend || (!body&&!file) || sending) return;
    if(file){
      if(file.size>10*1024*1024){setActionError("Attachments must be 10 MB or smaller.");return;}
      if(fileRequest.current?.file!==file||fileRequest.current.body!==body)fileRequest.current={file,body,clientId:crypto.randomUUID()};
      const form=new FormData();form.append("file",file);form.append("body",body);form.append("clientId",fileRequest.current.clientId);
      setSending(true);setActionError("");
      try{
        await api(url+"/attachment",{method:"POST",body:form});
        fileRequest.current=null;setFile(null);setDraft("");stickToBottom.current=true;
        const result=await api<History>(url);setMessages(current=>mergeMessages(current,result.messages));
      }catch(error){setActionError((error as Error).message);}finally{setSending(false);}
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
          <span className="hidden rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground sm:inline-flex">Assignment chat</span>
        </header>
      ) : (
        <div><h3>Assignment chat</h3><p className="text-muted-foreground">Private property conversation with the office and authorized participants.</p></div>
      )}
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
       <form className="flex min-w-0 flex-1 gap-2" onSubmit={e=>{e.preventDefault();const q=searchInput.trim();if(q!==search){setMessages([]);setSearch(q);}}}>
        <input aria-label="Search conversation" placeholder="Search this conversation" value={searchInput} onChange={e=>setSearchInput(e.target.value)} maxLength={200} className="min-w-0 flex-1 rounded-lg border bg-background px-3 text-sm"/>
        <Button size="sm" type="submit">Search</Button>
        {search&&<Button size="sm" type="button" variant="outline" onClick={()=>{setSearchInput("");setMessages([]);setSearch("");}}>Clear</Button>}
       </form>
       <Button type="button" size="sm" variant="outline" disabled={exporting} onClick={()=>void exportThread("word")}>Word</Button>
       <Button type="button" size="sm" variant="outline" disabled={exporting} onClick={()=>void exportThread("csv")}>Excel CSV</Button>
      </div>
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
                <p className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${message.authorId === userId ? "!text-white" : ""}`}>{messageLinkParts(message.body).map((part,i)=>part.id?<a key={i} className="underline font-semibold" href={"/task-board?assignment="+encodeURIComponent(part.id)}>Open assignment</a>:part.text)}</p>
                {message.attachment&&<MessageAttachment url={url+"/"+message.id+"/attachment"} file={message.attachment}/>}
                <button type="button" className="mt-1 text-xs underline opacity-75" onClick={()=>download("message-"+message.id+".txt",new Date(message.sentAt).toLocaleString()+" · "+message.authorName+"\n"+message.body,"text/plain;charset=utf-8")}>Download text</button>
              </article></div>
            ))}
          </div>
        </div>
        {canSend && (
          <form className={fullScreen ? "border-t bg-background p-3 sm:px-6 sm:py-4" : "space-y-2"} onSubmit={event => { event.preventDefault(); void send(); }}>
            <div className="flex items-end gap-2">
              <label className="sr-only" htmlFor={fullScreen ? "full-message-draft" : "assignment-message-draft"}>Message</label>
              <textarea id={fullScreen ? "full-message-draft" : "assignment-message-draft"} rows={fullScreen ? 2 : 3} value={draft} maxLength={4000} disabled={sending}
                placeholder="Write a message…" className={fullScreen ? "min-h-12 flex-1 resize-none rounded-2xl border bg-muted/30 px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" : "w-full"}
                onChange={event => setDraft(event.target.value)} />
              <label className="cursor-pointer rounded-lg border px-3 py-2 text-xs">
                Attach<input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,application/pdf,.docx,.xlsx,.txt,.csv" disabled={sending} onChange={e=>{setFile(e.target.files?.[0]||null);e.currentTarget.value="";}}/>
              </label>
              <Button className={fullScreen ? "h-11 rounded-full px-4" : ""} disabled={(!draft.trim()&&!file) || sending || !!loadError} aria-label="Send message">
                <Send size={16} /> <span className={fullScreen ? "hidden sm:inline" : ""}>{sending ? "Sending…" : fullScreen ? "Send" : "Send message"}</span>
              </Button>
            </div>
            {file&&<div className="mt-2 flex items-center gap-2 text-xs">{file.name}<button type="button" className="underline" onClick={()=>setFile(null)}>Remove</button></div>}
            {actionError && <p role="alert" className="pt-2 text-sm text-destructive">{actionError}</p>}
          </form>
        )}
      </div>
    </section>
  );
}

type Row={avatarVersion?:string|null;assignment:string;member:string;name:string;title:string;address:string;unread:number;preview?:string|null;lastAt?:string|null};
type InboxPage={items:Row[];hasMore:boolean;nextOffset:number};
const inboxPageSize=50;
function mergeRows(...groups:Row[][]){const rows=new Map<string,Row>();for(const group of groups)for(const row of group){const key=JSON.stringify([row.assignment,row.member]);if(!rows.has(key))rows.set(key,row);}return [...rows.values()];}
function shortTime(value?:string|null){if(!value)return "";const date=new Date(value);if(Number.isNaN(date.getTime()))return "";const now=new Date();return date.toDateString()===now.toDateString()?date.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}):date.toLocaleDateString([],{month:"short",day:"numeric"});}
export function AssignmentChat({assignmentId,userId,canSend,fullScreen=false,sidePanel=false}:{assignmentId?:string;userId:string;canSend:boolean;fullScreen?:boolean;sidePanel?:boolean}){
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
 const thread=rows.find(r=>JSON.stringify([r.assignment,r.member])===key) || (assignmentId && rows.length===1?rows[0]:undefined);
 async function markAllRead(){
  try{await api("/taskboard/chat/read-all",{method:"POST",body:{}});list(current=>current.map(r=>({...r,unread:0})));window.dispatchEvent(new Event("legalflow-assignment-chat"));}
  catch(e){fail((e as Error).message);}
 }
 const inboxList=<>
   <div className="min-h-0 flex-1 overflow-y-auto">
     {!assignmentId && <button type="button" className="px-4 py-2 text-xs font-semibold text-primary" onClick={()=>void markAllRead()}>Mark all property messages read</button>}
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
         <div><h3 className="text-base font-semibold">Assignment messages</h3><p className="mt-1 text-xs text-muted-foreground">Private conversation for this service</p></div>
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
 return <section className="tb-panel !space-y-0 overflow-hidden !p-0" aria-label="Property inbox">
   <div className="flex h-[min(720px,72vh)] min-h-[480px] flex-col overflow-hidden rounded-xl bg-card md:flex-row">
     <aside className={`${thread?"hidden md:flex":"flex"} w-full shrink-0 flex-col border-b md:w-[320px] md:border-b-0 md:border-r lg:w-[360px]`}>
       <div className="border-b px-4 pb-4 pt-4"><div className="mb-3 flex items-center justify-between"><div><h3 className="text-base font-semibold">Property inbox</h3><p className="text-xs text-muted-foreground">Find a conversation by crew, address, or message</p></div><span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">{rows.length}{hasMore?"+":""}</span></div>{searchBox}</div>
       {inboxList}
     </aside>
     <div className={`${thread?"flex":"hidden md:flex"} min-h-0 min-w-0 flex-1 flex-col`}>
       {thread?<PrivateThread key={JSON.stringify([thread.assignment,thread.member])} assignmentId={thread.assignment} member={thread.member} userId={userId} canSend={canSend} fullScreen conversation={thread} onBack={()=>choose("")}/>:<div className="m-auto hidden max-w-sm px-8 text-center md:block"><span className="mx-auto mb-4 grid size-16 place-items-center rounded-full bg-primary/10 text-primary"><MessageSquare className="size-7"/></span><h3 className="text-lg font-semibold">Choose a conversation</h3><p className="mt-2 text-sm text-muted-foreground">Search the inbox, then select a property thread to read and reply.</p></div>}
     </div>
   </div>
 </section>;
}
