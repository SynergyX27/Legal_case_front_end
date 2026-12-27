import { StudioDialogContent } from "./studio-dialog-content";
import { useEffect,useState } from "react";
import { Dialog,DialogHeader,DialogTitle,DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowDown,ArrowUp,Plus,Send,Trash2,Users } from "lucide-react";
import { api } from "@/lib/api";
import { studioBase,type StudioOptions } from "@/lib/studio-workspaces";
type Recipient={key:string;type:"account"|"email";userId:string;email:string;name:string};
type Field={name:string;page:number};
const newRecipient=():Recipient=>({key:crypto.randomUUID(),type:"account",userId:"",email:"",name:""});
const roleName=(r:string)=>({owner:"Owner",manager:"Manager",staff:"Staff",crew:"Crew"}[r]||r);
type Props={open:boolean;onClose:()=>void;title:string;prepare:()=>Promise<File>;hasSignature:boolean;workspaceId:string;signatureFields:Field[];onSent?:()=>void};
export function SendSigningDialog({open,onClose,title,prepare,hasSignature,workspaceId,signatureFields,onSent}:Props){
  const [recipients,setRecipients]=useState<Recipient[]>(()=>[newRecipient()]);
  const [assignment,setAssignment]=useState<Record<string,string>>({});
  const [ordered,setOrdered]=useState(true),[users,setUsers]=useState<StudioOptions["users"]>([]);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[notice,setNotice]=useState(""),[sent,setSent]=useState(false);
  const fields=Array.from(new Map(signatureFields.map(f=>[f.name,f])).values());
  useEffect(()=>{
    if(!open)return;let current=true;
    setRecipients([newRecipient()]);setAssignment({});setOrdered(true);setSent(false);setNotice("");setLoading(true);
    api<StudioOptions>(studioBase+"/options").then(r=>{if(current)setUsers(r.users);}).catch(e=>{if(current)setNotice(e.message);}).finally(()=>{if(current)setLoading(false);});
    return ()=>{current=false;};
  },[open]);
  const assigned=(f:Field)=>assignment[f.name]||(recipients.length===1?recipients[0].key:"");
  function update(k:string,v:Partial<Recipient>){setRecipients(prev=>prev.map(r=>r.key===k?{...r,...v}:r));}
  function move(i:number,offset:number){setRecipients(old=>{const next=[...old];[next[i],next[i+offset]]=[next[i+offset],next[i]];return next;});}
  const valid=hasSignature&&fields.length>0&&fields.every(f=>recipients.some(r=>r.key===assigned(f)))&&recipients.every(r=>
    (r.type==="account"?!!r.userId:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email.trim()))&&fields.some(f=>assigned(f)===r.key));
  async function send(e:React.FormEvent){
    e.preventDefault();if(!valid||busy||sent)return;
    setBusy(true);setNotice("");
    try{
      const file=await prepare();const form=new FormData();form.append("file",file);
      form.append("request",JSON.stringify({workspaceId,title:title.trim(),ordered,signers:recipients.map(r=>({
        ...(r.type==="account"?{userId:r.userId}:{email:r.email.trim(),...(r.name.trim()?{name:r.name.trim()}:{})}),fields:fields.filter(f=>assigned(f)===r.key).map(f=>f.name)
      }))}));
      const result=await api<{id:string;sent:number;failed:number}>(studioBase+"/send",{method:"POST",body:form});
      setSent(true);onSent?.();
      setNotice(`Request saved. ${result.sent} link(s) sent.${result.failed?` ${result.failed} email(s) failed; open the workspace to retry them.`:" All recipients have been invited."}`);
    }catch(e){setNotice(e instanceof Error?e.message:"Could not send request. Check the workspace before retrying.");}
    finally{setBusy(false);}
  }
  return <Dialog open={open} onOpenChange={v=>{if(!v&&!busy)onClose();}}>
    <StudioDialogContent className="studio-send-multi">
      <DialogHeader><DialogTitle>Send for signatures</DialogTitle></DialogHeader>
      <form onSubmit={e=>void send(e)} className="space-y-5">
        <div className="rounded-xl bg-muted/40 p-3"><div className="text-xs text-muted-foreground">Document</div><div className="font-medium">{title}</div></div>
        <fieldset disabled={busy||sent} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-semibold"><Users size={18}/> Signers</h3><Button type="button" variant="outline" size="sm" disabled={recipients.length>=10} onClick={()=>setRecipients(old=>[...old,newRecipient()])}><Plus size={16}/> Add signer</Button>
          </div>
          <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
            <input type="checkbox" className="mt-1 accent-primary" checked={ordered} onChange={e=>setOrdered(e.target.checked)}/>
            <span><strong>Sign in order</strong><span className="block text-muted-foreground">All links are emailed now. Each signer must wait for the previous signer to finish. Uncheck for simultaneous signing.</span></span>
          </label>
          {recipients.map((r,i)=><div key={r.key} className="rounded-xl border p-3 space-y-3">
            <div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-full bg-primary/10 font-semibold text-primary">{i+1}</span><strong className="text-sm">Signer {i+1}</strong><div className="ml-auto flex gap-1">
              {ordered&&<><Button type="button" size="icon" variant="ghost" aria-label="Move signer up" disabled={!i} onClick={()=>move(i,-1)}><ArrowUp size={16}/></Button><Button type="button" size="icon" variant="ghost" aria-label="Move signer down" disabled={i===recipients.length-1} onClick={()=>move(i,1)}><ArrowDown size={16}/></Button></>}
              <Button type="button" size="icon" variant="ghost" aria-label="Remove signer" disabled={recipients.length===1} onClick={()=>{setRecipients(old=>old.filter(v=>v.key!==r.key));setAssignment(old=>Object.fromEntries(Object.entries(old).filter(([,k])=>k!==r.key)));}}><Trash2 size={16}/></Button>
            </div></div>
            <div className="grid gap-3 sm:grid-cols-[150px_1fr]">
              <label className="grid gap-1 text-xs font-medium">Recipient type<select className="h-10 rounded-md border bg-background px-3" value={r.type} onChange={e=>update(r.key,{type:e.target.value as Recipient["type"]})}><option value="account">Company user</option><option value="email">External email</option></select></label>
              {r.type==="account"?<label className="grid gap-1 text-xs font-medium">Select account<select required className="h-10 w-full rounded-md border bg-background px-3" value={r.userId} onChange={e=>update(r.key,{userId:e.target.value})}><option value="">{loading?"Loading accounts…":"Choose a company user"}</option>{users.filter(u=>!recipients.some(other=>other.key!==r.key&&other.type==="account"&&other.userId===u.id)).map(u=><option value={u.id} key={u.id}>{roleName(u.role)} · {u.name} · {u.email}</option>)}</select></label>:
                <div className="grid gap-2 sm:grid-cols-2"><label className="grid gap-1 text-xs font-medium">Name (optional)<Input value={r.name} onChange={e=>update(r.key,{name:e.target.value})} maxLength={120}/></label><label className="grid gap-1 text-xs font-medium">Email address<Input type="email" required value={r.email} onChange={e=>update(r.key,{email:e.target.value})} placeholder="client@example.com" maxLength={254}/></label></div>}
            </div>
          </div>)}
        </fieldset>
        <fieldset disabled={busy||sent} className="space-y-2">
          <h3 className="font-semibold">Assign signature fields</h3>
          <p className="text-xs text-muted-foreground">Assign each unsigned field to one signer. Multiple fields can belong to the same person.</p>
          {!fields.length&&<p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Place signature fields on the PDF before sending.</p>}
          {fields.map(f=><label key={f.name} className="grid items-center gap-2 rounded-lg border p-3 sm:grid-cols-2"><span className="text-sm"><strong>{f.name}</strong><span className="block text-xs text-muted-foreground">Page {f.page}</span></span><select className="h-10 rounded-md border bg-background px-3 text-sm" value={assigned(f)} onChange={e=>setAssignment(old=>({...old,[f.name]:e.target.value}))}><option value="">Choose signer</option>{recipients.map((r,i)=><option key={r.key} value={r.key}>{i+1}. {r.type==="account"?users.find(u=>u.id===r.userId)?.name||"Company user":r.name||r.email||"External signer"}</option>)}</select></label>)}
        </fieldset>
        <p className="text-xs text-muted-foreground">Each link is private, expires after 7 days, and authorizes only the assigned fields. Electronic signatures are visible marks with consent and an audit record, not certificate-backed digital signatures.</p>
        {notice&&<p role="status" className={"rounded-lg p-3 text-sm "+(sent?"bg-emerald-50 text-emerald-800":"bg-amber-50 text-amber-900")}>{notice}</p>}
        <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>{sent?"Done":"Close"}</Button>{!sent&&<Button type="submit" disabled={!valid||busy}><Send size={16}/>{busy?"Sending…":`Send to ${recipients.length} signer(s)`}</Button>}</DialogFooter>
      </form>
    </StudioDialogContent>
  </Dialog>;
}
