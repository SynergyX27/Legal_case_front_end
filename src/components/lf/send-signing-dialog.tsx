import { StudioDialogContent } from "./studio-dialog-content";
import { useEffect,useState } from "react";
import { Dialog,DialogHeader,DialogTitle,DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowDown,ArrowUp,Plus,Trash2,Users,Save,Mail,FileSignature,BriefcaseBusiness } from "lucide-react";
import { api } from "@/lib/api";
import { studioBase,defaultStudioSettings,customField,type StudioFieldRules,type StudioFieldRule,type StudioOptions,type StudioField,type StudioSettings,type StudioTemplateDetail } from "@/lib/studio-workspaces";
import { fieldKindLabel } from "@/lib/pdf-studio";
type Recipient={key:string;type:"account"|"email";userId:string;email:string;name:string;role:string};
const newRecipient=(role=""):Recipient=>({key:crypto.randomUUID(),type:"account",userId:"",email:"",name:"",role});
const roleName=(r:string)=>({owner:"Owner",manager:"Manager",staff:"Staff",crew:"Crew"}[r]||r);
type Props={open:boolean;onClose:()=>void;title:string;prepare:()=>Promise<File>;hasSignature:boolean;workspaceId:string;signatureFields:StudioField[];onSent?:()=>void;template?:StudioTemplateDetail;editTemplate?:boolean};
export function SendSigningDialog({open,onClose,title,prepare,hasSignature,workspaceId,signatureFields,onSent,template,editTemplate=false}:Props){
  const [recipients,setRecipients]=useState<Recipient[]>(()=>[newRecipient("Signer 1")]);
  const [rules,setRules]=useState<StudioFieldRules>({});
  const [templateTitle,setTemplateTitle]=useState(title);
  const [replacementPdf,setReplacementPdf]=useState<File|null>(null);
  const [scheduledAt,setScheduledAt]=useState("");
  const [assignment,setAssignment]=useState<Record<string,string>>({});
  const [settings,setSettings]=useState<StudioSettings>(defaultStudioSettings),[users,setUsers]=useState<StudioOptions["users"]>([]);
  const [cases,setCases]=useState<(StudioOptions["cases"][number]&{clientName?:string})[]>([]);
  const [caseId,setCaseId]=useState(""),[caseSearch,setCaseSearch]=useState("");
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[notice,setNotice]=useState(""),[sent,setSent]=useState(false);
  const [templateName,setTemplateName]=useState(""),[savingTemplate,setSavingTemplate]=useState(false),[templateSaved,setTemplateSaved]=useState(false),[error,setError]=useState(false);
  const fields=Array.from(new Map(signatureFields.map(f=>[f.name,f])).values());
  useEffect(()=>{
    if(!open)return;let current=true;
    const roles=template?.roles||[{name:"Signer 1",fields:[]}];
    const people=roles.map(r=>newRecipient(r.name));
    setRecipients(people);setAssignment(Object.fromEntries(roles.flatMap((r,i)=>r.fields.map(f=>[f,people[i].key]))));
    setSettings({...defaultStudioSettings,...template?.settings});setSent(false);setNotice("");setError(false);setLoading(true);
    setTemplateTitle(title);setReplacementPdf(null);setTemplateName(editTemplate?template?.name||"":"");setSavingTemplate(editTemplate);setRules(template?.fieldRules||template?.settings.fieldRules||{});setScheduledAt("");setTemplateSaved(false);
    setCaseId("");setCaseSearch("");setCases([]);setUsers([]);
    api<StudioOptions>(studioBase+"/options").then(r=>{if(current){
      setUsers(r.users);
      const clients=new Map(r.clients.map(c=>[c.id,c.name]));
      setCases(r.cases.map(c=>({...c,clientName:clients.get(c.clientId)})));
    }}).catch(e=>{if(current){setNotice(e.message);setError(true);}}).finally(()=>{if(current)setLoading(false);});
    return ()=>{current=false;};
  },[open,template,editTemplate]);
  const selectedCase=cases.find(c=>c.id===caseId);
  const caseMatches=cases.filter(c=>c.id!==caseId&&[c.number,c.clientName].some(v=>v?.toLowerCase().includes(caseSearch.trim().toLowerCase())));
  const visibleCases=[...(selectedCase?[selectedCase]:[]),...caseMatches].slice(0,200);
  const assigned=(f:StudioField)=>assignment[f.name]||(recipients.length===1?recipients[0].key:"");
  const patch=(v:Partial<StudioSettings>)=>{setSettings(s=>({...s,...v}));setTemplateSaved(false);};
  function update(k:string,v:Partial<Recipient>){setRecipients(prev=>prev.map(r=>r.key===k?{...r,...v}:r));if(v.role!==undefined)setTemplateSaved(false);}
  function move(i:number,offset:number){setRecipients(old=>{const next=[...old];[next[i],next[i+offset]]=[next[i+offset],next[i]];return next;});setTemplateSaved(false);}
  const fieldsValid=hasSignature&&fields.length>0&&fields.every(f=>recipients.some(r=>r.key===assigned(f)))&&recipients.every(r=>fields.some(f=>assigned(f)===r.key&&(f.kind??"signature")==="signature"));
  const ruleFor=(f:StudioField):StudioFieldRule=>rules[f.name]||{required:true};
  const updateRule=(f:StudioField,v:Partial<StudioFieldRule>)=>{setRules(old=>({...old,[f.name]:{...ruleFor(f),...v}}));setTemplateSaved(false);};
  const choiceFields=fields.filter(f=>f.kind==="dropdown"||f.kind==="radio");
  const rulesValid=choiceFields.every(f=>{const opts=ruleFor(f).options?.map(v=>v.trim()).filter(Boolean)||[];return opts.length>=2&&new Set(opts).size===opts.length;});
  const fieldRules=Object.fromEntries(fields.filter(f=>customField(f.kind)).map(f=>[f.name,{...ruleFor(f),...(ruleFor(f).options?{options:ruleFor(f).options!.map(v=>v.trim()).filter(Boolean)}:{})}]));
  const settingsValid=rulesValid&&(!settings.expirationWarningDays||settings.expirationWarningDays<settings.expirationDays)&&Number.isInteger(settings.expirationDays)&&settings.expirationDays>=1&&settings.expirationDays<=90&&Number.isInteger(settings.reminderDays)&&settings.reminderDays>=0&&settings.reminderDays<=30;
  const valid=!editTemplate&&!loading&&(!scheduledAt||new Date(scheduledAt).getTime()>Date.now())&&(!caseId||!!selectedCase)&&fieldsValid&&settingsValid&&recipients.every(r=>r.type==="account"?!!r.userId:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email.trim()));
  const rolesValid=recipients.every(r=>r.role.trim())&&new Set(recipients.map(r=>r.role.trim().toLowerCase())).size===recipients.length;
  async function send(e:React.FormEvent){
    e.preventDefault();if(!valid||busy||sent)return;
    setBusy(true);setNotice("");setError(false);
    try{
      const file=await prepare();const form=new FormData();form.append("file",file);
      form.append("request",JSON.stringify({workspaceId,title:title.trim(),caseId:caseId||null,...settings,fieldRules,...(scheduledAt?{scheduledAt:new Date(scheduledAt).toISOString()}:{}),signers:recipients.map(r=>({
        ...(r.type==="account"?{userId:r.userId}:{email:r.email.trim(),...(r.name.trim()?{name:r.name.trim()}:{})}),fields:fields.filter(f=>assigned(f)===r.key).map(f=>f.name)
      }))}));
      const result=await api<{id:string;sent:number;failed:number;scheduled?:boolean}>(studioBase+"/send",{method:"POST",body:form});
      setSent(true);onSent?.();
      if(result.scheduled){setNotice("Agreement scheduled for sending.");return;}
      setNotice(`Request saved. ${result.sent} link(s) sent.${result.failed?` ${result.failed} email(s) failed; open the workspace to retry them.`:" All recipients have been invited."}`);
    }catch(e){setNotice(e instanceof Error?e.message:"Could not send request. Check the workspace before retrying.");setError(true);}
    finally{setBusy(false);}
  }
  async function saveTemplate(){
    if(!fieldsValid||!rolesValid||!settingsValid||!templateName.trim()||!templateTitle.trim()||busy||templateSaved)return;
    setBusy(true);setError(false);setNotice("");
    try{
      const form=new FormData();form.append("file",replacementPdf||await prepare());
      form.append("request",JSON.stringify({name:templateName.trim(),title:templateTitle.trim(),...settings,fieldRules,roles:recipients.map(r=>({name:r.role.trim(),fields:fields.filter(f=>assigned(f)===r.key).map(f=>f.name)}))}));
      await api(studioBase+"/templates"+(editTemplate?"/"+template!.id:""),{method:editTemplate?"PUT":"POST",body:form});
      setTemplateSaved(true);setNotice("Template saved to the company library. No invitations were sent.");onSent?.();
    }catch(e){setNotice(e instanceof Error?e.message:"Could not save template.");setError(true);}
    finally{setBusy(false);}
  }
  return <Dialog open={open} onOpenChange={v=>{if(!v&&!busy)onClose();}}>
    <StudioDialogContent className="studio-send-multi">
      <DialogHeader><DialogTitle>{editTemplate?"Edit signing template":template?"Send from template":"Send for signatures"}</DialogTitle></DialogHeader>
      <form onSubmit={e=>void send(e)} className="space-y-5">
        <div className="rounded-xl bg-muted/40 p-3"><div className="text-xs text-muted-foreground">Document</div><div className="font-medium">{title}</div>{template&&<p className="text-xs text-muted-foreground mt-1">Template: {template.name}</p>}</div>{editTemplate&&<fieldset className="space-y-2"><label className="grid gap-1 text-sm">Agreement title<Input value={templateTitle} maxLength={150} onChange={e=>{setTemplateTitle(e.target.value);setTemplateSaved(false);}}/></label><label className="grid gap-1 text-sm">Replace template PDF (optional)<Input type="file" accept="application/pdf" onChange={e=>{setReplacementPdf(e.target.files?.[0]||null);setTemplateSaved(false);}}/></label><p className="text-xs text-muted-foreground">Replacement PDF must preserve the same assigned signing field names and types.</p></fieldset>}
        {!editTemplate&&<fieldset disabled={busy||sent||loading} className="space-y-3 rounded-xl border p-4">
          <h3 className="flex items-center gap-2 font-semibold"><BriefcaseBusiness size={17}/> Agreement details</h3>
          <label className="grid gap-1 text-sm font-medium">Find case<Input placeholder="Search case number or client" value={caseSearch} onChange={e=>setCaseSearch(e.target.value)}/></label>
          <label className="grid gap-1 text-sm font-medium">Related case (optional)<select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={caseId} onChange={e=>setCaseId(e.target.value)}><option value="">{loading?"Loading cases…":"No case (standalone agreement)"}</option>{visibleCases.map(c=><option key={c.id} value={c.id}>{c.number}{c.clientName?" · "+c.clientName:""}</option>)}</select></label>
          {caseSearch.trim()&&!caseMatches.length&&!selectedCase&&<p className="text-xs text-muted-foreground">No matching accessible cases.</p>}
          <p className="text-xs text-muted-foreground">{caseId?"The completed agreement will be filed in this case’s Agreements folder.":"Standalone agreements will not be linked to a case."} Assigned users can access the final agreement from their profiles.</p>
        </fieldset>}
        <fieldset disabled={busy||sent} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-semibold"><Users size={18}/> Signers</h3><Button type="button" variant="outline" size="sm" disabled={recipients.length>=10} onClick={()=>{setRecipients(old=>[...old,newRecipient("Signer "+(old.length+1))]);setTemplateSaved(false);}}><Plus size={16}/> Add signer</Button>
          </div>
          <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
            <input type="checkbox" className="mt-1 accent-primary" checked={settings.ordered} onChange={e=>patch({ordered:e.target.checked})}/>
            <span><strong>Sign in order</strong><span className="block text-muted-foreground">All links are emailed now. Each signer must wait for the previous signer to finish. Uncheck for simultaneous signing.</span></span>
          </label>
          {recipients.map((r,i)=><div key={r.key} className="rounded-xl border p-3 space-y-3">
            <div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-full bg-primary/10 font-semibold text-primary">{i+1}</span><strong className="text-sm">{r.role||"Signer "+(i+1)}</strong><div className="ml-auto flex gap-1">
              {settings.ordered&&<><Button type="button" size="icon" variant="ghost" aria-label="Move signer up" disabled={!i} onClick={()=>move(i,-1)}><ArrowUp size={16}/></Button><Button type="button" size="icon" variant="ghost" aria-label="Move signer down" disabled={i===recipients.length-1} onClick={()=>move(i,1)}><ArrowDown size={16}/></Button></>}
              <Button type="button" size="icon" variant="ghost" aria-label="Remove signer" disabled={recipients.length===1} onClick={()=>{setRecipients(old=>old.filter(v=>v.key!==r.key));setAssignment(old=>Object.fromEntries(Object.entries(old).filter(([,k])=>k!==r.key)));setTemplateSaved(false);}}><Trash2 size={16}/></Button>
            </div></div>
            <label className="grid gap-1 text-xs font-medium">Role label (for templates)<Input value={r.role} maxLength={150} onChange={e=>update(r.key,{role:e.target.value})} placeholder="e.g. Company owner"/></label>
            {!editTemplate&&<div className="grid gap-3 sm:grid-cols-[150px_1fr]">
              <label className="grid gap-1 text-xs font-medium">Recipient type<select className="h-10 rounded-md border bg-background px-3" value={r.type} onChange={e=>update(r.key,{type:e.target.value as Recipient["type"]})}><option value="account">Company user</option><option value="email">External email</option></select></label>
              {r.type==="account"?<label className="grid gap-1 text-xs font-medium">Select account<select className="h-10 w-full rounded-md border bg-background px-3" value={r.userId} onChange={e=>update(r.key,{userId:e.target.value})}><option value="">{loading?"Loading accounts…":"Choose a company user"}</option>{users.filter(u=>!recipients.some(other=>other.key!==r.key&&other.type==="account"&&other.userId===u.id)).map(u=><option value={u.id} key={u.id}>{roleName(u.role)} · {u.name} · {u.email}</option>)}</select></label>:
                <div className="grid gap-2 sm:grid-cols-2"><label className="grid gap-1 text-xs font-medium">Name (optional)<Input value={r.name} onChange={e=>update(r.key,{name:e.target.value})} maxLength={120}/></label><label className="grid gap-1 text-xs font-medium">Email address<Input type="email" value={r.email} onChange={e=>update(r.key,{email:e.target.value})} maxLength={254}/></label></div>}
            </div>}
          </div>)}
        </fieldset>
        <fieldset disabled={busy||sent} className="space-y-2">
          <h3 className="flex items-center gap-2 font-semibold"><FileSignature size={17}/> Assign signing fields</h3>
          <p className="text-xs text-muted-foreground">Each signer needs a signature. Configure other signer fields and automatic data population below.</p>
          {!fields.length&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Place signature fields on the PDF before sending.</p>}
          {fields.map(f=><div key={f.name} className="rounded-lg border p-2"><label className="grid items-center gap-2 rounded-lg border p-3 sm:grid-cols-2"><span className="text-sm"><strong>{f.name}</strong><span className="block text-xs text-muted-foreground">{fieldKindLabel(f.kind||"signature")} · Page {f.page}</span></span><select aria-label={"Assign "+f.name} className="h-10 rounded-md border bg-background px-3 text-sm" value={assigned(f)} onChange={e=>{setAssignment(old=>({...old,[f.name]:e.target.value}));setTemplateSaved(false);}}><option value="">Choose signer</option>{recipients.map((r,i)=><option key={r.key} value={r.key}>{i+1}. {r.role||"Signer"}{r.type==="account"&&r.userId?" · "+(users.find(u=>u.id===r.userId)?.name||"") : r.email?" · "+r.email:""}</option>)}</select></label>{customField(f.kind)&&<div className="grid gap-2 p-2 text-xs">
          <label className="flex gap-2"><input type="checkbox" checked={ruleFor(f).required} onChange={e=>updateRule(f,{required:e.target.checked})}/> Required field</label>
          {["dropdown","radio"].includes(f.kind||"")?<label>Choices (one per line)<textarea className="block w-full rounded-md border p-2 bg-background" rows={3} value={(ruleFor(f).options||[]).join("\n")} onChange={e=>updateRule(f,{options:e.target.value.split("\n")})}/></label>:f.kind!=="signerCheckbox"&&<label>Automatically populate from<select className="block w-full rounded-md border p-2 bg-background" value={ruleFor(f).source||""} onChange={e=>updateRule(f,{source:e.target.value||undefined})}><option value="">Signer enters value</option>{[["client.name","Client name"],["client.email","Client email"],["client.phone","Client phone"],["client.address","Client address"],["client.company","Client company"],["case.number","Case number"],["signer.name","Signer name"],["signer.email","Signer email"],["signer.role","Signer role"],["signer.phone","Signer phone"],["signer.title","Signer job title"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>}
        </div>}</div>)}
        </fieldset>
        <fieldset disabled={busy||sent} className="rounded-xl border p-4 space-y-3">
          <h3 className="flex items-center gap-2 font-semibold"><Mail size={17}/> Email and signing settings</h3>
          <label className="grid gap-1 text-sm">Email subject<Input value={settings.emailSubject} placeholder={"Signature requested: "+title} maxLength={150} onChange={e=>patch({emailSubject:e.target.value})}/></label>
          <label className="grid gap-1 text-sm">Personal message<textarea className="min-h-24 rounded-md border bg-background p-2 text-sm" maxLength={2000} value={settings.emailMessage} placeholder="Please review and sign this agreement." onChange={e=>patch({emailMessage:e.target.value})}/></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Expires after (days)<Input type="number" min={1} max={90} value={settings.expirationDays} onChange={e=>patch({expirationDays:Number(e.target.value)})}/></label>
            <label className="grid gap-1 text-sm">Automatic reminders<select className="h-10 rounded-md border bg-background px-3" value={settings.reminderDays} onChange={e=>patch({reminderDays:Number(e.target.value)})}>{[0,1,2,3,5,7,14,30].map(n=><option key={n} value={n}>{n===0?"Off":n===1?"Daily":"Every "+n+" days"}</option>)}</select></label>
          </div>
          {!editTemplate&&<label className="grid gap-1 text-sm">Schedule sending (optional, your local time)<Input type="datetime-local" value={scheduledAt} onChange={e=>setScheduledAt(e.target.value)}/></label>}
          <label className="grid gap-1 text-sm">Expiration warning (days before)<Input type="number" min={0} max={30} value={settings.expirationWarningDays||0} onChange={e=>patch({expirationWarningDays:Number(e.target.value)})}/></label>
          <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={!!settings.attachCompletedPdf} onChange={e=>patch({attachCompletedPdf:e.target.checked})}/> Attach completed PDF to email (up to 12 MB)</label>
          <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={settings.notifyNext} onChange={e=>patch({notifyNext:e.target.checked})} disabled={!settings.ordered}/> Notify next signer when their turn begins</label>
          <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={settings.notifyComplete} onChange={e=>patch({notifyComplete:e.target.checked})}/> Email all signers when completed</label>
          <p className="text-xs text-muted-foreground">Completion certificate is generated for every completed request. Public download links remain available for 30 days after completion.</p>
        </fieldset>
        {!sent&&<fieldset disabled={busy} className="space-y-2 rounded-xl border p-3">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={savingTemplate} disabled={editTemplate} onChange={e=>setSavingTemplate(e.target.checked)}/> Save as reusable signing template</label>
          {savingTemplate&&<><p className="text-xs text-muted-foreground">Stores the PDF, role labels, field assignments and settings for all authorized Studio users. The related case, recipient accounts and email addresses are not stored in the template. Use a blank document with no private client information.</p><div className="flex gap-2"><Input value={templateName} placeholder="Template name" maxLength={150} onChange={e=>{setTemplateName(e.target.value);setTemplateSaved(false);}}/><Button type="button" variant="outline" disabled={!fieldsValid||!rolesValid||!settingsValid||!templateName.trim()||templateSaved} onClick={()=>void saveTemplate()}><Save size={16}/> {templateSaved?"Saved":"Save"}</Button></div></>}
        </fieldset>}
        <p className="text-xs text-muted-foreground">Private links authorize assigned fields only. These are electronic signature marks with consent and an audit record, not certificate-backed digital signatures.</p>
        {notice&&<p role={error?"alert":"status"} className={"rounded-lg p-3 text-sm "+(error?"bg-amber-50 text-amber-800":"bg-emerald-50 text-emerald-800")}>{notice}</p>}
        <DialogFooter className="sticky bottom-0 z-10 border-t bg-card py-3"><Button type="button" variant="outline" onClick={onClose} disabled={busy}>{sent?"Done":"Close"}</Button>{!sent&&!editTemplate&&<Button type="submit" disabled={!valid||busy}>{busy?"Working…":scheduledAt?"Schedule agreement":`Send to ${recipients.length} signer(s)`}</Button>}</DialogFooter>
      </form>
    </StudioDialogContent>
  </Dialog>;
}
