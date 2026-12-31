import {ChatComposer} from "./chat-composer";
import {ChatAttachment,type ChatFile} from "./chat-attachment";
import {uploadChatFiles,type UploadAttempt} from "@/lib/chat-upload";
import {useCallback,useEffect,useRef,useState} from "react";
import {api} from "@/lib/api";
import {boardKey, categoryKey, connectCategories, duplicateBoardName, threadsInCategory} from "@/lib/connect-categories";
import {useMe} from "@/lib/store";
import {Button} from "@/components/ui/button";
import {Bell,MessageSquare,Users,ShieldCheck,Radio,ChevronLeft,Plus,Send,Search,Flag} from "lucide-react";
type Thread={id:string;kind:"status"|"board"|"site"|"walkie";board_name?:string|null;participant_name?:string;assignment_title?:string;assignment_id?:string|null;peer_name?:string;preview?:string;unread?:number;status?:string;closed_at?:string;archived_at?:string};
type Person={id:string;name:string;role:string;member_type?:"staff"|"participant"};
type Board={id:string;name:string;kind:"crew"|"customer";direction:"one_way"|"two_way";archived_at?:string;member_count:number};
type Msg={id:string;body:string;authorName:string;sentAt:string;own:boolean;auditActorName?:string;attachment?:ChatFile|null};
type Hist={messages:Msg[];canSend:boolean;hasOlder:boolean};
type SentAnnouncement={id:string;body:string;sentAt:string;senderName:string;recipientCount:number;hiddenCount:number};
type AnnouncementHistory={items:SentAnnouncement[];nextOffset:number;hasMore:boolean};
type Report={id:string;body:string;reason:string;created_at:string};
const root="/connect",officeRoles=["owner","manager","staff"];
const title=(t:Thread)=>t.kind==="status"?"Status Notification":t.kind==="board"?(t.board_name||"Compliance")+(t.participant_name?" · "+t.participant_name:""):t.kind==="site"?"Site Group Chat":t.peer_name||"Walkie Talkie";
const readOnly=(t:Thread)=>!!(t.closed_at||t.archived_at||["Completed","Cancelled"].includes(t.status||""));
const input="w-full rounded-lg border bg-background px-3 py-2 text-sm";
const message=(e:unknown)=>e instanceof Error?e.message:"Request failed";
const call=(path:string,method:string,body:unknown)=>api(root+path,{method,body});

export function ConnectPanel(){
 const me=useMe(),admin=me?.role==="owner"||(me?.role==="manager"&&!!me?.permissions?.["connect.manage"]),moderator=me?.role==="owner"||(me?.role==="manager"&&!!me?.permissions?.["moderation.manage"]);
 const [tab,setTab]=useState<"inbox"|"boards"|"announcements"|"reports">("inbox");
 const [category,setCategory]=useState("");
 return <section className="flex min-h-0 flex-1 flex-col bg-background">
  <div className="flex flex-wrap items-center gap-2 border-b bg-card px-4 py-3">
   <Button size="sm" variant={tab==="inbox"?"default":"outline"} onClick={()=>setTab("inbox")}><MessageSquare className="mr-2 size-4"/>Conversations</Button>
   {admin&&<><Button size="sm" variant={tab==="boards"?"default":"outline"} onClick={()=>setTab("boards")}><ShieldCheck className="mr-2 size-4"/>Communication boards</Button><Button size="sm" variant={tab==="announcements"?"default":"outline"} onClick={()=>setTab("announcements")}><Bell className="mr-2 size-4"/>Announcements</Button></>}
   {moderator&&<Button size="sm" variant={tab==="reports"?"default":"outline"} onClick={()=>setTab("reports")}><Flag className="mr-2 size-4"/>Reports</Button>}
  </div>
  {tab==="inbox"?<Inbox admin={admin} category={category} setCategory={setCategory}/>:tab==="boards"&&admin?<Boards viewBoard={b=>{setCategory(boardKey(b.name));setTab("inbox");}}/>:tab==="announcements"&&admin?<Announcements/>:tab==="reports"&&moderator?<Reports/>:null}
 </section>;
}
function Inbox({admin,category,setCategory}:{admin:boolean;category:string;setCategory:(key:string)=>void}){
 const [boards,setBoards]=useState<Board[]>([]),[boardError,setBoardError]=useState(""),[boardsReady,setBoardsReady]=useState(!admin);
 useEffect(()=>{if(!admin){setBoards([]);setBoardsReady(true);return;}let active=true;const load=async()=>{try{const data=await api<Board[]>(root+"/admin/boards");if(active){setBoards(data);setBoardError("");setBoardsReady(true);}}catch(e){if(active){setBoardError(message(e));setBoardsReady(false);}}};void load();const timer=setInterval(()=>void load(),8000);return()=>{active=false;clearInterval(timer);};},[admin]);
 const [threads,setThreads]=useState<Thread[]>([]),[selected,select]=useState<Thread|null>(null),[filter,setFilter]=useState(""),[error,setError]=useState(""),[loading,setLoading]=useState(true),[pages,setPages]=useState(1),[hasMore,setHasMore]=useState(false);
 useEffect(()=>{
  let alive=true,running=false;
  async function load(){if(running)return;running=true;try{let rows:Thread[]=[],offset=0,more=false;for(let i=0;i<pages;i++){const r=await api<{items:Thread[];nextOffset:number;hasMore:boolean}>(root+"/threads?limit=100&offset="+offset);rows.push(...r.items);offset=r.nextOffset;more=r.hasMore;if(!more)break;}if(alive){setThreads(rows);setHasMore(more);setError("");}}catch(e){if(alive){setError(message(e));setThreads([]);}}finally{if(alive)setLoading(false);running=false;}}
  void load();const timer=setInterval(()=>void load(),8000);return()=>{alive=false;clearInterval(timer);};
 },[pages]);
 const categories=connectCategories(selected?.kind==="walkie"&&!threads.some(t=>t.id===selected.id)?[...threads,selected]:threads,boards);
 const current=categories.find(c=>c.key===category);
 const term=filter.toLowerCase(),rows=threadsInCategory(threads,boardsReady?current:undefined).filter(t=>[title(t),t.preview,t.assignment_title].some(x=>x?.toLowerCase().includes(term)));
 const active=selected&&boardsReady&&!current?.ambiguous&&current&&categoryKey(selected)===current.key?threads.find(t=>t.id===selected.id)??(selected.kind==="walkie"?selected:null):null;
 function choose(key:string){select(null);setFilter("");setCategory(key);}
 function openThread(t:Thread){setCategory(categoryKey(t)||"");setFilter("");select(t);}
 return <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
  <div className="border-b bg-card px-4 py-3">
   <label htmlFor="connect-board-filter" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Choose a board or channel</label>
   <select id="connect-board-filter" className={input+" max-w-lg"} value={category} onChange={e=>choose(e.target.value)} disabled={!boardsReady}>
    <option value="">Select a board or channel</option>
    {categories.filter(c=>c.kind==="board").length>0&&<optgroup label="Communication boards">{categories.filter(c=>c.kind==="board").map(c=><option key={c.key} value={c.key}>{c.name}{c.archived?" (Archived)":""}{c.unread?" · "+c.unread+" unread":""}</option>)}</optgroup>}
    {categories.some(c=>c.kind!=="board")&&<optgroup label="Other channels">{categories.filter(c=>c.kind!=="board").map(c=><option key={c.key} value={c.key}>{c.name}{c.unread?" · "+c.unread+" unread":""}</option>)}</optgroup>}
   </select>
   {boardError&&<p role="alert" className="mt-2 text-sm text-destructive">{boardError}</p>}
   {current?.ambiguous&&<p role="alert" className="mt-2 text-sm text-destructive">More than one board has this name. Rename the boards in Communication boards before opening conversations.</p>}
   {hasMore&&<div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">More conversations and channels may be available.<Button size="sm" variant="outline" onClick={()=>setPages(x=>x+1)}>Load more conversations</Button></div>}
  </div>
  <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(230px,0.85fr)_minmax(0,1.6fr)]">
   <aside className={`${active?"hidden lg:flex":"flex"} min-h-0 flex-col border-r bg-card`}>
    <div className="space-y-2 border-b p-3"><h2 className="truncate text-sm font-semibold">{current?.name||"Conversations"}</h2><div className="relative"><Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground"/><input className={input+" pl-8"} placeholder="Search this board" value={filter} disabled={!current||current.ambiguous||!boardsReady} onChange={e=>setFilter(e.target.value)}/></div></div>
    <div className="flex-1 overflow-y-auto p-2">
     {error&&<p role="alert" className="p-3 text-sm text-destructive">{error}</p>}{(loading||!boardsReady&&!boardError)&&<p className="p-3 text-sm text-muted-foreground">Loading…</p>}
     {!loading&&boardsReady&&!error&&!current&&<p className="p-3 text-sm text-muted-foreground">Select a board or channel above to see its conversations.</p>}
     {!loading&&boardsReady&&current&&!current.ambiguous&&!rows.length&&!error&&<p className="p-3 text-sm text-muted-foreground">{filter?"No matching conversations.":"No conversations in this board yet."}</p>}
     {rows.map(t=>{const Icon=t.kind==="status"?Bell:t.kind==="board"?ShieldCheck:t.kind==="site"?Users:Radio;return <button key={t.id} onClick={()=>select(t)} className={`mb-1 flex w-full items-center gap-3 rounded-lg p-3 text-left ${active?.id===t.id?"bg-primary/10":"hover:bg-muted"}`}>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-neutral-900 text-yellow-400"><Icon className="size-5"/></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{t.kind==="board"&&t.participant_name?t.participant_name:title(t)}</span><span className="block truncate text-xs text-muted-foreground">{readOnly(t)?"History · ":null}{t.assignment_title||t.preview||"Open conversation"}</span></span>
      {!!t.unread&&<span className="rounded-full bg-primary px-2 py-1 text-xs text-primary-foreground">{t.unread}</span>}
     </button>;})}
    </div>
   </aside>
   {active?<ThreadView key={active.id} t={active} back={()=>select(null)} open={openThread}/>:<div className="hidden place-items-center lg:grid"><p className="text-sm text-muted-foreground">{current?"Select a conversation":"Choose a board to get started"}</p></div>}
  </div>
 </div>;
}
function ThreadView({t,back,open}:{t:Thread;back:()=>void;open:(t:Thread)=>void}){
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
 return <section className="flex min-h-0 min-w-0 flex-col">
  <header className="flex items-center gap-3 border-b bg-card p-4"><Button variant="ghost" size="icon" className="lg:hidden" onClick={back}><ChevronLeft/></Button><div className="flex-1"><h2 className="font-semibold">{title(t)}</h2><p className="text-xs text-muted-foreground">{t.assignment_title|| (canSend?"Active conversation":"Read only")}</p></div>{t.kind==="site"&&me?.role==="crew"&&canSend&&<Button variant="outline" size="sm" onClick={()=>void loadPeers()}>Walkie Talkie</Button>}</header>
  {peers&&<div className="flex flex-wrap items-center gap-2 border-b p-3">{peers.map(p=><Button key={p.id} size="sm" variant="outline" onClick={()=>void walkie(p)}>{p.name}</Button>)}{!peers.length&&<span>No other assigned crew.</span>}<Button variant="ghost" size="sm" onClick={()=>setPeers(null)}>Close</Button></div>}
  <div className="flex-1 overflow-auto p-4">
   {error&&<p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}{older&&pageCount<20&&<Button variant="outline" onClick={()=>setPageCount(x=>x+1)}>Earlier messages</Button>}
   <div className="space-y-3">{rows.map(m=><div key={m.id} className={`flex ${m.own?"justify-end":"justify-start"}`}><div className={`max-w-[85%] rounded-2xl border px-4 py-3 ${m.own?"bg-primary/10":"bg-card"}`}><div className="text-xs font-semibold text-primary">{m.authorName}{m.auditActorName&&m.auditActorName!==m.authorName?" · "+m.auditActorName:""}</div>{m.body!==m.attachment?.name&&<p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>}{m.attachment&&<ChatAttachment file={m.attachment} url={url+"/messages/"+encodeURIComponent(m.id)+"/attachment"}/>}<div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">{new Date(m.sentAt).toLocaleString()}{!m.own&&<button className="underline" onClick={()=>{setReport(m);setReason("");}}>Report</button>}</div></div></div>)}</div>
   <div ref={bottom}/>
  </div>
  {report&&<div className="space-y-2 border-t p-3"><label>Report reason<input className={input} value={reason} onChange={e=>setReason(e.target.value)} maxLength={1000}/></label><Button disabled={busy||!reason.trim()} onClick={()=>void reportMessage()}>Submit report</Button><Button variant="ghost" onClick={()=>setReport(null)}>Cancel</Button></div>}
  {canSend&&!readOnly(t)?<ChatComposer value={draft} onChange={setDraft} onSend={()=>void send()} files={files} onFiles={setFiles} busy={busy} capturePhoto/>:<p className="border-t p-4 text-center text-sm text-muted-foreground">Read-only conversation</p>}
 </section>;
}
function PersonPicker({people,selected,setSelected,label}:{people:Person[];selected:string[];setSelected:(v:string[])=>void;label:string}){
 return <div className="space-y-2"><h3 className="font-medium">{label} ({selected.length} selected)</h3><div className="max-h-56 overflow-auto rounded-lg border p-2">{people.map(p=><label key={p.id} className="flex cursor-pointer items-center gap-2 rounded p-2 text-sm hover:bg-muted"><input type="checkbox" checked={selected.includes(p.id)} onChange={e=>setSelected(e.target.checked?[...selected,p.id]:selected.filter(x=>x!==p.id))}/><span>{p.name}</span><span className="ml-auto text-xs text-muted-foreground">{p.role}</span></label>)}{!people.length&&<p className="p-2 text-sm text-muted-foreground">No matching accounts</p>}</div></div>;
}
function usePeople(query:string){
 const [people,setPeople]=useState<Person[]>([]),[error,setError]=useState("");
 useEffect(()=>{let active=true;const timer=setTimeout(()=>{void api<Person[]>(root+"/admin/users?q="+encodeURIComponent(query)).then(r=>{if(active){setPeople(r);setError("");}}).catch(e=>{if(active)setError(message(e));});},250);return()=>{active=false;clearTimeout(timer);};},[query]);return {people,error};
}
function Boards({viewBoard}:{viewBoard:(b:Board)=>void}){
 const [boards,setBoards]=useState<Board[]>([]),[selected,setSelected]=useState<Board|null>(null),[name,setName]=useState(""),[kind,setKind]=useState<Board["kind"]>("crew"),[direction,setDirection]=useState<Board["direction"]>("two_way"),[staff,setStaff]=useState<string[]>([]),[participants,setParticipants]=useState<string[]>([]),[members,setMembers]=useState<Person[]>([]),[query,setQuery]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const {people,error:peopleError}=usePeople(query);
 const merged=[...new Map([...members,...people].map(p=>[p.id,p])).values()];
 const refresh=async()=>{try{setBoards(await api<Board[]>(root+"/admin/boards"));}catch(e){setError(message(e));}};
 useEffect(()=>{void refresh();},[]);
 async function choose(b:Board){setSelected(b);setName(b.name);setKind(b.kind);setDirection(b.direction);setStaff([]);setParticipants([]);setMembers([]);setError("");setBusy(true);try{const p=await api<Person[]>(root+"/admin/boards/"+b.id+"/members");setMembers(p);setStaff(p.filter(x=>x.member_type==="staff").map(x=>x.id));setParticipants(p.filter(x=>x.member_type==="participant").map(x=>x.id));}catch(e){setError(message(e));setSelected(null);}finally{setBusy(false);}}
 function reset(){setSelected(null);setName("");setKind("crew");setDirection("two_way");setStaff([]);setParticipants([]);setMembers([]);setNotice("");setError("");}
 async function save(){if(!name.trim()||busy)return;setBusy(true);setError("");try{const latest=await api<Board[]>(root+"/admin/boards");setBoards(latest);if(duplicateBoardName(name,latest,selected?.id)){setError("Board names must be unique. Choose a different name.");return;}let board:Board;if(selected){board=await call("/admin/boards/"+selected.id,"PATCH",{name:name.trim(),direction,archived:!!selected.archived_at});}else{board=await call("/admin/boards","POST",{name:name.trim(),kind,direction});}setSelected(board);if(!board.archived_at)await call("/admin/boards/"+board.id+"/members","PUT",{staff,participants});setNotice("Communication board saved.");await refresh();}catch(e){setError(message(e));}finally{setBusy(false);}}
 async function archive(){if(!selected||busy)return;setBusy(true);try{const b=await call("/admin/boards/"+selected.id,"PATCH",{name:selected.name,direction:selected.direction,archived:!selected.archived_at});setSelected(b);setNotice(b.archived_at?"Board archived.":"Board restored.");await refresh();}catch(e){setError(message(e));}finally{setBusy(false);}}
 return <div className="grid min-h-0 flex-1 overflow-auto lg:grid-cols-[300px_minmax(0,1fr)]">
  <aside className="border-r bg-card p-4"><Button className="mb-3 w-full" disabled={busy} onClick={reset}><Plus className="mr-2 size-4"/>New board</Button>{boards.map(b=><button disabled={busy} key={b.id} onClick={()=>void choose(b)} className={`mb-2 w-full rounded-lg border p-3 text-left ${selected?.id===b.id?"bg-primary/10":"hover:bg-muted"}`}><b>{b.name}</b><p className="text-xs text-muted-foreground">{b.kind} · {b.direction.replace("_"," ")} · {b.member_count} members {b.archived_at?"· Archived":""}</p></button>)}</aside>
  <main className="mx-auto w-full max-w-3xl space-y-4 p-5"><h2 className="text-xl font-semibold">{selected?"Edit communication board":"Create communication board"}</h2>{(error||peopleError)&&<p role="alert" className="text-sm text-destructive">{error||peopleError}</p>}{notice&&<p role="status" className="text-sm text-green-700">{notice}</p>}
   <label className="block text-sm font-medium">Board name<input className={input} placeholder="COX - GA" value={name} onChange={e=>setName(e.target.value)} maxLength={100}/></label>
   <div className="grid grid-cols-2 gap-3"><label className="text-sm">Audience<select className={input} disabled={!!selected} value={kind} onChange={e=>{setKind(e.target.value as Board["kind"]);setParticipants([]);}}><option value="crew">Crew</option><option value="customer">Customers</option></select></label><label className="text-sm">Communication<select className={input} value={direction} onChange={e=>setDirection(e.target.value as Board["direction"])}><option value="two_way">Two-way</option><option value="one_way">One-way</option></select></label></div>
   <input aria-label="Search users" className={input} placeholder="Search active accounts" value={query} onChange={e=>setQuery(e.target.value)}/>
   <PersonPicker people={merged.filter(p=>officeRoles.includes(p.role))} selected={staff} setSelected={setStaff} label="Office team"/>
   <PersonPicker people={merged.filter(p=>p.role===kind)} selected={participants} setSelected={setParticipants} label={kind==="crew"?"Crew members":"Customers"}/>
   <div className="flex flex-wrap gap-2"><Button disabled={busy||!name.trim()} onClick={()=>void save()}>{busy?"Saving…":"Save board"}</Button>{selected&&<Button variant="outline" disabled={busy||duplicateBoardName(selected.name,boards,selected.id)} onClick={()=>viewBoard(selected)}>View conversations</Button>}{selected&&<Button variant="outline" disabled={busy} onClick={()=>void archive()}>{selected.archived_at?"Restore board":"Archive board"}</Button>}</div>
  </main>
 </div>;
}
function AnnouncementHistoryPanel({refreshKey}:{refreshKey:number}){
 const [search,setSearch]=useState(""),[query,setQuery]=useState(""),[offset,setOffset]=useState(0),[history,setHistory]=useState<AnnouncementHistory|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[reload,setReload]=useState(0);
 useEffect(()=>{const timer=setTimeout(()=>{setQuery(search.trim());setOffset(0);},250);return()=>clearTimeout(timer);},[search]);
 useEffect(()=>{setOffset(0);},[refreshKey]);
 useEffect(()=>{
   let active=true;setLoading(true);setError("");setHistory(null);
   void api<AnnouncementHistory>(root+"/admin/announcements?limit=25&offset="+offset+"&q="+encodeURIComponent(query)).then(data=>{if(active)setHistory(data);}).catch(e=>{if(active)setError(message(e));}).finally(()=>{if(active)setLoading(false);});
   return()=>{active=false;};
 },[query,offset,refreshKey,reload]);
 return <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="text-lg font-semibold">Sent announcements</h2><p className="text-xs text-muted-foreground">Previously sent Status Notifications</p></div><Button size="sm" variant="outline" disabled={loading} onClick={()=>setReload(x=>x+1)}>Refresh</Button></div>
  <div className="relative"><Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground"/><input aria-label="Search sent announcements" className={input+" pl-8"} placeholder="Search sent announcements" value={search} onChange={e=>setSearch(e.target.value)} maxLength={200}/></div>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {loading&&<p role="status" className="text-sm text-muted-foreground">Loading sent announcements…</p>}
  {history&&!history.items.length&&<p className="py-6 text-center text-sm text-muted-foreground">{query?"No matching announcements.":"No announcements sent yet."}</p>}
  <div className="space-y-3">{history?.items.map(a=><article key={a.id} className="space-y-2 rounded-lg border p-4">
   <div className="flex flex-wrap items-center justify-between gap-2"><span className="flex items-center gap-2 text-xs font-semibold text-primary"><Bell className="size-4"/>Status Notification</span><span className="text-xs text-muted-foreground">{new Date(a.sentAt).toLocaleString()}</span></div>
   <p className="whitespace-pre-wrap break-words text-sm">{a.body}</p>
   <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-2 text-xs text-muted-foreground"><span>Sent by {a.senderName}</span><span className="flex items-center gap-1"><Users className="size-3.5"/>{a.recipientCount} {a.recipientCount===1?"recipient":"recipients"}</span>{a.hiddenCount>0&&<span>{a.hiddenCount} moderated</span>}</div>
  </article>)}</div>
  {(offset>0||history?.hasMore)&&<div className="flex items-center justify-between gap-2"><Button size="sm" variant="outline" disabled={loading||offset===0} onClick={()=>setOffset(x=>Math.max(0,x-25))}>Previous</Button><span className="text-xs text-muted-foreground">Page {Math.floor(offset/25)+1}</span><Button size="sm" variant="outline" disabled={loading||!history?.hasMore} onClick={()=>setOffset(history!.nextOffset)}>Next</Button></div>}
 </section>;
}
function Announcements(){
 const [all,setAll]=useState(true),[selected,setSelected]=useState<string[]>([]),[query,setQuery]=useState(""),[body,setBody]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[historyRevision,setHistoryRevision]=useState(0);
 const {people,error:peopleError}=usePeople(query),pending=useRef<{key:string;id:string}|null>(null);
 async function send(){if(busy||!body.trim()||(!all&&!selected.length))return;setBusy(true);setError("");const key=JSON.stringify([body.trim(),all,[...selected].sort()]);if(pending.current?.key!==key)pending.current={key,id:crypto.randomUUID()};try{const r=await call("/admin/announcements","POST",{clientId:pending.current.id,body:body.trim(),allCrew:all,recipients:all?[]:selected});setNotice("Announcement sent to "+r.recipientCount+" crew members.");setBody("");setSelected([]);pending.current=null;setHistoryRevision(x=>x+1);}catch(e){setError(message(e));}finally{setBusy(false);}}
 return <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-5"><div className="mx-auto grid max-w-6xl items-start gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]"><section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5"><h2 className="text-lg font-semibold">New announcement</h2><p className="text-sm text-muted-foreground">Send a one-way Status Notification to crew. Replies are disabled.</p>{(error||peopleError)&&<p role="alert" className="text-destructive">{error||peopleError}</p>}{notice&&<p role="status" className="text-green-700">{notice}</p>}
  <div className="flex flex-wrap gap-4 text-sm"><label><input type="radio" checked={all} onChange={()=>setAll(true)}/> All crew</label><label><input type="radio" checked={!all} onChange={()=>setAll(false)}/> Selected crew</label></div>
  {!all&&<><input className={input} placeholder="Search crew" value={query} onChange={e=>setQuery(e.target.value)}/><PersonPicker people={people.filter(x=>x.role==="crew")} selected={selected} setSelected={setSelected} label="Recipients"/></>}
  <label className="block text-sm font-medium">Announcement<textarea className={input} rows={7} maxLength={4000} value={body} onChange={e=>setBody(e.target.value)}/></label>
  <Button disabled={busy||!body.trim()||(!all&&!selected.length)} onClick={()=>void send()}>{busy?"Sending…":"Send announcement"}</Button>
 </section><AnnouncementHistoryPanel refreshKey={historyRevision}/></div></div>;
}
function Reports(){
 const [rows,setRows]=useState<Report[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function load(){try{setRows(await api<Report[]>(root+"/admin/reports"));}catch(e){setError(message(e));}}
 useEffect(()=>{void load();},[]);
 async function resolve(id:string,resolution:"hidden"|"dismissed"){setBusy(true);try{await call("/admin/reports/"+id+"/resolve","POST",{resolution});await load();}catch(e){setError(message(e));}finally{setBusy(false);}}
 return <div className="space-y-3 overflow-auto p-5"><h2 className="font-semibold">Open Connect reports</h2>{error&&<p role="alert" className="text-destructive">{error}</p>}{!rows.length&&<p className="text-muted-foreground">No open reports.</p>}{rows.map(r=><div key={r.id} className="space-y-2 rounded-lg border bg-card p-4"><p className="text-sm">{r.reason}</p><p className="whitespace-pre-wrap rounded bg-muted p-2 text-sm">{r.body}</p><p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</p><Button disabled={busy} variant="outline" onClick={()=>void resolve(r.id,"dismissed")}>Dismiss</Button> <Button disabled={busy} onClick={()=>void resolve(r.id,"hidden")}>Hide message</Button></div>)}</div>;
}
