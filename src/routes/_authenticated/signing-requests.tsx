import {ProfileAgreements} from "@/components/lf/profile-agreements";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useMe } from "@/lib/store";
import { can } from "@/lib/access";
import { Button } from "@/components/ui/button";
type Row={id:string;title:string;status:string;recipientEmail:string;expiresAt:string;createdAt:string;completedAt?:string;requestStatus?:string;multi?:boolean};
export const Route=createFileRoute("/_authenticated/signing-requests")({component:SigningRequests});
function SigningRequests() {
  const me=useMe(), office=me?.role==="owner"&&can(me,"company.manage");
  const [inbox,setInbox]=useState<Row[]>([]),[sent,setSent]=useState<Row[]>([]),[error,setError]=useState("");
  const [revision,setRevision]=useState(0);
  useEffect(()=>{let active=true;
    void Promise.all([api<{requests:Row[]}>("/signing/inbox"),api<{requests:Row[]}>("/signing/inbox-v2"),office?api<{requests:Row[]}>("/signing/sent"):Promise.resolve({requests:[] as Row[]})])
      .then(([a,b,c])=>{if(active){setInbox([...b.requests.map(r=>({...r,multi:true})),...a.requests]);setSent(c.requests);setError("");}})
      .catch(e=>{if(active)setError(e instanceof Error?e.message:"Unable to load requests.");});
    return ()=>{active=false;};
  },[office,revision]);
  return <section className="space-y-5 p-4 md:p-8">
    <div className="flex items-center justify-between"><h1 className="text-2xl font-semibold">Signing requests</h1>
      <Button variant="outline" onClick={()=>setRevision(n=>n+1)}>Refresh</Button></div>
    {error&&<p role="alert">{error}</p>}
    <div className="space-y-2"><h2 className="text-lg font-semibold">My documents</h2>
      {!inbox.length&&<p className="text-muted-foreground">No signing requests for this account.</p>}
      {inbox.map(r=><div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3" key={r.id}>
        <span>{r.title} · {r.status}</span><a className="text-primary underline" href={"/sign-document?request="+r.id+(r.multi?"&multi=1":"")}>{r.status==="completed"||r.requestStatus==="completed"?"View signed document":r.status==="waiting"?"Review / check status":"Review document"}</a>
      </div>)}
    </div>
    <ProfileAgreements key={me?.id} title="My signed agreements"/>
    {office&&<div className="space-y-2"><h2 className="text-lg font-semibold">Previous signing requests</h2>
      <p className="text-sm text-muted-foreground">New multi-signer requests are tracked in their Document Studio workspaces.</p>
      {!sent.length&&<p className="text-muted-foreground">No requests sent yet.</p>}
      {sent.map(r=><div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3" key={r.id}>
        <span>{r.title} · {r.recipientEmail} · {r.status==="pending"&&new Date(r.expiresAt)<new Date()?"expired":r.status}</span>
        {r.status==="completed"&&<a className="text-primary underline" href={"/api/signing/sent/"+r.id+"/pdf"}>Download signed PDF</a>}
      </div>)}
    </div>}
  </section>;
}
