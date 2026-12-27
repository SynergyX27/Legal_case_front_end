import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type PageViewport } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { PdfSignatureDialog } from "@/components/lf/pdf-signature-dialog";
import { signingFetch, type SigningAccess, type SigningInfo } from "@/lib/signing-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
GlobalWorkerOptions.workerSrc=workerUrl;
export const Route=createFileRoute("/sign-document")({
  head:()=>({meta:[{title:"Review and sign – relmm"},{name:"robots",content:"noindex, nofollow"},{name:"referrer",content:"no-referrer"}]}),
  component:SigningPage,
});
function SigningPage() {
  const [access]=useState<SigningAccess|null>(()=>{
    const token=window.location.hash.slice(1), id=new URLSearchParams(window.location.search).get("request");
    const multi=new URLSearchParams(window.location.search).get("multi")==="1";
    return /^[a-f0-9]{64}$/.test(token)?{token,multi}:id && /^[a-f0-9-]{36}$/i.test(id)?{id,multi}:null;
  });
  const [info,setInfo]=useState<SigningInfo|null>(null), [doc,setDoc]=useState<PDFDocumentProxy|null>(null);
  const [page,setPage]=useState(1), [view,setView]=useState<PageViewport|null>(null);
  const [dialog,setDialog]=useState(false), [signature,setSignature]=useState("");
  const [name,setName]=useState(""), [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false), [error,setError]=useState(""), [done,setDone]=useState(false);
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    let cancelled=false; let loaded:PDFDocumentProxy|undefined;
    if(!access){setError("This link is incomplete. Open the link from your email.");return;}
    void (async()=>{
      try {
        const details=await (await signingFetch(access)).json() as SigningInfo;
        if(details.canView===false){if(!cancelled){setInfo(details);setDone(true);}return;}
        const bytes=new Uint8Array(await (await signingFetch(access,"/pdf")).arrayBuffer());
        const pdf=await getDocument({data:bytes,isEvalSupported:false}).promise; loaded=pdf;
        if(cancelled){await pdf.destroy();return;}
        setInfo(details);setDoc(pdf);setDone(["completed","signed","declined","cancelled","expired"].includes(details.status));if(details.name)setName(details.name.includes("@")?"":details.name);
      } catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Unable to open document.");}
    })();
    return ()=>{cancelled=true;if(loaded)void loaded.destroy();};
  },[access]);
  useEffect(()=>{
    if(!doc || !canvas.current)return;
    let cancelled=false;let task:ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]>|undefined;
    setView(null);
    void doc.getPage(page).then(p=>{
      if(cancelled || !canvas.current)return;
      const base=p.getViewport({scale:1}), v=p.getViewport({scale:Math.min(2,1000/base.width)});
      const c=canvas.current;c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);
      task=p.render({canvas:c,viewport:v});setView(v);return task.promise;
    }).catch(()=>{if(!cancelled)setError("Unable to render this page.");});
    return ()=>{cancelled=true;task?.cancel();};
  },[doc,page]);
  async function finish(){
    if(!access || !signature || !name.trim() || !consent || busy)return;
    setBusy(true);setError("");
    try {await signingFetch(access,"/complete",{name,consent:true,signature});setDone(true);window.location.reload();}
    catch(e){setError(e instanceof Error?e.message:"Signing failed.");}
    finally{setBusy(false);}
  }
  async function decline(){
    if(!access||busy||!window.confirm("Decline this document? This stops the entire signing request."))return;
    setBusy(true);setError("");try{await signingFetch(access,"/decline",{});window.location.reload();}catch(e){setError(e instanceof Error?e.message:"Could not decline.");}finally{setBusy(false);}
  }
  const canSign=info && !done && (info.canSign ?? true);
  const complete=info && (info.canDownload ?? done);
  async function download(){
    if(!access)return;
    try {
      const blob=await (await signingFetch(access,"/pdf")).blob(), url=URL.createObjectURL(blob);
      const a=document.createElement("a");a.href=url;a.download=(info?.title||"Document")+(complete?" - signed":"")+".pdf";a.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(e){setError(e instanceof Error?e.message:"Download failed.");}
  }
  return <main className="min-h-dvh bg-slate-100 text-slate-900">
    <header className="border-b bg-white px-4 py-4"><div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
      <strong className="text-xl text-teal-800">relmm</strong><span className="text-sm text-slate-600">Secure document signing</span>
    </div></header>
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
      {!info&&!error&&<p>Loading document…</p>}
      {info&&<><div className="rounded-xl border bg-white p-4">
        <h1 className="text-xl font-semibold">{info.title}</h1>
        <p className="mt-1 text-sm text-slate-600">{complete?"All signatures are complete. You can download the signed PDF.":info.status==="waiting"?"Waiting for the earlier signer(s). You can review the document now, but cannot sign until your turn.":info.canView===false?"This signing request is "+(info.requestStatus||info.status)+".":info.status==="signed"?"Your signature is recorded. Waiting for the remaining signers.": "Review every page, then select your assigned signature field to type or draw your signature."}</p>
        {info.position&&<p className="mt-1 text-sm text-slate-600">Signer {info.position} of {info.signerCount}</p>}
        {complete&&<Button className="mt-3" onClick={()=>void download()}>Download signed PDF</Button>}
        {(info.status==="waiting"||info.status==="signed"&&!complete)&&<Button className="mt-3" variant="outline" onClick={()=>window.location.reload()}>Refresh status</Button>}
      </div>
      {info.pageCount>0&&<><div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</Button>
        <span>Page {page} of {info.pageCount}</span>
        <Button variant="outline" disabled={page>=info.pageCount} onClick={()=>setPage(p=>p+1)}>Next</Button>
      </div>
      <div className="mx-auto max-w-4xl">
        <div className="relative bg-white shadow">
          <canvas ref={canvas} className="block h-auto w-full" aria-label={"Document page "+page}/>
          {canSign&&view&&info.fields.filter(f=>f.page===page-1).map((f,i)=>{
            const r=f.rect, [x1,y1,x2,y2]=view.convertToViewportRectangle([r.x,r.y,r.x+r.width,r.y+r.height]);
            return <button key={f.name+":"+i} type="button" onClick={()=>setDialog(true)}
              aria-label={"Sign field "+f.name}
              className="absolute flex items-center justify-center overflow-hidden border-2 border-teal-600 bg-teal-50/90 text-xs font-semibold text-teal-900"
              style={{left:Math.min(x1,x2)/view.width*100+"%",top:Math.min(y1,y2)/view.height*100+"%",
                width:Math.abs(x2-x1)/view.width*100+"%",height:Math.abs(y2-y1)/view.height*100+"%"}}>
              {signature?<img src={signature} alt="Signature preview" className="max-h-full max-w-full"/>:"Click to sign"}
            </button>;
          })}
        </div>
      </div>
      </>}
      {canSign&&<div className="mx-auto max-w-4xl space-y-3 rounded-xl border bg-white p-4">
        <p className="text-sm">Your signature will be applied to your {info.fields.length} assigned signature field(s).</p>
        <Button variant="outline" onClick={()=>setDialog(true)}>{signature?"Change signature":"Create signature"}</Button>
        <label className="grid gap-1 text-sm">Full name<Input value={name} maxLength={120} onChange={e=>setName(e.target.value)}/></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>
          I have reviewed this document and consent to sign it electronically.</label>
        <div className="flex flex-wrap gap-2"><Button disabled={!signature||name.trim().length<2||!consent||busy} onClick={()=>void finish()}>{busy?"Finishing…":"Finish signing"}</Button>{access?.multi&&<Button variant="outline" disabled={busy} onClick={()=>void decline()}>Decline to sign</Button>}</div>
      </div>}
      </>}
    </div>
    <PdfSignatureDialog open={dialog} onClose={()=>setDialog(false)} onApply={image=>{setSignature(image);setDialog(false);}}/>
  </main>;
}
