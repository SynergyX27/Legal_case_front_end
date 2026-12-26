import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";

export function SendSigningDialog({open,onClose,title,prepare}:{open:boolean;onClose:()=>void;title:string;prepare:()=>Promise<File>}) {
  const [email,setEmail]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  async function send(e:React.FormEvent) {
    e.preventDefault(); if(busy) return;
    setBusy(true);setNotice("");
    try {
      const file=await prepare();
      const form=new FormData();form.append("file",file);form.append("email",email.trim());form.append("title",title.trim());
      await api("/signing/send",{method:"POST",body:form});
      setNotice("Signing link sent to " + email.trim() + ".");setEmail("");
    } catch(e) {setNotice(e instanceof Error?e.message:"Could not send the request.");}
    finally {setBusy(false);}
  }
  return <Dialog open={open} onOpenChange={v=>{if(!v&&!busy){onClose();setNotice("");}}}>
    <DialogContent><DialogHeader><DialogTitle>Send for signature</DialogTitle></DialogHeader>
      <form onSubmit={e=>void send(e)} className="space-y-4">
        <p className="text-sm text-muted-foreground">The recipient will receive a private link to review this PDF and sign all placed signature fields. The link expires in 7 days.</p>
        <label className="grid gap-1 text-sm font-medium">Document title<Input value={title} readOnly/></label>
        <label className="grid gap-1 text-sm font-medium">Recipient email<Input type="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="client@example.com"/></label>
        {notice && <p role="status" className="text-sm">{notice}</p>}
        <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={()=>{onClose();setNotice("");}}>Close</Button>
          <Button type="submit" disabled={busy}>{busy?"Sending…":"Send email"}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
