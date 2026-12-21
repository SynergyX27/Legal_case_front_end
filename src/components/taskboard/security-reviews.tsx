import {useEffect,useState} from "react";
import {api} from "@/lib/api";
import {useMe} from "@/lib/store";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";
type RequestRow={id:string;member_name:string;day:string;start_time:string|null;end_time:string|null;off:boolean;timezone:string;reason:string;status:string;created_at:string;decided_name?:string;decided_at?:string;decision_reason?:string};
export function AvailabilityReviews(){
 const me=useMe(),[rows,setRows]=useState<RequestRow[]>([]),[page,setPage]=useState(1),[next,setNext]=useState(false),[error,setError]=useState(""),[selected,setSelected]=useState<RequestRow|null>(null),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[rev,setRev]=useState(0);
 const [search,setSearch]=useState(""),[status,setStatus]=useState("all");
 const owner=me?.role==="owner"&&(!me.roleProfile||me.roleProfile==="super_admin");
 useEffect(()=>{let live=true;api<{rows:RequestRow[];hasNext:boolean}>("/taskboard/security/availability-requests?"+new URLSearchParams({page:String(page),search,status})).then(r=>{if(live){setRows(r.rows);setNext(r.hasNext);setError("");}}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[page,rev,search,status]);
 async function decide(approve:boolean){if(!selected||reason.trim().length<3)return;setBusy(true);try{await api("/taskboard/security/availability-requests/"+selected.id+"/decision",{method:"POST",body:{approve,reason}});setSelected(null);setReason("");setRev(x=>x+1);toast.success("Decision recorded");}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}
 return <section className="grid gap-3 rounded-2xl border bg-card p-5"><h2 className="text-xl font-semibold">Availability requests</h2><p className="text-sm text-muted-foreground">Owners review requests. Managers can view the decision history.</p>
 <div className="flex flex-wrap gap-2"><input className="rounded border bg-background p-2" placeholder="Search crew" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/><select className="rounded border bg-background p-2" value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}>{["all","Pending","Approved","Rejected"].map(s=><option key={s}>{s}</option>)}</select></div>
 {error&&<p role="alert">{error}</p>}{!rows.length&&<p>No requests on this page.</p>}
 {rows.map(r=><article key={r.id} className="grid gap-2 rounded-xl border p-4"><strong>{r.member_name} · {r.status}</strong>
 <span>{r.day} · {r.off?"Unavailable":r.start_time?.slice(0,5)+"–"+r.end_time?.slice(0,5)} · {r.timezone}</span>
 <span className="text-sm">{r.reason}</span><span className="text-xs text-muted-foreground">Requested {new Date(r.created_at).toLocaleString()}</span>
 {r.decided_at&&<span className="text-sm">{r.decided_name} · {new Date(r.decided_at).toLocaleString()} · {r.decision_reason}</span>}
 {owner&&r.status==="Pending"&&<Button onClick={()=>{setSelected(r);setReason("");}}>Review request</Button>}</article>)}
 <div className="flex justify-between"><Button variant="outline" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</Button>Page {page}<Button variant="outline" disabled={!next} onClick={()=>setPage(page+1)}>Next</Button></div>
 {selected&&<div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"><div className="grid w-full max-w-md gap-3 rounded-2xl bg-card p-6 shadow-xl"><h3 className="font-semibold">Review {selected.member_name}</h3><textarea className="rounded-lg border bg-background p-3" placeholder="Decision reason" value={reason} onChange={e=>setReason(e.target.value)}/><div className="flex flex-wrap gap-2"><Button disabled={busy||reason.trim().length<3} onClick={()=>void decide(true)}>Approve</Button><Button variant="destructive" disabled={busy||reason.trim().length<3} onClick={()=>void decide(false)}>Reject</Button><Button variant="outline" onClick={()=>setSelected(null)}>Cancel</Button></div></div></div>}
 </section>;
}
export function VisitReviews(){
 const [rows,setRows]=useState<any[]>([]),[page,setPage]=useState(1),[next,setNext]=useState(false),[error,setError]=useState("");
 const [search,setSearch]=useState("");
 useEffect(()=>{let live=true;api<{rows:any[];hasNext:boolean}>("/taskboard/security/visits?"+new URLSearchParams({page:String(page),search})).then(r=>{if(live){setRows(r.rows);setNext(r.hasNext);}}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[page,search]);
 return <section className="grid gap-3 rounded-2xl border bg-card p-5"><h2 className="text-xl font-semibold">Site visit history</h2><p className="text-sm text-muted-foreground">Visits inferred from workday GPS. Review unusual visits before taking action.</p><input className="rounded border bg-background p-2" placeholder="Search crew or service" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/>{error&&<p>{error}</p>}
 {!rows.length&&<p>No detected visits yet.</p>}{rows.map(r=><article key={r.id} className="grid gap-2 rounded-xl border p-4"><strong>{r.member_name} · {r.title}</strong>{r.unexpected&&<span className="text-amber-700">Unusual visit · Review</span>}<span>Entered {new Date(r.entered_at).toLocaleString()}</span><span>Exited {r.exited_at?new Date(r.exited_at).toLocaleString():"Not recorded"}</span><a className="text-primary underline" target="_blank" rel="noreferrer" href={"https://www.google.com/maps/search/?api=1&query="+r.lat+","+r.lng}>View recorded location</a></article>)}
 <div className="flex justify-between"><Button variant="outline" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</Button>Page {page}<Button variant="outline" disabled={!next} onClick={()=>setPage(page+1)}>Next</Button></div></section>;
}
type GapRow={id:string;member_name:string;gap_start:string;gap_end:string;reason:string|null;reported_at:string|null;completed_at:string|null;completed_name:string|null;completion_reason:string|null};
export function GapReviews(){
 const [rows,setRows]=useState<GapRow[]>([]),[page,setPage]=useState(1),[next,setNext]=useState(false),[error,setError]=useState("");
 const [status,setStatus]=useState("pending"),[search,setSearch]=useState(""),[query,setQuery]=useState(""),[counts,setCounts]=useState({total:0,pending:0,submitted:0,completed:0});
 const [selected,setSelected]=useState<GapRow|null>(null),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[rev,setRev]=useState(0),[loading,setLoading]=useState(false);
 useEffect(()=>{const t=setTimeout(()=>{setQuery(search);setPage(1);},300);return()=>clearTimeout(t);},[search]);
 useEffect(()=>{let live=true;setLoading(true);api<{rows:GapRow[];hasNext:boolean;counts:typeof counts}>("/taskboard/security/gps-gaps?"+new URLSearchParams({page:String(page),status,search:query})).then(r=>{if(live){setRows(r.rows);setNext(r.hasNext);setCounts(r.counts);setError("");}}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[page,status,query,rev]);
 async function complete(){if(!selected||reason.trim().length<10)return;setBusy(true);try{await api("/taskboard/security/gps-gaps/"+selected.id+"/complete",{method:"POST",body:{reason}});setSelected(null);setReason("");setRev(x=>x+1);toast.success("Report completed");}catch(e){toast.error((e as Error).message);}finally{setBusy(false);}}
 return <section className="grid gap-4 rounded-2xl border bg-card p-5"><div><h2 className="text-xl font-semibold">GPS gap reports</h2><p className="text-sm text-muted-foreground">Review missing location periods. GPS can be inaccurate. Complete a report with an explanation after checking the evidence.</p></div>
 <div className="flex flex-wrap gap-2">{(["pending","submitted","completed","all"] as const).map(s=><Button key={s} variant={status===s?"default":"outline"} onClick={()=>{setStatus(s);setPage(1);}}>{s} · {s==="all"?counts.total:counts[s]}</Button>)}</div>
 <input className="rounded-lg border bg-background p-3 text-sm" placeholder="Search crew name or ID" value={search} onChange={e=>setSearch(e.target.value)}/>
 {error&&<p role="alert">{error}</p>}{loading?<p>Loading reports…</p>:!rows.length?<p>No matching reports.</p>:
 <div className="overflow-x-auto rounded-xl border"><table className="w-full text-left text-sm"><thead className="bg-muted"><tr>{["Crew","GPS period","Status","Action"].map(x=><th className="p-3" key={x}>{x}</th>)}</tr></thead><tbody>
 {rows.map(r=><tr key={r.id} className="border-t"><td className="p-3 font-semibold">{r.member_name}</td><td className="p-3">{new Date(r.gap_start).toLocaleString()}<br/>{new Date(r.gap_end).toLocaleString()}</td><td className="p-3">{r.completed_at?"Completed":r.reported_at?"Submitted":"Awaiting explanation"}</td><td className="p-3"><Button variant="outline" onClick={()=>{setSelected(r);setReason("");}}>{r.completed_at?"View":"Review"}</Button></td></tr>)}</tbody></table></div>}
 <div className="flex justify-between"><Button variant="outline" disabled={page===1} onClick={()=>setPage(page-1)}>Previous</Button>Page {page}<Button variant="outline" disabled={!next} onClick={()=>setPage(page+1)}>Next</Button></div>
 {selected&&<div role="dialog" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"><div className="grid w-full max-w-md gap-3 rounded-2xl bg-card p-6 shadow-xl"><h3 className="font-semibold">GPS report · {selected.member_name}</h3>
 <p>{new Date(selected.gap_start).toLocaleString()} – {new Date(selected.gap_end).toLocaleString()}</p><p>Crew explanation · {selected.reason||"No explanation submitted"}</p>
 {selected.completed_at?<p>Completed by {selected.completed_name} · {new Date(selected.completed_at).toLocaleString()}<br/>{selected.completion_reason}</p>:<><textarea className="rounded-lg border bg-background p-3" placeholder="Explain why this report can be completed" value={reason} onChange={e=>setReason(e.target.value)}/><Button disabled={busy||reason.trim().length<10} onClick={()=>void complete()}>Complete report</Button></>}
 <Button variant="outline" onClick={()=>setSelected(null)}>Close</Button></div></div>}
 </section>;
}
