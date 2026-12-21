import {useState} from "react";
import {Link} from "@tanstack/react-router";
import {Button} from "@/components/ui/button";
import {api} from "@/lib/api";
import {toast} from "sonner";

export type TravelReviewRecord={id:string;member?:string;member_name?:string;result:{suggestedPoints?:number;lateSeconds?:number}|null;reviewed_at?:string|null;review_reason?:string|null};
export function TravelReview({row,member,onReviewed}:{row:TravelReviewRecord;member:string;onReviewed:(reason:string)=>void}){
 const [reason,setReason]=useState(""),[busy,setBusy]=useState(false);
 const points=row.result?.suggestedPoints||0;
 async function review(deduction:number){
  setBusy(true);
  try{
   const explanation=reason.trim()||(deduction?"Late arrival: manager applied the suggested "+deduction+" point deduction after reviewing the ETA.":"Manager waived the suggested late-arrival deduction.");
   await api("/taskboard/travel-eta/"+row.id+"/review",{method:"POST",body:{reason:explanation,deduction}});
   window.dispatchEvent(new CustomEvent("relmm-standing-updated",{detail:member}));
   toast.success(deduction?"KPI deduction applied and recorded in history":"Deduction waived");onReviewed(explanation);
  }catch(e){toast.error((e as Error).message);}finally{setBusy(false);}
 }
 return <div className={"grid gap-2 rounded-xl border p-3 "+(points&&!row.reviewed_at?"border-red-300 bg-red-50 dark:bg-red-950/20":"bg-muted/30")}>
  {!!points&&!row.reviewed_at&&<><strong className="text-sm text-red-700 dark:text-red-300">Suggested KPI deduction · {points} points</strong>
   <p className="text-xs">Arrival was {Math.ceil((row.result?.lateSeconds||0)/60)} minutes after the expected time. Review GPS and incident reports before deciding.</p>
   <textarea className="rounded-md border bg-background p-2 text-sm" placeholder="Review explanation (optional)" value={reason} onChange={e=>setReason(e.target.value)}/>
   <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={()=>void review(points)}>Apply {points} KPI points</Button><Button variant="outline" disabled={busy} onClick={()=>void review(0)}>Waive</Button></div></>}
  {row.reviewed_at&&<p className="text-sm">Reviewed · {new Date(row.reviewed_at).toLocaleString()} {row.review_reason&&" · "+row.review_reason}</p>}
  {!points&&!row.reviewed_at&&<p className="text-sm">No suggested deduction.</p>}
  <Link to="/crew-performance/$member" params={{member}} className="text-sm font-medium text-primary hover:underline">Open full performance page ↗</Link>
 </div>;
}
