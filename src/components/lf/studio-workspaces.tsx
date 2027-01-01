import {DocumentAutomation} from "./document-automation";
import { readCanvasProject,type CanvasDraft } from "@/lib/pdf-canvas";
import { useEffect,useState,useRef } from "react";
import { ArrowLeft,ArrowRight,BriefcaseBusiness,CheckCircle2,Clock3,Download,FilePenLine,FileText,FolderOpen,Plus,RefreshCw,Search,Send,Upload,Users,FilePlus2, Bookmark, ShieldCheck, Trash2, Layers3, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogFooter } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { useMe } from "@/lib/store";
import { can } from "@/lib/access";
import { studioBase,workspacePath,saveStudioFile,downloadStudioFile,downloadFile,downloadTemplate,type StudioTemplate,type StudioTemplateDetail,type Workspace,type StudioFile,type StudioDetail } from "@/lib/studio-workspaces";
import {StudioDashboard} from "./studio-dashboard";
import {WorkspacePolicy,CorrectRecipient,OfficeCommentDialog} from "./studio-management-dialogs";
import type {StudioSigner} from "@/lib/studio-workspaces";
import { SendSigningDialog } from "./send-signing-dialog";
import { DocumentStudio } from "./document-studio";
import { StudioWorkspaceProvider } from "./studio-workspace-context";

function date(value?:string){return value?new Date(value).toLocaleString():"—";}
function statusColor(status:string){
  return ["signed","completed","sent"].includes(status)?"bg-emerald-100 text-emerald-800": ["declined","cancelled","failed","expired"].includes(status)?"bg-red-100 text-red-800":status==="waiting"?"bg-slate-100 text-slate-700":"bg-amber-100 text-amber-900";
}
function Status({value,label}:{value:string;label?:string}){return <span className={"inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize "+statusColor(value)}>{label||value}</span>;}
export function StudioWorkspaces(){
  const me=useMe(),allowed=can(me,"document_studio.manage");
  const [section,setSection]=useState<"dashboard"|"workspaces"|"automation"|"agreements">(()=>new URLSearchParams(window.location.search).has("pdf")?"workspaces":"dashboard");
  const [workspaces,setWorkspaces]=useState<Workspace[]>([]),[selected,setSelected]=useState<string|null>(null),[detail,setDetail]=useState<StudioDetail|null>(null);
  const [revision,setRevision]=useState(0),[search,setSearch]=useState(""),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [createOpen,setCreateOpen]=useState(false);
  const [name,setName]=useState("");
  const [busy,setBusy]=useState(false),[editor,setEditor]=useState<{file:File|null;key:number;design?:CanvasDraft}|null>(null);
  const upload=useRef<HTMLInputElement>(null);
  const [pendingSigningFile,setPendingSigningFile]=useState<File|null>(null);
  const [showPolicy,setShowPolicy]=useState(false),[showArchived,setShowArchived]=useState(false),[editTemplate,setEditTemplate]=useState(false),[duplicate,setDuplicate]=useState(false);
  const [correct,setCorrect]=useState<{id:string;signer:StudioSigner}|null>(null),[conversation,setConversation]=useState<{id:string;signer:StudioSigner;readOnly:boolean}|null>(null);
  const [templates,setTemplates]=useState<StudioTemplate[]>([]),[activeTemplate,setActiveTemplate]=useState<StudioTemplateDetail|null>(null);
  useEffect(()=>{
    if(!allowed)return;let active=true;
    api<{templates:StudioTemplate[]}>(studioBase+"/templates").then(r=>{if(active)setTemplates(r.templates);}).catch(e=>{if(active)setError(e.message||"Unable to load signing templates.");});
    return()=>{active=false;};
  },[allowed,revision]);
  async function useTemplate(t:StudioTemplate,edit=false){
    if((!selected&&!edit)||busy)return;setEditTemplate(edit);setDuplicate(false);setBusy(true);setError("");
    try{setActiveTemplate(await api<StudioTemplateDetail>(studioBase+"/templates/"+encodeURIComponent(t.id)));}
    catch(e){setError(e instanceof Error?e.message:"Unable to load template.");}finally{setBusy(false);}
  }
  async function duplicateRequest(eid:string){if(!selected||busy)return;setBusy(true);setError("");setDuplicate(true);setEditTemplate(false);try{setActiveTemplate(await api<StudioTemplateDetail>(studioBase+"/envelopes/"+eid+"/duplicate"));}catch(e){setError(e instanceof Error?e.message:"Could not duplicate.");}finally{setBusy(false);}}
  useEffect(()=>{if(!selected||!allowed)return;let active=true;const t=setInterval(()=>{if(document.visibilityState==="visible")void api<StudioDetail>(workspacePath(selected)).then(d=>{if(active)setDetail(d);}).catch(()=>{if(active)setDetail(null);});},10000);return()=>{active=false;clearInterval(t);};},[selected,allowed]);
  async function removeTemplate(t:StudioTemplate){
    if(busy||!window.confirm("Delete this reusable template? Existing signing requests will not change."))return;
    setBusy(true);setError("");
    try{await api(studioBase+"/templates/"+encodeURIComponent(t.id),{method:"DELETE"});setRevision(v=>v+1);setNotice("Template deleted.");}
    catch(e){setError(e instanceof Error?e.message:"Unable to delete template.");}finally{setBusy(false);}
  }
  useEffect(()=>{
    if(!allowed)return;let active=true;setLoading(true);setError("");
    const fetchData=async()=>{
      try{
        if(selected){const d=await api<StudioDetail>(workspacePath(selected));if(active)setDetail(d);}
        else{const result=await api<{workspaces:Workspace[]}>(studioBase+"/workspaces");if(active)setWorkspaces(result.workspaces);}
      }catch(e){if(active)setError(e instanceof Error?e.message:"Unable to load workspace.");}
      finally{if(active)setLoading(false);}
    };void fetchData();return()=>{active=false;};
  },[selected,revision,allowed]);
  useEffect(()=>{
    if(section==="workspaces"&&pendingSigningFile&&selected&&detail?.workspace.id===selected){
      setEditor({file:pendingSigningFile,key:Date.now()});setPendingSigningFile(null);setNotice("");
    }
  },[section,pendingSigningFile,selected,detail]);
  function openCreate(){
    setName("");setError("");setCreateOpen(true);
  }
  async function create(e:React.FormEvent){
    e.preventDefault();if(!name.trim()||busy)return;setBusy(true);setError("");
    try{const r=await api<{id:string}>(studioBase+"/workspaces",{method:"POST",body:{name:name.trim()}});setCreateOpen(false);setSelected(r.id);setDetail(null);}
    catch(e){setError(e instanceof Error?e.message:"Unable to create workspace.");}finally{setBusy(false);}
  }
  async function openFile(file:StudioFile){
    if(!selected||busy)return;setBusy(true);setError("");
    try{const f=await downloadStudioFile(selected,file);if(file.name.toLowerCase().endsWith(".relmm.json"))setEditor({file:null,design:readCanvasProject(await f.text()),key:Date.now()});else if(file.mime==="application/pdf"||file.name.toLowerCase().endsWith(".docx"))setEditor({file:f,key:Date.now()});else downloadFile(f);}
    catch(e){setError(e instanceof Error?e.message:"Unable to open file.");}finally{setBusy(false);}
  }
  async function uploadFile(file?:File){
    if(!file||!selected||busy)return;setBusy(true);setError("");
    try{await saveStudioFile(selected,file);setRevision(v=>v+1);setNotice("Document saved to workspace.");}
    catch(e){setError(e instanceof Error?e.message:"Unable to upload.");}finally{setBusy(false);}
  }
  async function envelopeAction(path:string,done:string,body?:unknown){
    if(busy)return;setBusy(true);setError("");setNotice("");
    try{const res=await api<{sent?:boolean}>(studioBase+path,{method:"POST",body});setNotice(res.sent===false?"One or more selected delivery channels failed. Check the recipient’s status and provider logs before retrying.":done);setRevision(v=>v+1);}
    catch(e){setError(e instanceof Error?e.message:"Could not update request.");}finally{setBusy(false);}
  }
  const customer=me?.role==="customer";
  if(!allowed&&!customer)return <div className="p-6">Ask the owner for Document Studio access.</div>;
  if(section==="automation")return <DocumentAutomation onBack={()=>setSection("dashboard")} onSign={customer?undefined:async(file)=>{setPendingSigningFile(file);setSelected(null);setDetail(null);setSection("workspaces");setNotice("Choose or create a workspace to customize signing fields for the generated PDF.");}}/>;
  if(section==="dashboard"||customer)return <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-semibold tracking-tight">Document Studio</h1><p className="mt-1 text-sm text-muted-foreground">Choose a workspace or automate document preparation and delivery.</p></div></header>
    {!customer&&<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{[{label:"Workspaces",value:workspaces.length,Icon:FolderOpen},{label:"Saved documents",value:workspaces.reduce((n,w)=>n+w.fileCount,0),Icon:FileText},{label:"Awaiting signatures",value:workspaces.reduce((n,w)=>n+w.pendingCount,0),Icon:Clock3}].map(({label,value,Icon})=><div key={label} className="flex items-center gap-4 rounded-xl border bg-card p-4"><span className="rounded-xl bg-primary/10 p-3 text-primary"><Icon size={22}/></span><div><p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-semibold tabular-nums">{loading?"—":value}</p></div></div>)}</div>}
    <div className="grid items-stretch gap-4 lg:grid-cols-2">
      {!customer&&<section className="flex flex-col rounded-2xl border bg-card p-6 shadow-sm"><span className="mb-5 grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary"><FolderOpen size={28}/></span><h2 className="text-xl font-semibold">Workspaces</h2><p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">Create and edit individual documents, organize files, prepare custom signing fields and manage agreements.</p><ul className="my-5 space-y-2 text-sm">{["PDF, Word, Excel and PowerPoint editors","Document storage and reusable signing templates","Individual agreements and signing history"].map(t=><li key={t} className="flex items-center gap-2"><CheckCircle2 size={16} className="shrink-0 text-primary"/>{t}</li>)}</ul><Button className="mt-auto w-full justify-between" onClick={()=>{setSection("workspaces");setSelected(null);setDetail(null);setNotice("");}}>Open workspaces <ArrowRight size={17}/></Button></section>}
      <section className="flex flex-col rounded-2xl border bg-card p-6 shadow-sm"><span className="mb-5 grid size-14 place-items-center rounded-2xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300"><Layers3 size={28}/></span><h2 className="text-xl font-semibold">Document automation</h2><p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">Generate documents from reusable templates and case data, then review, email or request signatures in bulk.</p><ul className="my-5 space-y-2 text-sm">{["Templates, placeholders and collections","Single-case or bulk PDF generation","Batch approval, email and electronic signatures"].map(t=><li key={t} className="flex items-center gap-2"><CheckCircle2 size={16} className="shrink-0 text-violet-600"/>{t}</li>)}</ul><Button className="mt-auto w-full justify-between bg-violet-700 text-white hover:bg-violet-800" onClick={()=>setSection("automation")}>Open document automation <ArrowRight size={17}/></Button></section>
    </div>
    {!customer&&<button type="button" onClick={()=>setSection("agreements")} className="flex w-full items-center gap-4 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary"><span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><BarChart3 size={22}/></span><span className="min-w-0 flex-1"><strong className="block">Agreement dashboard</strong><span className="block text-sm text-muted-foreground">Track signatures, completion rates, deadlines and export agreement reports.</span></span><ArrowRight size={18} className="shrink-0 text-muted-foreground"/></button>}
    {!customer&&error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  </main>;
  if(section==="agreements")return <main className="mx-auto max-w-7xl space-y-4 p-4 md:p-8"><Button variant="ghost" className="-ml-2" onClick={()=>{setSelected(null);setDetail(null);setPendingSigningFile(null);setNotice("");setSection("dashboard");}}><ArrowLeft size={16}/> Document Studio</Button><StudioDashboard onOpen={id=>{setDetail(null);setSelected(id);setNotice("");setSection("workspaces");}}/></main>;
  if(editor&&selected&&detail)return <StudioWorkspaceProvider id={selected}><DocumentStudio key={editor.key} initialFile={editor.file} initialDesign={editor.design} workspaceName={detail.workspace.name} onBack={()=>{setEditor(null);setRevision(v=>v+1);}}/></StudioWorkspaceProvider>;
  const filtered=workspaces.filter(w=>w.name.toLowerCase().includes(search.trim().toLowerCase()));
  const current=detail?.workspace;
  return <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <Button variant="ghost" className="-ml-2 mb-2" onClick={()=>{if(selected){setSelected(null);setDetail(null);setNotice("");}else {setPendingSigningFile(null);setSection("dashboard");}}}><ArrowLeft size={16}/> {selected?"All workspaces":"Document Studio"}</Button>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{selected?current?.name||"Workspace":"Workspaces"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{selected?"Create and manage agreements in this workspace.":"Create, organize and send documents for signature."}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={()=>{setPendingSigningFile(null);setNotice("");setSection("agreements");}}><BarChart3 size={16}/> Agreement dashboard</Button><Button variant="outline" onClick={()=>setRevision(v=>v+1)} disabled={loading}><RefreshCw size={16}/> Refresh</Button>
        {selected?<>{me?.role==="owner"&&<Button variant="outline" onClick={()=>setShowPolicy(true)}>Access & retention</Button>}<Button variant="outline" disabled={busy||!current} onClick={()=>upload.current?.click()}><Upload size={16}/> Upload</Button><Button disabled={!current} onClick={()=>setEditor({file:null,key:Date.now()})}><FilePlus2 size={16}/> New document</Button></>:<Button onClick={()=>void openCreate()}><Plus size={17}/> New workspace</Button>}
      </div>
    </header>
    {error&&<div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    {pendingSigningFile&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-primary/5 p-3 text-sm"><span>Selected PDF: <strong>{pendingSigningFile.name}</strong> · Choose a workspace to open the signing editor.</span><Button size="sm" variant="outline" onClick={()=>{setPendingSigningFile(null);setNotice("");}}>Cancel</Button></div>}
    {notice&&<div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    {!selected&&<>
      {new URLSearchParams(window.location.search).has("pdf")&&<div className="rounded-lg border bg-muted/40 p-3 text-sm">Choose or create a workspace, then select New document to open the company PDF inside it.</div>}
      <div className="grid gap-3 sm:grid-cols-3">
        {[{label:"Workspaces",value:workspaces.length,Icon:FolderOpen},{label:"Saved documents",value:workspaces.reduce((n,w)=>n+w.fileCount,0),Icon:FileText},{label:"Awaiting signatures",value:workspaces.reduce((n,w)=>n+w.pendingCount,0),Icon:Clock3}].map(({label,value,Icon})=><div key={label} className="flex items-center gap-4 rounded-xl border bg-card p-4"><div className="rounded-xl bg-primary/10 p-3 text-primary"><Icon size={22}/></div><div><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-semibold">{value}</p></div></div>)}
      </div>
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">All workspaces</h2><div className="relative max-w-sm flex-1"><Search className="absolute left-3 top-3 text-muted-foreground" size={16}/><Input className="pl-9" placeholder="Search workspaces" value={search} onChange={e=>setSearch(e.target.value)}/></div></div>
        {loading?<p className="text-sm text-muted-foreground">Loading workspaces…</p>:filtered.length?<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map(w=><button type="button" key={w.id} onClick={()=>{setDetail(null);setSelected(w.id);setNotice("");}} className="group rounded-2xl border bg-card p-5 text-left transition hover:border-primary hover:shadow-sm">
            <div className="mb-4 flex items-center justify-between"><span className="rounded-xl bg-primary/10 p-3 text-primary"><FolderOpen size={25}/></span><ArrowRight size={17} className="text-muted-foreground group-hover:text-primary"/></div>
            <h3 className="truncate text-lg font-semibold">{w.name}</h3>
            <div className="mt-4 flex gap-3 text-xs text-muted-foreground"><span><FileText size={14} className="mr-1 inline"/>{w.fileCount} documents</span><span><Clock3 size={14} className="mr-1 inline"/>{w.pendingCount} pending</span></div>
            <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">Updated {date(w.updatedAt)}</p>
          </button>)}
        </div>:<div className="rounded-2xl border border-dashed p-10 text-center"><FolderOpen className="mx-auto mb-3 text-muted-foreground" size={36}/><h3 className="font-semibold">{search?"No matching workspaces":"Create your first workspace"}</h3>{!search&&<Button className="mt-4" onClick={()=>void openCreate()}><Plus size={16}/> New workspace</Button>}</div>}
      </section>
    </>}
    <section className="rounded-xl border bg-card">
      <header className="flex items-center gap-2 border-b p-4"><Bookmark size={19}/><h2 className="font-semibold">Signing templates</h2><span className="ml-auto text-xs text-muted-foreground">{templates.length} saved</span></header>
      {!templates.length?<p className="p-4 text-sm text-muted-foreground">Place fields on a blank PDF, open Send for signatures, then save it as a reusable template.</p>:<div className="divide-y">{templates.map(t=><div key={t.id} className="flex flex-wrap items-center gap-3 p-4"><div className="min-w-0 flex-1"><p className="font-medium text-sm">{t.name}</p><p className="text-xs text-muted-foreground">{t.roles.map(r=>r.name).join(" → ")} · {t.settings.ordered?"Sequential":"Parallel"}</p></div><a className="text-sm text-primary hover:underline" href={"/api"+studioBase+"/templates/"+t.id+"/pdf"}>Preview PDF</a>{selected&&<Button size="sm" disabled={busy} onClick={()=>void useTemplate(t)}>Use template</Button>}<Button size="sm" variant="outline" disabled={busy} onClick={()=>void useTemplate(t,true)}>Edit template</Button><Button variant="ghost" size="icon" aria-label={"Delete "+t.name} disabled={busy} onClick={()=>void removeTemplate(t)}><Trash2 size={16}/></Button></div>)}</div>}
      {!selected&&templates.length>0&&<p className="p-4 border-t text-xs text-muted-foreground">Open a workspace to use a template for a new signing request.</p>}
    </section>
    {activeTemplate&&(selected||editTemplate)&&<SendSigningDialog open={true} onClose={()=>{setActiveTemplate(null);setRevision(v=>v+1);}} title={activeTemplate.title} workspaceId={selected||""} template={activeTemplate} editTemplate={editTemplate} signatureFields={activeTemplate.fields} hasSignature={activeTemplate.fields.some(f=>f.kind==="signature")} prepare={async()=>{if(!duplicate)return downloadTemplate(activeTemplate);const r=await fetch("/api"+studioBase+"/envelopes/"+activeTemplate.id+"/original",{credentials:"same-origin",cache:"no-store"});if(!r.ok)throw new Error("Could not open original PDF.");return new File([await r.blob()],activeTemplate.title+".pdf",{type:"application/pdf"});}} onSent={()=>setRevision(v=>v+1)}/>}
    {selected&&<>
      <input type="file" ref={upload} hidden accept=".pdf,.docx,.xlsx,.pptx,.relmm.json" onChange={e=>{void uploadFile(e.target.files?.[0]);e.target.value="";}}/>
      {loading&&!detail?<p>Loading workspace…</p>:detail&&<>
        <section className="rounded-xl border bg-card">
          <header className="flex items-center gap-2 border-b p-4"><FileText size={19}/><h2 className="font-semibold">Documents</h2><span className="ml-auto text-sm text-muted-foreground">{detail.files.length} saved</span></header>
          {!detail.files.length?<div className="p-6 text-sm text-muted-foreground">Create a document or upload a PDF, Word, Excel, PowerPoint or Relmm editable design. Saved versions appear here.</div>:detail.files.map(f=><div key={f.id} className="flex flex-wrap items-center gap-3 border-b px-4 py-3 last:border-0"><FileText className="text-primary" size={20}/><div className="min-w-0 flex-1"><strong className="break-all text-sm">{f.name}</strong><p className="text-xs text-muted-foreground">{Math.max(1,Math.round(f.bytes/1024))} KB · {date(f.createdAt)}</p></div><Button size="sm" variant="outline" disabled={busy} onClick={()=>void openFile(f)}>{(f.mime==="application/pdf"||/\.(docx|relmm\.json)$/i.test(f.name))?<><FilePenLine size={15}/> Open / edit</>:<><Download size={15}/> Download</>}</Button><a className="rounded-md border p-2 text-muted-foreground hover:text-primary" href={"/api"+workspacePath(selected)+"/files/"+f.id} aria-label={"Download "+f.name}><Download size={16}/></a></div>)}
        </section>
        <section className="space-y-3"><div className="flex justify-between items-center"><h2 className="flex items-center gap-2 font-semibold text-lg"><Send size={19}/> Agreements</h2><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={showArchived} onChange={e=>setShowArchived(e.target.checked)}/> Show archived</label></div>
          {!detail.envelopes.length&&<div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">No signing requests yet. Open a PDF, place signature fields, then select Send for signature.</div>}
          {detail.envelopes.filter(e=>showArchived||!e.archivedAt).map(e=><article key={e.id} className="rounded-xl border bg-card p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">{e.title}</h3><p className="mt-1 text-sm text-muted-foreground">{e.caseNumber?"Case "+e.caseNumber:e.caseLinked?"Linked case (restricted)":"No linked case"}</p><p className="mt-1 text-xs text-muted-foreground">{e.ordered?"Sequential":"Parallel"} · {e.signers.filter(s=>s.status==="signed").length}/{e.signers.length} signed · Expires {date(e.expiresAt)}{e.reminderDays? " · Remind every "+e.reminderDays+"d":""}</p></div><div className="flex items-center gap-2"><Status value={e.status}/>{e.archivedAt&&<Status value="archived"/>}<Button size="sm" variant="outline" onClick={()=>void duplicateRequest(e.id)}>Duplicate</Button>{e.status==="completed"&&<a className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground" href={"/api"+studioBase+"/envelopes/"+e.id+"/pdf"}><Download size={15}/> Signed PDF</a>}{e.status==="completed"&&<a className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm" href={"/api"+studioBase+"/envelopes/"+e.id+"/certificate"}><ShieldCheck size={15}/> Certificate</a>}{["pending","scheduled"].includes(e.status)&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>{const reason=window.prompt("Cancellation reason (sent to recipients)");if(reason?.trim())void envelopeAction("/envelopes/"+e.id+"/cancel","Request cancelled.",{reason:reason.trim()});}}>Cancel</Button>}</div></div>
            {e.scheduledAt&&<p className="text-xs text-muted-foreground">Scheduled: {date(e.scheduledAt)}</p>}{e.terminalReason&&<p className="text-sm">Reason: {e.terminalReason}</p>}<div className="grid gap-2 sm:grid-cols-2">{e.signers.map(s=><div key={s.id} className="rounded-lg border p-3"><div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-full bg-muted text-xs font-bold">{s.position}</span><div className="min-w-0 flex-1"><p className="truncate font-medium text-sm">{s.name}</p><p className="break-all text-xs text-muted-foreground">{s.email}{s.email&&s.phone&&s.deliveryMethod!=="email"?" · ":""}{s.deliveryMethod!=="email"?s.phone:""}</p></div><Status value={s.status}/></div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><div className="flex flex-wrap gap-2">{s.deliveryMethod!=="sms"&&<span>Email: <Status value={s.emailDelivery||s.delivery} label={(s.emailDelivery||s.delivery)==="sent"?"Accepted":undefined}/></span>}{s.deliveryMethod&&s.deliveryMethod!=="email"&&<span>SMS: <Status value={s.smsDelivery||s.delivery} label={(s.smsDelivery||s.delivery)==="sent"?"Accepted":undefined}/></span>}</div>{e.status==="pending"&&!["signed","declined"].includes(s.status)&&<Button size="sm" variant="ghost" disabled={busy} onClick={()=>void envelopeAction("/envelopes/"+e.id+"/signers/"+s.id+"/remind","New signing link accepted for delivery. Previous links revoked.")}>{s.delivery==="failed"?"Retry delivery":"Remind"}</Button>}</div>
              {["pending","scheduled"].includes(e.status)&&!["signed","declined"].includes(s.status)&&<Button size="sm" variant="ghost" onClick={()=>setCorrect({id:e.id,signer:s})}>Correct recipient</Button>}<Button size="sm" variant="ghost" onClick={()=>setConversation({id:e.id,signer:s,readOnly:e.status!=="pending"})}>Comments</Button>{s.viewedAt&&<p className="mt-1 text-xs text-muted-foreground">Viewed: {date(s.viewedAt)}</p>}{s.signedAt&&<p className="mt-1 text-xs text-muted-foreground">Signed: {date(s.signedAt)}</p>}
            </div>)}</div>
            {!!e.events?.length&&<details className="rounded-lg border p-3 text-sm"><summary className="cursor-pointer font-medium">Activity history ({e.events.length})</summary><ol className="mt-3 ml-2 border-l space-y-3">{e.events.map((event,i)=><li key={i} className="ml-3 relative"><span className="absolute -left-[17px] top-1.5 size-2 rounded-full bg-primary"/><p className="font-medium">{event.label}</p><p className="text-xs text-muted-foreground">{event.signer&&event.signer+" · "}{date(event.at)}</p>{event.detail&&<p className="text-xs">{event.detail}</p>}</li>)}</ol></details>}
            <details className="text-sm text-muted-foreground"><summary className="cursor-pointer">Signing audit details</summary><div className="mt-2 space-y-2 text-xs break-all"><p>Source SHA-256: {e.sourceHash}</p>{e.completedHash&&<p>Completed SHA-256: {e.completedHash}</p>}{e.signers.map(s=><div key={s.id} className="border-t pt-2"><p>{s.position}. {s.name} · Fields: {s.fields.join(", ")}</p>{s.signerName&&<p>Signed as {s.signerName} · Consent: {date(s.consentAt)}</p>}{s.initials&&<p>Initials: {s.initials}</p>}{s.authenticationMethod&&<p>Access: {s.authenticationMethod}</p>}{s.signedIp&&<p>Network IP: {s.signedIp}</p>}{s.signedAgent&&<p>Reported browser/device: {s.signedAgent}</p>}{s.signedHash&&<p>PDF hash after signing: {s.signedHash}</p>}</div>)}</div></details>
          </article>)}
        </section>
      </>}
    </>}
    {selected&&showPolicy&&<WorkspacePolicy id={selected} close={()=>setShowPolicy(false)} updated={()=>setRevision(v=>v+1)}/>}
    {correct&&<CorrectRecipient id={correct.id} signer={correct.signer} close={()=>setCorrect(null)} updated={()=>setRevision(v=>v+1)}/>}
    {conversation&&<OfficeCommentDialog {...conversation} close={()=>setConversation(null)}/>}
    <Dialog open={createOpen} onOpenChange={v=>{if(!busy)setCreateOpen(v);}}><DialogContent className="max-w-lg"><DialogHeader><DialogTitle>Create document workspace</DialogTitle></DialogHeader>
      <form onSubmit={e=>void create(e)} className="space-y-4">
        <label className="grid gap-1 text-sm font-medium">Workspace name<Input required value={name} onChange={e=>setName(e.target.value)} maxLength={150} placeholder="e.g. Client agreements"/></label>
        <p className="text-xs text-muted-foreground">This workspace can contain agreements for different cases or no case. Select the related case and signers on each agreement before sending it.</p>
        {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
        <DialogFooter><Button type="button" variant="outline" onClick={()=>setCreateOpen(false)} disabled={busy}>Cancel</Button><Button type="submit" disabled={!name.trim()||busy}>{busy?"Creating…":"Create workspace"}</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
  </main>;
}
