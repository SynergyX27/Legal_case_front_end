import {OnboardingDocuments} from "./onboarding-documents";
import {ProfileAvatar} from "@/components/lf/profile-avatar";
import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {can} from "@/lib/access";
import type {User} from "@/lib/domain";
import {Switch} from "@/components/ui/switch";
import {Button} from "@/components/ui/button";
type Question={id:string;section:string;text:string;example?:string};
type Entry={member:string;name:string;email:string;username:string;avatar_version?:string|null;first_name?:string|null;last_name?:string|null;registration:string;status:string;questions:Question[];answers:Record<string,string>;review_note:string;initial_kpi:number;trainingRequirements:string[];training_completed:string[]};
type Template={id:string;name:string;questions:Question[];active:boolean};
export function EmployeeOnboardingPanel({me,templatesOnly=false}:{me:User|null|undefined;templatesOnly?:boolean}){
 const allowed=["employee.approve","onboarding.review","onboarding.approve"].some(k=>can(me,k));
 const [rows,setRows]=useState<Entry[]>([]),[selected,select]=useState(""),[note,setNote]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [training,setTraining]=useState<string[]>([]);
 const [templates,setTemplates]=useState<Template[]>([]),[editing,setEditing]=useState(false),[name,setName]=useState(""),[questions,setQuestions]=useState<Question[]>([]);
 async function load(){
  try{if(allowed&&!templatesOnly)setRows((await api<Entry[]>("/onboarding/office")).filter(r=>r.registration==="Pending"||r.registration==="Approved"&&r.status!=="Completed"));
   if(can(me,"onboarding.templates"))setTemplates(await api<Template[]>("/onboarding/templates"));
  }catch(e){setError((e as Error).message);}
 }
 useEffect(()=>{void load();const timer=window.setInterval(()=>void load(),15000);return()=>clearInterval(timer);},[me?.id,allowed]);
 if(templatesOnly?!can(me,"onboarding.templates"):!allowed||!rows.length)return null;
 const row=rows.find(r=>r.member===selected);
 async function action(kind:"registration"|"review",approve:boolean){
  if(!row)return;
  setBusy(true);setError("");
  try{await api("/onboarding/"+encodeURIComponent(row.member)+"/"+kind,{method:"POST",body:{approve,note,training}});
   select("");setNote("");setTraining([]);await load();
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function publish(){
  setBusy(true);setError("");
  try{await api("/onboarding/templates",{method:"POST",body:{name,questions}});setEditing(false);await load();}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <section className="grid gap-4 rounded-2xl border bg-card p-5">
  {!templatesOnly&&<div><h2 className="text-lg font-semibold">Pending employee reviews</h2><p className="text-sm text-muted-foreground">Review registrations and submitted questionnaires.</p></div>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {rows.map(r=><button key={r.member} type="button" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-left hover:bg-muted" onClick={()=>{select(selected===r.member?"":r.member);setNote("");setTraining(r.training_completed||[]);}}>
   <span className="flex min-w-0 items-center gap-3">
    <ProfileAvatar id={r.member} name={r.name} version={r.avatar_version} className="size-11"/>
    <span className="min-w-0"><strong className="block">{r.name}</strong><span className="block break-all text-xs text-muted-foreground">{r.email}</span></span>
   </span>
   <span className="rounded-full bg-muted px-3 py-1 text-xs">{r.registration} · {r.status}</span>
  </button>)}
  {!templatesOnly&&allowed&&!rows.length&&<p className="text-sm text-muted-foreground">No onboarding records yet.</p>}
  {row&&<div className="grid gap-3 rounded-xl border p-4">
   <div className="flex flex-wrap items-center gap-4">
    <ProfileAvatar id={row.member} name={row.name} version={row.avatar_version} className="size-20 text-xl"/>
    <div><h3 className="text-lg font-semibold">{row.name}</h3>
     <p className="text-sm text-muted-foreground">Employee registration · Initial KPI {row.initial_kpi}</p>
    </div>
   </div>
   <dl className="grid gap-3 rounded-xl bg-muted/40 p-4 text-sm sm:grid-cols-2">
    {[
     ["First name",row.first_name||"Not provided"],
     ["Last name",row.last_name||"Not provided"],
     ["Email",row.email],
     ["Username",row.username]
    ].map(([label,value])=><div key={label} className="min-w-0"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value||"Not provided"}</dd></div>)}
   </dl>
   {row.registration==="Pending"&&can(me,"employee.approve")&&<div className="flex gap-2">
    <Button disabled={busy} onClick={()=>void action("registration",true)}>Approve registration</Button>
    <Button variant="outline" disabled={busy} onClick={()=>void action("registration",false)}>Reject</Button>
   </div>}
   {!!row.questions.length&&<div className="grid gap-3">
    <h4 className="font-semibold">Questionnaire answers · {row.questions.filter(q=>row.answers[q.id]?.trim()).length}/{row.questions.length}</h4>
    {Array.from(new Set(row.questions.map(q=>q.section))).map((section,i)=><details key={section} open={i===0} className="rounded-xl border bg-background">
     <summary className="cursor-pointer px-4 py-3 font-semibold">{section} · {row.questions.filter(q=>q.section===section).length} questions</summary>
     <div className="grid gap-3 border-t p-4">
      {row.questions.filter(q=>q.section===section).map((q,j)=><div key={q.id} className="grid gap-2 rounded-lg bg-muted/40 p-3">
       <p className="text-xs font-semibold text-muted-foreground">Question {j+1}</p>
       <p className="font-medium">{q.text}</p><p className="whitespace-pre-wrap break-words text-sm">{row.answers[q.id]||"Not answered"}</p>
      </div>)}
     </div>
    </details>)}
   </div>}
   {row.status==="Completed"&&<OnboardingDocuments member={row.member} status={row.status} registration={row.registration}/>}
   {row.status==="Changes requested"&&!!row.review_note&&<p className="rounded-lg border border-destructive/40 p-3"><strong>Rejection reason</strong><br/>{row.review_note}</p>}
   {row.status==="Submitted"&&!can(me,"onboarding.approve")&&<p className="rounded-lg bg-muted p-3 text-sm">This questionnaire is awaiting approval. An account with the onboarding approval permission must review it.</p>}
   {row.registration==="Approved"&&["In progress","Not assigned"].includes(row.status)&&<p className="text-sm text-muted-foreground">The crew member must submit their questionnaire from the mobile app before approval is available.</p>}
   {row.status==="Submitted"&&can(me,"onboarding.approve")&&<>
    <h4 className="font-semibold">Supervisor training checklist</h4>
    <p className="text-sm text-muted-foreground">Turn on each item once the training has been reviewed.</p>
    <div className="grid gap-2 lg:grid-cols-2">
     {row.trainingRequirements.map(t=><div key={t} className="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 p-3">
      <span className="text-sm font-medium">{t}</span>
      <Switch aria-label={t} checked={training.includes(t)} onCheckedChange={checked=>setTraining(old=>checked?[...old,t]:old.filter(x=>x!==t))}/>
     </div>)}
    </div>
    <textarea className="rounded-lg border bg-background p-2" aria-label="Rejection reason" placeholder="Explain what the employee needs to correct (required to reject)" value={note} onChange={e=>setNote(e.target.value)} maxLength={3000}/>
    <div className="flex gap-2"><Button disabled={busy||!row.trainingRequirements.every(t=>training.includes(t))} onClick={()=>void action("review",true)}>Approve onboarding</Button>
     <Button variant="outline" disabled={busy||note.trim().length<3} onClick={()=>void action("review",false)}>Reject · request corrections</Button></div>
   </>}
  </div>}
  {templatesOnly&&can(me,"onboarding.templates")&&<div className="grid gap-3 border-t pt-4">
   <p className="font-medium">Questionnaire template · {templates.find(t=>t.active)?.name||"Loading"}</p>
   {!editing?<Button variant="outline" onClick={()=>{const t=templates.find(t=>t.active);if(t){setName(t.name);setQuestions(t.questions);setEditing(true);}}}>Edit template</Button>:<>
    <input className="rounded border p-2" value={name} onChange={e=>setName(e.target.value)}/>
    {questions.map((q,i)=><div key={q.id} className="grid gap-2 rounded-lg border p-2"><div className="flex gap-2"><input className="min-w-0 flex-1 rounded border p-2" value={q.text} onChange={e=>setQuestions(old=>old.map((x,j)=>j===i?{...x,text:e.target.value}:x))}/>
     <Button variant="outline" onClick={()=>setQuestions(old=>old.filter((_,j)=>j!==i))}>Remove</Button></div>
     <label className="grid gap-1 text-xs">Example answer (optional)<input className="rounded border bg-background p-2 text-sm" value={q.example||""} onChange={e=>setQuestions(old=>old.map((x,j)=>j===i?{...x,example:e.target.value}:x))}/></label></div>)}
    <Button variant="outline" onClick={()=>setQuestions(old=>[...old,{id:"q-"+Date.now(),section:"General",text:""}])}>Add question</Button>
    <div className="flex gap-2"><Button disabled={busy||!name.trim()||questions.some(q=>!q.text.trim())} onClick={()=>void publish()}>Publish new version</Button><Button variant="outline" onClick={()=>setEditing(false)}>Cancel</Button></div>
    <p className="text-xs text-muted-foreground">New approvals use the published version. Existing forms retain their questions.</p>
   </>}
  </div>}
 </section>;
}
