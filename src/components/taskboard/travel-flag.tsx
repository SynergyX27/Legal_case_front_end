import {useState} from "react";
import {Link} from "@tanstack/react-router";
import {Button} from "@/components/ui/button";
import {api} from "@/lib/api";
import {toast} from "sonner";
export type TravelFlag={id:string;member:string;member_name:string;title:string;service_date:string;created_at:string;reviewed_at:string|null;review_reason:string|null;deducted_points:number|null};
export function TravelFlagCard({flag,onReviewed}:{flag:TravelFlag;onReviewed:()=>void}){
 const [points,setPoints]=useState(3),[reason,setReason]=useState(""),[busy,setBusy]=useState(false);
 async function review(deduction:number){
  if(reason.trim().length<3){toast.error("Enter a review explanation.");return;}
  setBusy(true);
  try{await api("/taskboard/travel-alerts/"+flag.id+"/review",{method:"POST",body:{deduction,reason:reason.trim()}});
   window.dispatchEvent(new CustomEvent("relmm-standing-updated",{detail:flag.member}));
   toast.success(deduction?"KPI deduction saved to history":"Flag waived");onReviewed();
  }catch(e){toast.error((e as Error).message);}finally{setBusy(false);}
 }
 return <article className="grid gap-3 rounded-xl border border-red-300 bg-red-50 p-4 dark:bg-red-950/20">
  <strong className="text-red-700 dark:text-red-300">Travel flag · Missing ETA</strong>
  <p className="text-sm">{flag.member_name} recorded arrival without sending an ETA for {flag.title||"this service"}.</p>
  <p className="text-xs">Service date · {flag.service_date||"Not set"}<br/>Recorded · {new Date(flag.created_at).toLocaleString()}</p>
  <Link to="/crew-performance/$member" params={{member:flag.member}} className="text-sm text-primary underline">Open crew performance</Link>
  {flag.reviewed_at?<p className="text-sm">Reviewed · {flag.deducted_points||0} points · {flag.review_reason}</p>:<>
   <label className="grid gap-1 text-sm">KPI points to deduct<select className="rounded-md border bg-background p-2" value={points} onChange={e=>setPoints(Number(e.target.value))}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} points</option>)}</select></label>
   <textarea className="rounded-md border bg-background p-2 text-sm" placeholder="Review explanation" value={reason} onChange={e=>setReason(e.target.value)}/>
   <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>void review(points)}>Apply {points} KPI points</Button><Button variant="outline" disabled={busy} onClick={()=>void review(0)}>Waive</Button></div>
  </>}
 </article>;
}
