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
export function SigningPage() {
  const [access]=useState<SigningAccess|null>(()=>{
    const token=window.location.hash.slice(1), id=new URLSearchParams(window.location.search).get("request");
    const multi=new URLSearchParams(window.location.search).get("multi")==="1";
    return /^[a-f0-9]{64}$/.test(token)?{token,multi}:id && /^[a-f0-9-]{36}$/i.test(id)?{id,multi}:null;
  });
  const [info,setInfo]=useState<SigningInfo|null>(null), [doc,setDoc]=useState<PDFDocumentProxy|null>(null);
  const [page,setPage]=useState(1), [rendered,setRendered]=useState<{page:number;view:PageViewport}|null>(null);
  const [renderError,setRenderError]=useState(""), [renderAttempt,setRenderAttempt]=useState(0);
  const view=rendered?.page===page?rendered.view:null;
  const [dialog,setDialog]=useState(false), [signature,setSignature]=useState("");
  const [name,setName]=useState(""), [consent,setConsent]=useState(false),[initials,setInitials]=useState("");
  const nameInput=useRef<HTMLInputElement>(null),initialsInput=useRef<HTMLInputElement>(null);
  const needsInitials=!!info?.fields.some(f=>f.kind==="initials");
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
        const pdf=await getDocument({data:bytes,isEvalSupported:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false,enableHWA:false}).promise; loaded=pdf;
        if(pdf.numPages!==details.pageCount){await pdf.destroy();throw new Error("The document page count has changed. Refresh the signing link before continuing.");}
        if(cancelled){await pdf.destroy();return;}
        setInfo(details);setDoc(pdf);setDone(["completed","signed","declined","cancelled","expired"].includes(details.status));if(details.name)setName(details.name.includes("@")?"":details.name);
      } catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Unable to open document.");}
    })();
    return ()=>{cancelled=true;if(loaded)void loaded.destroy();};
  },[access]);
  useEffect(()=>{
    if(!doc || !canvas.current)return;
    let cancelled=false;let task:ReturnType<Awaited<ReturnType<PDFDocumentProxy["getPage"]>>["render"]>|undefined;
    setRendered(null);setRenderError("");
    void (async()=>{
      try {
        const p=await doc.getPage(page);
        if(cancelled||!canvas.current)return;
        const base=p.getViewport({scale:1}), v=p.getViewport({scale:Math.min(2,1200/base.width)});
        // Render into a separate canvas first. Only display a completely
        // rendered page and its signature fields after PDF.js finishes.
        const buffer=document.createElement("canvas");
        buffer.width=Math.ceil(v.width);buffer.height=Math.ceil(v.height);
        const ctx=buffer.getContext("2d",{alpha:false});
        if(!ctx)throw new Error("Canvas unavailable");
        task=p.render({canvas:buffer,canvasContext:ctx,viewport:v,background:"#ffffff"});
        await task.promise;
        if(cancelled||!canvas.current)return;
        const target=canvas.current;
        target.width=buffer.width;target.height=buffer.height;
        const display=target.getContext("2d",{alpha:false});
        if(!display)throw new Error("Canvas unavailable");
        display.drawImage(buffer,0,0);
        setRendered({page,view:v});
      } catch(e) {
        if(!cancelled){setRendered(null);setRenderError("This page could not be displayed. Retry or download the review PDF. Do not sign until you can see the document.");}
      }
    })();
    return ()=>{cancelled=true;task?.cancel();};
  },[doc,page,renderAttempt]);
  async function finish(){
    if(!access || !view || renderError || !signature || !name.trim() || (needsInitials&&!initials.trim()) || !consent || busy)return;
    setBusy(true);setError("");
    try {await signingFetch(access,"/complete",{name,consent:true,signature,...(needsInitials?{initials:initials.trim()}:{})});setDone(true);window.location.reload();}
    catch(e){setError(e instanceof Error?e.message:"Signing failed.");}
    finally{setBusy(false);}
  }
  async function decline(){
    if(!access||busy||!window.confirm("Decline this document? This stops the entire signing request."))return;
    setBusy(true);setError("");try{await signingFetch(access,"/decline",{});window.location.reload();}catch(e){setError(e instanceof Error?e.message:"Could not decline.");}finally{setBusy(false);}
  }
  const canSign=info && !done && (info.canSign ?? true);
  const complete=info && (info.canDownload ?? done);
  async function download(certificate=false){
    if(!access)return;
    try {
      const blob=await (await signingFetch(access,certificate?"/certificate":"/pdf")).blob(), url=URL.createObjectURL(blob);
      const a=document.createElement("a");a.href=url;a.download=(info?.title||"Document")+(certificate?" - certificate":complete?" - signed":"")+".pdf";a.click();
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
        {info.canView!==false&&info.pageCount>0&&<Button className="mt-3" variant={complete?"default":"outline"} onClick={()=>void download()}>{complete?"Download signed PDF":"Download review PDF"}</Button>}
        {info.canDownloadCertificate&&<Button className="mt-3 ml-2" variant="outline" onClick={()=>void download(true)}>Download certificate</Button>}
        {(info.status==="waiting"||info.status==="signed"&&!complete)&&<Button className="mt-3" variant="outline" onClick={()=>window.location.reload()}>Refresh status</Button>}
      </div>
      {info.pageCount>0&&<><div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</Button>
        <span>Page {page} of {info.pageCount}</span>
        <Button variant="outline" disabled={page>=info.pageCount} onClick={()=>setPage(p=>p+1)}>Next</Button>
      </div>
      <div className="mx-auto max-w-4xl">
        <div className="relative bg-white shadow">
          {!view&&<div className="p-8 text-center text-sm text-slate-600" role={renderError?"alert":"status"}>{renderError||"Rendering document page…"}{renderError&&<div className="mt-3"><Button variant="outline" onClick={()=>setRenderAttempt(n=>n+1)}>Retry page</Button></div>}</div>}
          <canvas ref={canvas} className={"h-auto w-full "+(view?"block":"hidden")} aria-label={"Document page "+page}/>
          {canSign&&view&&info.fields.filter(f=>f.page===page-1).map((f,i)=>{
            const r=f.rect, [x1,y1,x2,y2]=view.convertToViewportRectangle([r.x,r.y,r.x+r.width,r.y+r.height]);
            const kind=f.kind||"signature";
            return <button key={f.name+":"+i} type="button" onClick={()=>kind==="signature"?setDialog(true):kind==="name"?nameInput.current?.focus():kind==="initials"?initialsInput.current?.focus():undefined}
              disabled={kind==="date"} aria-label={kind==="signature"?"Sign field "+f.name:kind+" field "+f.name}
              className="absolute flex items-center justify-center overflow-hidden border-2 border-teal-600 bg-teal-50/90 text-xs font-semibold text-teal-900"
              style={{left:Math.min(x1,x2)/view.width*100+"%",top:Math.min(y1,y2)/view.height*100+"%",
                width:Math.abs(x2-x1)/view.width*100+"%",height:Math.abs(y2-y1)/view.height*100+"%"}}>
              {kind==="date"?"Date signed (UTC)":kind==="name"?name||"Signer name":kind==="initials"?initials||"Enter initials":signature?<img src={signature} alt="Signature preview" className="max-h-full max-w-full"/>:"Click to sign"}
            </button>;
          })}
        </div>
      </div>
      </>}
      {canSign&&<div className="mx-auto max-w-4xl space-y-3 rounded-xl border bg-white p-4">
        <p className="text-sm">Your assigned signing fields will be filled when you finish. Date signed uses the server date (UTC).</p>
        <Button variant="outline" disabled={!view || !!renderError} onClick={()=>setDialog(true)}>{signature?"Change signature":"Create signature"}</Button>
        <label className="grid gap-1 text-sm">Full name<Input ref={nameInput} value={name} maxLength={120} onChange={e=>setName(e.target.value)}/></label>
        {needsInitials&&<label className="grid gap-1 text-sm">Initials<Input ref={initialsInput} required maxLength={12} value={initials} onChange={e=>setInitials(e.target.value)} placeholder="e.g. JD"/></label>}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>
          I have reviewed this document and consent to sign it electronically.</label>
        <div className="flex flex-wrap gap-2"><Button disabled={!view||!!renderError||!signature||name.trim().length<2||(needsInitials&&!initials.trim())||!consent||busy} onClick={()=>void finish()}>{busy?"Finishing…":"Finish signing"}</Button>{access?.multi&&<Button variant="outline" disabled={busy} onClick={()=>void decline()}>Decline to sign</Button>}</div>
      </div>}
      </>}
    </div>
    <PdfSignatureDialog open={dialog} onClose={()=>setDialog(false)} onApply={image=>{setSignature(image);setDialog(false);}}/>
  </main>;
}
