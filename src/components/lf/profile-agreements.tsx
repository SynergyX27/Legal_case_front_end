import { useCallback,useEffect,useState } from "react";
import { Download,FileCheck2,RefreshCw,ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

type Agreement={id:string;title:string;completedAt:string;workspaceName:string;caseNumber?:string|null;bytes:number};
export function ProfileAgreements({member="me",title="Signed agreements"}:{member?:string;title?:string}){
 const path="/profile/agreements/"+encodeURIComponent(member);
 const [result,setResult]=useState<{path:string;items:Agreement[];error:string}|null>(null);
 const [loading,setLoading]=useState(true),[revision,setRevision]=useState(0);
 const items=result?.path===path?result.items:[];
 const error=result?.path===path?result.error:"";
 const busy=loading||result?.path!==path;
 const refresh=useCallback(()=>setRevision(x=>x+1),[]);
 useEffect(()=>{
   let active=true;
   setLoading(true);
   void api<{agreements:Agreement[]}>(path).then(result=>{if(active)setResult({path,items:result.agreements,error:""});}).catch(e=>{if(active)setResult({path,items:[],error:e instanceof Error?e.message:"Unable to load agreements."});}).finally(()=>{if(active)setLoading(false);});
   return()=>{active=false;};
 },[path,revision]);
 useEffect(()=>{
   const timer=window.setInterval(()=>{if(document.visibilityState==="visible")refresh();},30000);
   const onFocus=()=>refresh();
   window.addEventListener("focus",onFocus);
   return()=>{window.clearInterval(timer);window.removeEventListener("focus",onFocus);};
 },[refresh]);
 return <section className="space-y-3 rounded-xl border bg-card p-4" aria-label={title}>
   <header className="flex flex-wrap items-center justify-between gap-2">
     <div><h3 className="flex items-center gap-2 font-semibold"><FileCheck2 size={19} className="text-primary"/>{title}</h3><p className="mt-1 text-xs text-muted-foreground">Completed agreements are filed automatically after every signer finishes.</p></div>
     <Button type="button" size="sm" variant="outline" disabled={busy} onClick={refresh}><RefreshCw size={15}/> Refresh</Button>
   </header>
   {error?<p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>:busy&&!items.length?<p role="status" className="text-sm text-muted-foreground">Loading agreements…</p>:!items.length?<div className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">No fully signed agreements yet.</div>:<div className="divide-y">
    {items.map(item=><article key={item.id} className="flex flex-wrap items-center gap-3 py-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700"><FileCheck2 size={21}/></span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-semibold">{item.title}</p>
        <p className="mt-1 text-xs text-muted-foreground">{[item.caseNumber?"Case "+item.caseNumber:null,item.workspaceName,new Date(item.completedAt).toLocaleString()].filter(Boolean).join(" · ")}</p>
        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-700 dark:text-emerald-300"><ShieldCheck size={12}/> Completed</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" asChild><a href={"/api"+path+"/"+encodeURIComponent(item.id)+"/pdf"}><Download size={15}/> Signed PDF</a></Button>
        <Button variant="outline" size="sm" asChild><a href={"/api"+path+"/"+encodeURIComponent(item.id)+"/certificate"}><ShieldCheck size={15}/> Certificate</a></Button>
      </div>
    </article>)}
   </div>}
 </section>;
}
