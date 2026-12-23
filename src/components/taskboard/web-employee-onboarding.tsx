import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
type Form={status:string;questions:{id:string;section:string;text:string;example?:string}[];answers:Record<string,string>;review_note:string};
export function WebEmployeeOnboarding({logout,status}:{logout:()=>void;status?:string}){
 const [form,setForm]=useState<Form|null>(null),[answers,setAnswers]=useState<Record<string,string>>({}),[error,setError]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function load(){try{const f=await api<Form>("/onboarding/mine");setForm(f);setAnswers(f.answers||{});}catch(e){setError((e as Error).message);}}
 useEffect(()=>{void load();},[status]);
 async function save(submit:boolean){
  if(!form)return;
  if(submit&&!form.questions.every(q=>answers[q.id]?.trim())){setError("Answer every question before submitting.");return;}
  setBusy(true);setError("");try{await api("/onboarding/mine",{method:"PUT",body:{answers,submit}});await load();setMessage(submit?"Submitted for office review.":"Progress saved.");}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 const editable=form&&["In progress","Changes requested"].includes(form.status);
 return <main className="min-h-screen bg-background p-4"><div className="mx-auto grid max-w-3xl gap-4">
  <header className="rounded-2xl border border-destructive/30 bg-destructive/10 p-5">
   <h1 className="text-xl font-semibold">Employee onboarding</h1>
   <p className="text-sm">{form?.status||"Loading"} · Complete onboarding before starting work.</p>
  </header>
  {error&&<p role="alert" className="text-destructive">{error}</p>}{message&&<p role="status">{message}</p>}
  {form?.review_note&&<div role="status" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4"><strong>{form.status==="Changes requested"?"Changes required · rejection reason":"Previous office feedback"}</strong><p className="whitespace-pre-wrap">{form.review_note}</p>{form.status==="Changes requested"&&<p className="text-sm">Update your answers and submit again.</p>}</div>}
  {form?.questions.map((q,i)=><label key={q.id} className="grid gap-2 rounded-xl border bg-card p-4">
   <span className="text-xs text-muted-foreground">{q.section} · {i+1}</span><strong>{q.text}</strong>
   {editable&&q.example&&<span className="text-sm text-muted-foreground">Example only: {q.example} Use your own words.</span>}
   <textarea placeholder="Enter your answer" className="rounded-lg border bg-background p-3" value={answers[q.id]||""} maxLength={3000} readOnly={!editable}
    onChange={e=>setAnswers(old=>({...old,[q.id]:e.target.value}))}/>
  </label>)}
  <div className="flex flex-wrap gap-2">
   {editable&&<><Button disabled={busy} onClick={()=>void save(false)}>Save progress</Button><Button disabled={busy} onClick={()=>void save(true)}>Submit for review</Button></>}
   <Button variant="outline" onClick={logout}>Log out</Button>
  </div>
 </div></main>;
}
