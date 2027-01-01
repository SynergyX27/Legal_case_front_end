import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, useCallback } from "react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type PageViewport } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { PdfSignatureDialog } from "@/components/lf/pdf-signature-dialog";
import { signingFetch, type SigningAccess, type SigningInfo } from "@/lib/signing-client";
import { Button } from "@/components/ui/button";
import {fieldDisplayName,hasFieldValue,multiCheckbox,type StudioFieldValue} from "@/lib/studio-field-rules";
import {customField} from "@/lib/studio-workspaces";
import {StudioComments,type StudioComment} from "@/components/lf/studio-comments";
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
  const [values,setValues]=useState<Record<string,StudioFieldValue>>({});
  const [refresh,setRefresh]=useState(0),[draftNotice,setDraftNotice]=useState(""),[commentsOpen,setCommentsOpen]=useState(false);
  const restored=useRef(false), fieldRefs=useRef<Record<string,HTMLElement|null>>({});
  const [info,setInfo]=useState<SigningInfo|null>(null), [doc,setDoc]=useState<PDFDocumentProxy|null>(null);
  const [page,setPage]=useState(1), [rendered,setRendered]=useState<{page:number;view:PageViewport}|null>(null);
  const [renderError,setRenderError]=useState(""), [renderAttempt,setRenderAttempt]=useState(0);
  const view=rendered?.page===page?rendered.view:null;
  const [dialog,setDialog]=useState(false), [signature,setSignature]=useState("");
  const [typedSignature,setTypedSignature]=useState(""),[signatureStyle,setSignatureStyle]=useState<"classic"|"modern"|"bold">("classic");
  const hasMark=!!(signature||typedSignature);
  const [name,setName]=useState(""), [consent,setConsent]=useState(false),[initials,setInitials]=useState("");
  const nameInput=useRef<HTMLInputElement>(null),initialsInput=useRef<HTMLInputElement>(null);
  const needsInitials=!!info?.fields.some(f=>f.kind==="initials");
  const [busy,setBusy]=useState(false), [error,setError]=useState(""), [done,setDone]=useState(false);
  const canvas=useRef<HTMLCanvasElement>(null);
  const loadComments=useCallback(async()=>{if(!access)return [];return (await (await signingFetch(access,"/comments")).json()).comments as StudioComment[];},[access]);
  const postComment=useCallback(async(message:string)=>{if(!access)return [];return (await (await signingFetch(access,"/comments",{message})).json()).comments as StudioComment[];},[access]);
  const allCustom=Array.from(new Map((info?.fields||[]).filter(f=>customField(f.kind)).map(f=>[f.name,f])).values());
  const valueFor=(f:typeof allCustom[number])=>f.prefill??values[f.name]??(multiCheckbox(f.kind,f.rule)?[]:f.kind==="signerCheckbox"?false:"");
  const missing=allCustom.filter(f=>f.rule?.required!==false&&!hasFieldValue(f.kind,f.rule,valueFor(f)));
  const nextField=()=>{const field=(info?.fields||[]).find(f=>(f.kind??"signature")==="signature"&&!hasMark||f.kind==="name"&&!name.trim()||f.kind==="initials"&&!initials.trim()||missing.some(v=>v.name===f.name));if(!field)return;setPage(field.page+1);if((field.kind??"signature")==="signature")setDialog(true);else if(field.kind==="name")nameInput.current?.focus();else if(field.kind==="initials")initialsInput.current?.focus();else fieldRefs.current[field.name]?.focus();};
  useEffect(()=>{
    let cancelled=false; let loaded:PDFDocumentProxy|undefined;
    setRendered(null);setDoc(null);setConsent(false);
    if(!access){setError("This link is incomplete. Open the link from your email.");return;}
    void (async()=>{
      try {
        const details=await (await signingFetch(access)).json() as SigningInfo;
        if(details.canView===false){if(!cancelled){setInfo(details);setDone(true);}return;}
        const bytes=new Uint8Array(await (await signingFetch(access,"/pdf")).arrayBuffer());
        const pdf=await getDocument({data:bytes,isEvalSupported:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false,enableHWA:false}).promise; loaded=pdf;
        if(pdf.numPages!==details.pageCount){await pdf.destroy();throw new Error("The document page count has changed. Refresh the signing link before continuing.");}
        if(cancelled){await pdf.destroy();return;}
        setInfo(details);setDoc(pdf);setDone(["completed","signed","declined","cancelled","expired"].includes(details.status));if(!restored.current){restored.current=true;setName(details.draft?.name??(details.name?.includes("@")?"":details.name||""));if(details.draft){setSignature(details.draft.signature||"");setTypedSignature(details.draft.typedSignature||"");setSignatureStyle(details.draft.signatureStyle||"classic");setInitials(details.draft.initials||"");setValues(details.draft.values||{});}}
      } catch(e){if(!cancelled){setInfo(null);setError(e instanceof Error?e.message:"Unable to open document.");}}
    })();
    return ()=>{cancelled=true;if(loaded)void loaded.destroy();};
  },[access,refresh]);
  useEffect(()=>{if(!access||!info||!access.multi)return;let active=true;const timer=setInterval(()=>{if(document.visibilityState!=="visible")return;void signingFetch(access).then(r=>r.json()).then((next:SigningInfo)=>{if(active&&(next.status!==info.status||next.requestStatus!==info.requestStatus||next.pdfVersion!==info.pdfVersion))setRefresh(n=>n+1);}).catch(e=>{if(active&&[401,403,404,410].includes(e?.status)){setInfo(null);setDoc(null);setRendered(null);setConsent(false);setError(e.message);}});},8000);return()=>{active=false;clearInterval(timer);};},[access,info]);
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
    if(!access || !view || renderError || !hasMark || !name.trim() || (needsInitials&&!initials.trim()) || !consent || busy || missing.length)return;
    setBusy(true);setError("");
    try {await signingFetch(access,"/complete",{name,consent:true,...(signature?{signature}:{typedSignature,signatureStyle}),...(Object.keys(values).length?{values}:{}),...(needsInitials?{initials:initials.trim()}:{})});setDone(true);window.location.reload();}
    catch(e){setError(e instanceof Error?e.message:"Signing failed.");}
    finally{setBusy(false);}
  }
  async function decline(){
    if(!access||busy)return;const reason=window.prompt("Why are you declining? This stops the entire signing request.");if(!reason?.trim())return;
    setBusy(true);setError("");try{await signingFetch(access,"/decline",{reason:reason.trim()});window.location.reload();}catch(e){setError(e instanceof Error?e.message:"Could not decline.");}finally{setBusy(false);}
  }
  async function saveProgress(){if(!access||busy)return;setBusy(true);setError("");setDraftNotice("");try{await signingFetch(access,"/draft",{name,signature:signature||undefined,typedSignature:typedSignature||undefined,signatureStyle,initials,values});setDraftNotice("Progress saved securely. Use this link to return.");}catch(e){setError(e instanceof Error?e.message:"Could not save progress.");}finally{setBusy(false);}}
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
  return <main className="min-h-dvh bg-background text-foreground">
    <header className="border-b bg-card text-card-foreground px-4 py-4"><div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
      <strong className="text-xl text-primary">relmm</strong><span className="text-sm text-muted-foreground">Secure document signing</span>
    </div></header>
    <div className="mx-auto max-w-6xl space-y-4 p-4">
      {error&&<p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-destructive">{error}</p>}
      {!info&&!error&&<p>Loading document…</p>}
      {info&&<><div className="rounded-xl border bg-card text-card-foreground p-4">
        <h1 className="text-xl font-semibold">{info.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{complete?"All signatures are complete. You can download the signed PDF.":info.status==="waiting"?"Waiting for the earlier signer(s). You can review the document now, but cannot sign until your turn.":info.canView===false?"This signing request is "+(info.requestStatus||info.status)+".":info.status==="signed"?"Your signature is recorded. Waiting for the remaining signers.": "Review every page and complete your assigned signing fields."}</p>
        {info.terminalReason&&<p className="mt-2 text-sm">Reason: {info.terminalReason}</p>}{info.position&&<p className="mt-1 text-sm text-muted-foreground">Signer {info.position} of {info.signerCount}</p>}
        {info.canView!==false&&info.pageCount>0&&<Button className="mt-3" variant={complete?"default":"outline"} onClick={()=>void download()}>{complete?"Download signed PDF":"Download review PDF"}</Button>}
        {info.canDownloadCertificate&&<Button className="mt-3 ml-2" variant="outline" onClick={()=>void download(true)}>Download certificate</Button>}
        {(info.status==="waiting"||info.status==="signed"&&!complete)&&<Button className="mt-3" variant="outline" onClick={()=>setRefresh(n=>n+1)}>Refresh status</Button>}
      </div>
      {info.pageCount>0&&<><div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</Button>
        <span>Page {page} of {info.pageCount}</span>
        <Button variant="outline" disabled={page>=info.pageCount} onClick={()=>setPage(p=>p+1)}>Next</Button>
      </div>
      <div className="mx-auto max-w-4xl">
        <div className="relative bg-card shadow">
          {!view&&<div className="p-8 text-center text-sm text-muted-foreground" role={renderError?"alert":"status"}>{renderError||"Rendering document page…"}{renderError&&<div className="mt-3"><Button variant="outline" onClick={()=>setRenderAttempt(n=>n+1)}>Retry page</Button></div>}</div>}
          <canvas ref={canvas} className={"h-auto w-full "+(view?"block":"hidden")} aria-label={"Document page "+page}/>
          {canSign&&view&&info.fields.filter(f=>f.page===page-1).map((f,i)=>{
            const r=f.rect, [x1,y1,x2,y2]=view.convertToViewportRectangle([r.x,r.y,r.x+r.width,r.y+r.height]);
            const kind=f.kind||"signature";
            return <button key={f.name+":"+i} type="button" onClick={()=>kind==="signature"?setDialog(true):kind==="name"?nameInput.current?.focus():kind==="initials"?initialsInput.current?.focus():fieldRefs.current[f.name]?.focus()}
              disabled={kind==="date"} aria-label={kind==="signature"?"Sign field "+f.name:kind+" field "+f.name}
              className="absolute flex items-center justify-center overflow-hidden border-2 text-xs font-semibold"
              style={{backgroundColor:"#eaf2fa",color:"#173653",borderColor:"#315d89",left:Math.min(x1,x2)/view.width*100+"%",top:Math.min(y1,y2)/view.height*100+"%",
                width:Math.abs(x2-x1)/view.width*100+"%",height:Math.abs(y2-y1)/view.height*100+"%"}}>
              {kind==="date"?"Date signed (UTC)":kind==="name"?name||"Signer name":kind==="initials"?initials||"Enter initials":customField(kind)?(hasFieldValue(f.kind,f.rule,valueFor(f))?(Array.isArray(valueFor(f))?(valueFor(f) as string[]).join(", "):f.kind==="signerCheckbox"?"Yes":String(valueFor(f))):fieldDisplayName(f)):signature?<img src={signature} alt="Signature preview" className="max-h-full max-w-full"/>:typedSignature||"Click to sign"}
            </button>;
          })}
        </div>
      </div>
      </>}
      {canSign&&<div className="mx-auto max-w-4xl space-y-3 rounded-xl border bg-card text-card-foreground p-4">
        <p className="text-sm">Your assigned signing fields will be filled when you finish. Date signed uses the server date (UTC).</p>
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={nextField} disabled={!(!hasMark||!name.trim()||(needsInitials&&!initials.trim())||missing.length)}>Next required field</Button>
        <Button variant="outline" disabled={!view || !!renderError} onClick={()=>setDialog(true)}>{hasMark?"Change signature":"Create signature"}</Button></div>
        <label className="grid gap-1 text-sm">Full name<Input ref={nameInput} value={name} maxLength={120} onChange={e=>setName(e.target.value)}/></label>
        {needsInitials&&<label className="grid gap-1 text-sm">Initials<Input ref={initialsInput} required maxLength={12} value={initials} onChange={e=>setInitials(e.target.value)} placeholder="e.g. JD"/></label>}
        {allCustom.map(f=><div key={f.name} className="space-y-1 rounded-md border p-3 text-sm"><label className="font-medium">{fieldDisplayName(f)} {f.rule?.required===false?"(optional)":"*"}</label>
          {multiCheckbox(f.kind,f.rule)?<div className="space-y-2">{f.rule?.options?.map((o,i)=><label key={o} className="flex gap-2 items-center"><input ref={i===0?el=>{fieldRefs.current[f.name]=el;}:undefined} type="checkbox" checked={Array.isArray(valueFor(f))&&(valueFor(f) as string[]).includes(o)} onChange={e=>{const prior=Array.isArray(valueFor(f))?valueFor(f) as string[]:[];setValues(v=>({...v,[f.name]:e.target.checked?[...prior,o]:prior.filter(v=>v!==o)}));}}/>{o}</label>)}</div>:f.kind==="signerCheckbox"?<label className="flex gap-2 items-center"><input ref={el=>{fieldRefs.current[f.name]=el;}} type="checkbox" checked={valueFor(f)===true} onChange={e=>setValues(v=>({...v,[f.name]:e.target.checked}))}/> {f.rule?.label||"Confirm"}</label>:
          f.kind==="dropdown"?<select ref={el=>{fieldRefs.current[f.name]=el;}} aria-label={fieldDisplayName(f)} className="block w-full rounded-md border bg-background text-foreground p-2" value={String(valueFor(f))} onChange={e=>setValues(v=>({...v,[f.name]:e.target.value}))}><option value="">Choose</option>{f.rule?.options?.map(o=><option key={o}>{o}</option>)}</select>:
          f.kind==="radio"?<div>{f.rule?.options?.map((o,i)=><label key={o} className="flex gap-2 py-1"><input ref={i===0?el=>{fieldRefs.current[f.name]=el;}:undefined} name={f.name} type="radio" checked={valueFor(f)===o} onChange={()=>setValues(v=>({...v,[f.name]:o}))}/>{o}</label>)}{f.rule?.required===false&&<Button variant="ghost" size="sm" onClick={()=>setValues(v=>({...v,[f.name]:""}))}>Clear choice</Button>}</div>:
          <Input aria-label={fieldDisplayName(f)} ref={el=>{fieldRefs.current[f.name]=el;}} value={String(valueFor(f))} readOnly={f.prefill!==undefined} maxLength={300} onChange={e=>setValues(v=>({...v,[f.name]:e.target.value}))}/>}
        </div>)}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>
          I have reviewed this document and consent to sign it electronically.</label>
        <div className="flex flex-wrap gap-2"><Button disabled={!view||!!renderError||!hasMark||name.trim().length<2||(needsInitials&&!initials.trim())||!consent||busy||!!missing.length} onClick={()=>void finish()}>{busy?"Finishing…":"Finish signing"}</Button>{access?.multi&&<><Button variant="outline" disabled={busy} onClick={()=>void saveProgress()}>Save progress</Button><Button variant="outline" disabled={busy} onClick={()=>void decline()}>Decline to sign</Button></>}</div>{draftNotice&&<p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{draftNotice}</p>}
      </div>}
      {access?.multi&&info.canView!==false&&<section className="mx-auto max-w-4xl rounded-xl border bg-card text-card-foreground p-4"><Button variant="outline" onClick={()=>setCommentsOpen(v=>!v)}>{commentsOpen?"Hide questions":"Ask a question"}</Button>{commentsOpen&&<div className="mt-3"><StudioComments load={loadComments} post={postComment} readOnly={info.requestStatus!=="pending"}/></div>}</section>}
      </>}
    </div>
    <PdfSignatureDialog open={dialog} onClose={()=>setDialog(false)} onApply={image=>{setSignature(image);setTypedSignature("");setDialog(false);}}/>
  </main>;
}
