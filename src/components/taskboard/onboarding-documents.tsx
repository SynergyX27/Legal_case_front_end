import {useEffect,useState} from "react";
import {api} from "@/lib/api";
type Document={id:string;filename:string;approved_at:string};
export function OnboardingDocuments({member}:{member:string}){
 const [docs,setDocs]=useState<Document[]>([]),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 useEffect(()=>{
  let active=true;setLoading(true);setError("");setDocs([]);
  void api<Document[]>("/onboarding/documents/"+encodeURIComponent(member)).then(r=>{if(active)setDocs(r);})
   .catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[member]);
 return <section className="grid gap-3 rounded-xl border bg-card p-4">
  <h3 className="font-semibold">Approved onboarding PDF</h3>
  {loading&&<p className="text-sm text-muted-foreground">Loading document…</p>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {!loading&&!error&&!docs.length&&<p className="text-sm text-muted-foreground">Available after questionnaire approval.</p>}
  {docs.map(d=><div key={d.id} className="flex flex-wrap items-center justify-between gap-3">
   <div><p className="font-medium">{d.filename}</p><p className="text-xs text-muted-foreground">Approved {new Date(d.approved_at).toLocaleDateString()}</p></div>
   <a className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" download={d.filename}
    href={"/api/onboarding/documents/"+encodeURIComponent(member)+"/"+encodeURIComponent(d.id)}>Download PDF</a>
  </div>)}
 </section>;
}
