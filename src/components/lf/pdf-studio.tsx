import { StudioFloatingTools } from "./studio-floating-tools";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Download, FileUp, FolderDown, PenLine, Plus, Type, SquareCheck, Trash2, ChevronLeft, ChevronRight, MousePointer2 } from "lucide-react";
import { useBlocker } from "@tanstack/react-router";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type PDFPageProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { clampRect, exportEditedPdf, inspectPdf, type PdfFieldKind, type PdfRect, type PdfStudioField } from "@/lib/pdf-studio";
import { PdfSignatureDialog } from "./pdf-signature-dialog";

GlobalWorkerOptions.workerSrc = workerUrl;
type Viewport = ReturnType<PDFPageProxy["getViewport"]>;
type Tool = "select" | PdfFieldKind;
const tools = [
  { id: "select", label: "Select", icon: MousePointer2 },
  { id: "text", label: "Text field", icon: Type },
  { id: "checkbox", label: "Checkbox", icon: SquareCheck },
  { id: "signature", label: "Signature", icon: PenLine },
] as const;

function boxFor(view: Viewport) {
  const [x, y, x2, y2] = view.viewBox;
  return { x, y, width: x2 - x, height: y2 - y };
}
function fieldStyle(rect: PdfRect, view: Viewport) {
  const [x1, y1, x2, y2] = view.convertToViewportRectangle([rect.x, rect.y, rect.x + rect.width, rect.y + rect.height]);
  return {
    left: Math.min(x1, x2) / view.width * 100 + "%",
    top: Math.min(y1, y2) / view.height * 100 + "%",
    width: Math.abs(x2 - x1) / view.width * 100 + "%",
    height: Math.abs(y2 - y1) / view.height * 100 + "%",
  };
}
function pointAt(e: ReactPointerEvent, element: HTMLElement, view: Viewport) {
  const b = element.getBoundingClientRect();
  return view.convertToPdfPoint((e.clientX - b.left) / b.width * view.width, (e.clientY - b.top) / b.height * view.height);
}

export function PdfStudio({ initialFile }: { initialFile?: File | null }) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [name, setName] = useState("");
  const [fields, setFields] = useState<PdfStudioField[]>([]);
  const [names, setNames] = useState<string[]>([]);
  const [restricted, setRestricted] = useState("");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<Viewport | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [selected, setSelected] = useState<string | null>(null);
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [zoom, setZoom] = useState(100);
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; rect: PdfRect; resize: boolean } | null>(null);
  const loadId = useRef(0);
  const dirtyRef = useRef(false);
  const current = fields.find(f => f.id === selected);

  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);
  useBlocker({
    shouldBlockFn: () => dirtyRef.current && !window.confirm("Leave Document Studio and discard unsaved PDF edits?"),
    enableBeforeUnload: () => dirtyRef.current,
  });
  useEffect(() => () => { loadId.current++; }, []);
  useEffect(() => () => { if (doc) void doc.destroy(); }, [doc]);

  async function loadFile(file: File) {
    if (dirtyRef.current && !window.confirm("Discard the current PDF edits and open another file?")) return;
    if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
      setError("Choose a PDF file."); return;
    }
    if (file.size > 50 * 1024 * 1024) { setError("Choose a PDF smaller than 50 MB."); return; }
    const id = ++loadId.current;
    setBusy(true); setError(""); setMessage("");
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      const info = await inspectPdf(data);
      const loaded = await getDocument({ data: data.slice(), isEvalSupported: false }).promise;
      if (id !== loadId.current) { await loaded.destroy(); return; }
      setBytes(data); setDoc(loaded); setName(file.name.replace(/\.pdf$/i, "") + " - edited");
      setFields(info.fields); setNames(info.names); setRestricted(info.restricted || "");
      setPage(1); setView(null); setSelected(null); setTool("select"); setDirty(false); setReady(false); setZoom(100);
      dirtyRef.current = false;
      setMessage("PDF opened. The original file remains unchanged.");
    } catch {
      if (id === loadId.current) setError("Could not open this PDF. It may be damaged, encrypted or unsupported.");
    } finally { if (id === loadId.current) setBusy(false); }
  }

  useEffect(() => {
    if (initialFile) void loadFile(initialFile);
    // Each generated file is a new copy from the authoring workspace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("pdf");
    if (!id || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch("/api/company-files/" + encodeURIComponent(id) + "/content", { credentials: "same-origin", signal: controller.signal });
        if (!response.ok) throw new Error("Unable to open the company PDF.");
        const blob = await response.blob();
        const filename = response.headers.get("Content-Disposition")?.match(/filename="?([^";]+)"?/i)?.[1] || "Company document.pdf";
        if (!controller.signal.aborted) await loadFile(new File([blob], filename, { type: "application/pdf" }));
      } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Unable to open the company PDF."); }
    })();
    return () => controller.abort();
    // The initial file comes from the company library only on entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!doc || !canvas.current) return;
    let cancelled = false;
    let rendering: ReturnType<PDFPageProxy["render"]> | undefined;
    const target = canvas.current;
    setReady(false); setView(null);
    (async () => {
      const p = await doc.getPage(page);
      if (cancelled) return;
      const base = p.getViewport({ scale: 1 });
      const renderView = p.getViewport({ scale: Math.min(2, window.devicePixelRatio || 1) * 1.4 });
      target.width = Math.ceil(renderView.width); target.height = Math.ceil(renderView.height);
      rendering = p.render({ canvas: target, viewport: renderView });
      await rendering.promise;
      if (!cancelled) { setView(base); setReady(true); }
    })().catch(() => { if (!cancelled) setError("Unable to render this page."); });
    return () => { cancelled = true; rendering?.cancel(); };
  }, [doc, page]);

  function changeField(id: string, patch: Partial<PdfStudioField>) {
    setFields(old => {
      const field = old.find(f => f.id === id);
      return old.map(f => f.id === id || (field?.existing && f.existing && f.name === field.name && "value" in patch)
        ? { ...f, ...patch } : f);
    });
    setDirty(true); setMessage("");
  }
  function place(e: ReactPointerEvent<HTMLDivElement>) {
    if (!view || tool === "select" || restricted || view.rotation !== 0 || !surface.current) return;
    const [x, y] = pointAt(e, surface.current, view);
    const size = tool === "checkbox" ? { width: 22, height: 22 } : tool === "signature" ? { width: 190, height: 48 } : { width: 160, height: 28 };
    const id = crypto.randomUUID();
    let n = 1, label = "";
    const prefix = tool === "text" ? "Text" : tool === "checkbox" ? "Checkbox" : "Signature";
    do { label = prefix + "_" + n++; } while ([...names, ...fields.map(f => f.name)].includes(label));
    const field: PdfStudioField = { id, name: label, kind: tool, page: page - 1, existing: false,
      rect: clampRect({ x: x - size.width / 2, y: y - size.height / 2, ...size }, boxFor(view)),
      value: tool === "checkbox" ? false : "" };
    setFields(old => [...old, field]); setSelected(id); setTool("select"); setDirty(true); setMessage("");
  }
  function startDrag(e: ReactPointerEvent<HTMLButtonElement>, f: PdfStudioField, resize = false) {
    e.stopPropagation(); setSelected(f.id); setTool("select");
    if (!view || !surface.current || f.existing || restricted || view.rotation !== 0) return;
    const [x, y] = pointAt(e, surface.current, view);
    drag.current = { id: f.id, x, y, rect: f.rect, resize };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moveDrag(e: ReactPointerEvent<HTMLButtonElement>) {
    if (!drag.current || !view || !surface.current) return;
    const d = drag.current, [x, y] = pointAt(e, surface.current, view), box = boxFor(view);
    let rect: PdfRect;
    if (d.resize) {
      const top = d.rect.y + d.rect.height;
      const width = Math.min(box.x + box.width - d.rect.x, Math.max(12, d.rect.width + x - d.x));
      const height = Math.min(top - box.y, Math.max(12, d.rect.height - (y - d.y)));
      rect = { x: d.rect.x, y: top - height, width, height };
    } else rect = clampRect({ ...d.rect, x: d.rect.x + x - d.x, y: d.rect.y + y - d.y }, box);
    changeField(d.id, { rect });
  }
  async function output(save: boolean) {
    if (!bytes || busy || restricted || !name.trim()) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const data = await exportEditedPdf(bytes, fields, names);
      const file = new File([new Uint8Array(data)], name.trim().replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|]/g, "_") + ".pdf", { type: "application/pdf" });
      if (save) {
        const form = new FormData(); form.append("file", file);
        await api("/company-files", { method: "POST", body: form });
        setMessage("Edited copy saved to Company documents in Unfiled.");
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement("a"); a.href = url; a.download = file.name; a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage("Edited PDF downloaded.");
      }
      setDirty(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to export the PDF."); }
    finally { setBusy(false); }
  }

  return <div className="pdf-studio">
    <input ref={input} type="file" accept=".pdf,application/pdf" hidden onChange={e => {
      const f = e.target.files?.[0]; e.target.value = ""; if (f) void loadFile(f);
    }}/>
    {!doc ? <div className="pdf-dropzone" onDragOver={e => e.preventDefault()} onDrop={e => {
      e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && !busy) void loadFile(f);
    }}>
      <div className="pdf-upload-icon"><FileUp size={27}/></div>
      <h2>Open a PDF agreement</h2>
      <p>Upload a PDF or drop it here. Add fields and signatures directly on its pages.</p>
      <Button disabled={busy} onClick={() => input.current?.click()}><FileUp size={17}/> Choose PDF</Button>
      <small>PDF files up to 50 MB · Original stays unchanged</small>
    </div> : <div className="studio-workspace pdf-workspace">
      <section className="studio-editor-panel">
        <div className="studio-toolbar">
          <div className="studio-toolbar-label"><PenLine size={17}/> PDF page editor</div>
        </div>
        <div className="studio-canvas pdf-canvas-area">
          <div className="pdf-page" style={{ width: zoom + "%", maxWidth: 820 * zoom / 100 }}>
            <canvas ref={canvas} className="pdf-page-canvas" aria-label={"PDF page " + page}/>
            {view && ready && <div ref={surface} className={"pdf-overlay " + (tool !== "select" ? "is-placing" : "")}
              onPointerDown={place}>
              {fields.filter(f => f.page === page - 1).map(f => <div key={f.id}
                className={"pdf-field " + (selected === f.id ? "is-selected " : "") + (f.readOnly ? "is-readonly" : "")}
                style={fieldStyle(f.rect, view)}>
                <button type="button" className="pdf-field-face" title={f.name}
                  onPointerDown={e => startDrag(e, f)} onPointerMove={moveDrag}
                  onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
                  onClick={e => { e.stopPropagation(); setSelected(f.id); setTool("select"); }}>
                  {f.kind === "signature" && typeof f.value === "string" && f.value.startsWith("data:")
                    ? <img alt="Visible signature" src={f.value}/> : f.kind === "checkbox"
                      ? (f.value ? "✓" : "") : (typeof f.value === "string" && f.value ? f.value : f.kind === "signature" ? "Sign here" : f.name)}
                </button>
                {selected === f.id && !f.existing && !restricted && <button type="button" className="pdf-resize" aria-label="Resize field"
                  onPointerDown={e => startDrag(e, f, true)} onPointerMove={moveDrag}
                  onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}/>}
              </div>)}
            </div>}
          </div>
        </div>
        <div className="studio-statusbar">
          <div className="studio-zoom">
            <button className="studio-icon-button" aria-label="Previous page" disabled={page <= 1} onClick={() => { setPage(p => p - 1); setSelected(null); }}><ChevronLeft size={16}/></button>
            <span>Page {page} / {doc.numPages}</span>
            <button className="studio-icon-button" aria-label="Next page" disabled={page >= doc.numPages} onClick={() => { setPage(p => p + 1); setSelected(null); }}><ChevronRight size={16}/></button>
          </div>
          <div className="studio-zoom">
            <button className="studio-text-button" onClick={() => setZoom(z => Math.max(70, z - 10))}>−</button>
            <span>{zoom}%</span>
            <button className="studio-text-button" onClick={() => setZoom(z => Math.min(150, z + 10))}>+</button>
          </div>
        </div>
      </section>
      <StudioFloatingTools title="PDF tools" icon={<PenLine size={18}/>}>
        <div className="studio-tool-section">
          <Button variant="outline" onClick={() => input.current?.click()} disabled={busy}><FileUp size={16}/> Open another PDF</Button>
          <label className="studio-field">Output file name<Input value={name} maxLength={180} onChange={e => { setName(e.target.value); setDirty(true); }}/></label>
          {restricted && <p className="studio-error">{restricted}</p>}
          {view?.rotation !== 0 && view && <p className="studio-hint">Rotated pages can be viewed. Rotate the source page to 0° before editing it.</p>}
        </div>
        <div className="studio-tool-section">
          <h3><Plus size={16}/> Place fields</h3>
          <div className="pdf-tool-grid">
            {tools.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={"studio-text-button " + (tool === id ? "pdf-tool-active" : "")}
              disabled={!!restricted || !ready || (id !== "select" && view?.rotation !== 0)}
              onClick={() => { setTool(id); if (id !== "select") setSelected(null); }}>
              <Icon size={16}/>{label}
            </button>)}
          </div>
          <p className="studio-hint">Choose a field, then click the page to place it. Drag new fields to move them.</p>
          {current ? <>
            <label className="studio-field">Field name<Input value={current.name} disabled={current.existing || !!restricted}
              onChange={e => changeField(current.id, { name: e.target.value })}/></label>
            {current.kind === "text" && <label className="studio-field">Text value<Input value={String(current.value)} disabled={current.readOnly || !!restricted || view?.rotation !== 0}
              onChange={e => changeField(current.id, { value: e.target.value })}/></label>}
            {current.kind === "checkbox" && <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={current.value === true} disabled={current.readOnly || !!restricted || view?.rotation !== 0}
                onChange={e => changeField(current.id, { value: e.target.checked })}/> Checked
            </label>}
            {current.kind === "signature" && <Button variant="outline" disabled={current.readOnly || !!restricted || view?.rotation !== 0} onClick={() => setSignatureOpen(true)}><PenLine size={16}/> Type or draw signature</Button>}
            {current.kind === "signature" && current.value && !current.readOnly && !restricted && <Button variant="outline" onClick={() => changeField(current.id, { value: "" })}>Clear signature</Button>}
            {!current.existing && <Button variant="outline" onClick={() => {
              setFields(old => old.filter(f => f.id !== current.id)); setSelected(null); setDirty(true);
            }}><Trash2 size={16}/> Remove field</Button>}
          </> : <p className="studio-hint">Select a field on the page to edit its value.</p>}
        </div>
        <div className="studio-tool-section">
          <h3><FolderDown size={16}/> Export copy</h3>
          <Button disabled={busy || !!restricted || !name.trim()} onClick={() => void output(false)}><Download size={16}/> Download PDF</Button>
          <Button variant="outline" disabled={busy || !!restricted || !name.trim()} onClick={() => void output(true)}><FolderDown size={16}/> Save to company files</Button>
          <p className="studio-hint">Saves a new copy. Visible signatures are not certificate-backed digital signatures.</p>
        </div>
      </StudioFloatingTools>
    </div>}
    {(error || message || busy) && <div className="pdf-feedback" aria-live="polite">
      {busy && <p>Processing PDF…</p>}{error && <p role="alert" className="studio-error">{error}</p>}{message && <p className="studio-success">{message}</p>}
    </div>}
    <PdfSignatureDialog open={signatureOpen} onClose={() => setSignatureOpen(false)} onApply={image => {
      if (current?.kind === "signature") changeField(current.id, { value: image });
      setSignatureOpen(false);
    }}/>
  </div>;
}
