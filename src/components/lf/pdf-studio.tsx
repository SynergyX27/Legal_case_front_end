import { useSaveStudioDocument, useStudioWorkspace } from "./studio-workspace-context";
import { SendSigningDialog } from "./send-signing-dialog";
import "./pdf-workspace.css";
import { exportWorkspacePdf, safeLink, type PdfMark, type MarkKind } from "@/lib/pdf-workspace-marks";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Download, FileUp, FolderDown, PenLine, Type, SquareCheck, Trash2, ChevronLeft, ChevronRight, MousePointer2,
  X, PanelRight, Pencil, Minus, Highlighter, Image as ImageIcon, Stamp, Link as LinkIcon, StickyNote,
  Undo2, Redo2, Send, ZoomIn, ZoomOut, Printer, ArrowUp, ArrowDown, FileText, CalendarDays, UserRound, LetterText } from "lucide-react";
import { useStudioDraft } from "./studio-draft-guard";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type PDFPageProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { clampRect, inspectPdf, signingKind, fieldKindLabel, type PdfFieldKind, type PdfRect, type PdfStudioField } from "@/lib/pdf-studio";
import {StudioFieldProperties} from "./studio-field-properties";
import {customField,defaultFieldRule,choiceField,type StudioFieldRules} from "@/lib/studio-field-rules";
import { PdfSignatureDialog } from "./pdf-signature-dialog";

GlobalWorkerOptions.workerSrc = workerUrl;
type Viewport = ReturnType<PDFPageProxy["getViewport"]>;
type Tool = "select" | PdfFieldKind | MarkKind;
const tools = [
  { id: "select", label: "Select", icon: MousePointer2 },
  { id: "text", label: "Text field", icon: Type },
  { id: "checkbox", label: "Checkbox", icon: SquareCheck },
  { id: "signature", label: "Signature field", icon: PenLine },
  { id: "date", label: "Date signed", icon: CalendarDays },
  { id: "name", label: "Signer name", icon: UserRound },
  { id: "initials", label: "Initials", icon: LetterText },
  { id: "signerText", label: "Signer text", icon: Type },
  { id: "signerCheckbox", label: "Signer checkbox", icon: SquareCheck },
  { id: "dropdown", label: "Dropdown", icon: ChevronRight },
  { id: "radio", label: "Radio choice", icon: MousePointer2 },
  { id: "company", label: "Company name", icon: UserRound },
  { id: "jobTitle", label: "Job title", icon: UserRound },
  { id: "label", label: "Add text", icon: Type },
  { id: "draw", label: "Draw", icon: Pencil },
  { id: "line", label: "Line", icon: Minus },
  { id: "highlight", label: "Highlight", icon: Highlighter },
  { id: "image", label: "Image", icon: ImageIcon },
  { id: "stamp", label: "Stamp", icon: Stamp },
  { id: "link", label: "Link", icon: LinkIcon },
  { id: "note", label: "Note", icon: StickyNote },
] as const;

// Enable when the online signing feature is ready to be shown.
const SIGNING_SEND_ENABLED = true;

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

function Thumbnail({ doc, page }: { doc: PDFDocumentProxy; page: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    let task: ReturnType<PDFPageProxy["render"]> | undefined;
    const target = ref.current;
    if (!target) return;
    void doc.getPage(page).then(p => {
      if (cancelled) return;
      const base = p.getViewport({ scale: 1 });
      const view = p.getViewport({ scale: 130 / base.width });
      target.width = Math.ceil(view.width); target.height = Math.ceil(view.height);
      task = p.render({ canvas: target, viewport: view });
      return task.promise;
    }).catch(() => {});
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, page]);
  return <canvas ref={ref} aria-hidden="true"/>;
}
function isMark(tool: Tool): tool is MarkKind {
  return ["label","draw","line","highlight","image","stamp","link","note"].includes(tool);
}
export function PdfStudio({ initialFile, startWithSignature, onExit }: { initialFile?: File | null; startWithSignature?: boolean; onExit?: () => void }) {
  const saveStudioDocument = useSaveStudioDocument();
  const workspaceId = useStudioWorkspace();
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
  const [sendOpen, setSendOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [zoom, setZoom] = useState(100);
  const [marks, setMarks] = useState<PdfMark[]>([]);
  type Snapshot={fields:PdfStudioField[];marks:PdfMark[];order:number[]};
  const [history,setHistory]=useState<Snapshot[]>([]),[redo,setRedo]=useState<Snapshot[]>([]);
  const [selectedMark, setSelectedMark] = useState<string | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const [inspector, setInspector] = useState(true);
  const [color, setColor] = useState("#243b4c");
  const [fontSize, setFontSize] = useState(16);
  const [value, setValue] = useState("");
  const [imageData, setImageData] = useState("");
  const [manage, setManage] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const stroke = useRef<{ kind: MarkKind; points: {x:number;y:number}[]; rect: PdfRect } | null>(null);
  const [preview, setPreview] = useState<PdfMark | null>(null);
  const markDrag = useRef<{ mark: PdfMark; x: number; y: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const activeMark = marks.find(m => m.id === selectedMark);
  const canvas = useRef<HTMLCanvasElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; rect: PdfRect; resize: boolean } | null>(null);
  const loadId = useRef(0);
  const dirtyRef = useRef(false);
  const current = fields.find(f => f.id === selected);

  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);
  useStudioDraft(dirty);
  useEffect(() => () => { loadId.current++; }, []);
  useEffect(() => () => { if (doc) void doc.destroy(); }, [doc]);

  async function loadFile(file: File, signatureMode = false) {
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
      setMarks([]); setHistory([]); setRedo([]); setSelectedMark(null); setOrder(Array.from({ length: loaded.numPages }, (_, i) => i));
      setPage(1); setView(null); setSelected(null); setTool(signatureMode ? "signature" : "select"); setDirty(false); setReady(false); setZoom(100);
      dirtyRef.current = false;
      setMessage(signatureMode ? "Click the page to place a signature field." : "PDF opened. The original file remains unchanged.");
    } catch {
      if (id === loadId.current) setError("Could not open this PDF. It may be damaged, encrypted or unsupported.");
    } finally { if (id === loadId.current) setBusy(false); }
  }

  useEffect(() => {
    if (initialFile) void loadFile(initialFile, !!startWithSignature);
    // Each generated file is a new copy from the authoring workspace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile, startWithSignature]);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("pdf");
    if (initialFile || !id || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return;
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

  function checkpoint(){setHistory(h=>[...h.slice(-99),{fields,marks,order}]);setRedo([]);}
  function restoreSnapshot(snapshot:Snapshot){setFields(snapshot.fields);setMarks(snapshot.marks);setOrder(snapshot.order);setSelected(null);setSelectedMark(null);setDirty(true);setMessage("");}
  function undoEdit(){const snapshot=history.at(-1);if(!snapshot)return;setRedo(h=>[...h,{fields,marks,order}]);setHistory(h=>h.slice(0,-1));restoreSnapshot(snapshot);}
  function redoEdit(){const snapshot=redo.at(-1);if(!snapshot)return;setHistory(h=>[...h,{fields,marks,order}]);setRedo(h=>h.slice(0,-1));restoreSnapshot(snapshot);}
  function changeField(id: string, patch: Partial<PdfStudioField>,record=true) {
    if(record)checkpoint();
    setFields(old => {
      const field = old.find(f => f.id === id);
      return old.map(f => f.id === id || (field?.existing && f.existing && f.name === field.name && ("value" in patch||"rule" in patch))
        ? { ...f, ...patch } : f);
    });
    setDirty(true); setMessage("");
  }
  function place(e: ReactPointerEvent<HTMLDivElement>) {
    if (!view || (tool === "select" || isMark(tool)) || restricted || view.rotation !== 0 || !surface.current) return;
    const [x, y] = pointAt(e, surface.current, view);
    const size = tool === "checkbox" ? { width: 22, height: 22 } : tool === "signature" ? { width: 190, height: 48 } : tool === "initials" ? {width:70,height:30}: tool==="radio"||tool==="signerCheckbox"?{width:160,height:44}:{ width: 160, height: 28 };
    const id = crypto.randomUUID();
    let n = 1, label = "";
    const prefix = ({text:"Text",checkbox:"Checkbox",signature:"Signature",date:"DateSigned",name:"SignerName",initials:"Initials",signerText:"SignerText",signerCheckbox:"SignerCheckbox",dropdown:"Dropdown",radio:"Radio",company:"Company",jobTitle:"JobTitle"}[tool]);
    do { label = prefix + "_" + n++; } while ([...names, ...fields.map(f => f.name)].includes(label));
    const field: PdfStudioField = { id, name: label, kind: tool, page: page - 1, existing: false,
      rect: clampRect({ x: x - size.width / 2, y: y - size.height / 2, ...size }, boxFor(view)),
      value: tool === "checkbox" ? false : "",...(customField(tool)?{rule:defaultFieldRule(tool)}:{}) };
    checkpoint();
    setFields(old => [...old, field]); setInspector(true); setSelected(id); setTool("select"); setDirty(true); setMessage("");
  }
  function startDrag(e: ReactPointerEvent<HTMLButtonElement>, f: PdfStudioField, resize = false) {
    e.stopPropagation(); setSelected(f.id); setTool("select");
    if (!view || !surface.current || f.existing || restricted || view.rotation !== 0) return;
    const [x, y] = pointAt(e, surface.current, view);
    checkpoint(); drag.current = { id: f.id, x, y, rect: f.rect, resize };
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
    changeField(d.id, { rect },false);
  }
  async function output(save: boolean) {
    if (!bytes || busy || restricted || !name.trim()) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const data = await exportWorkspacePdf(bytes, fields, names, marks, order);
      const file = new File([new Uint8Array(data)], name.trim().replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|]/g, "_") + ".pdf", { type: "application/pdf" });
      if (save) {
        setMessage(await saveStudioDocument(file));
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

  async function prepareSigning(rules?:StudioFieldRules): Promise<File> {
    if (!bytes || restricted || !name.trim()) throw new Error("Open an editable PDF first.");
    if (!fields.some(f => f.kind === "signature" && !f.value)) throw new Error("Place at least one signature field first.");
    const configured=fields.map(f=>customField(f.kind)&&rules&&Object.hasOwn(rules,f.name.trim())?{...f,rule:rules[f.name.trim()]}:f);
    const data = await exportWorkspacePdf(bytes, configured, names, marks, order);
    return new File([new Uint8Array(data)], name.trim().replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|]/g, "_") + ".pdf", {type:"application/pdf"});
  }

  function addMark(mark: PdfMark) {
    checkpoint();setMarks(old => [...old, mark]); setSelectedMark(mark.id);setSelected(null);setInspector(true);
    setDirty(true); setMessage(""); setTool("select");
  }
  function updateMark(patch: Partial<PdfMark>) {
    checkpoint();setMarks(old => old.map(m => m.id === selectedMark ? { ...m, ...patch } : m));
    setDirty(true); setMessage("");
  }
  function chooseTool(next: Tool) {
    setTool(next); setSelected(null); setSelectedMark(null); setError(""); setManage(false);
    if (next !== "select") setInspector(true);
    if (next === "image"){setImageData("");imageInput.current?.click();}
    if (next === "highlight") setColor("#ffdf42");
    if (next === "stamp") setValue("APPROVED");
    else if (next === "link") setValue("https://");
    else setValue("");
  }
  function markPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (!view || !surface.current || restricted || view.rotation !== 0) return;
    if (!isMark(tool)) { place(e); return; }
    const [x,y] = pointAt(e, surface.current, view);
    const box = boxFor(view);
    const pt = { x, y };
    if (tool === "draw" || tool === "line" || tool === "highlight") {
      stroke.current = { kind: tool, points: [pt], rect: { x, y, width: 0, height: 0 } };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (tool === "image" && !imageData) { imageInput.current?.click(); return; }
    if (tool === "link" && !safeLink(value)) { setError("Enter a valid link in the properties panel first."); setInspector(true); return; }
    if (tool !== "image" && tool !== "link" && !value.trim()) {
      setError("Enter the text in the properties panel first."); setInspector(true); return;
    }
    const width = tool === "image" ? 150 : 190;
    const height = tool === "image" ? 110 : Math.max(30, fontSize * 2.5);
    addMark({ id: crypto.randomUUID(), kind: tool, page: page - 1,
      rect: clampRect({ x: x-width/2, y: y-height/2, width, height }, box),
      color, size: fontSize, value: tool === "image" ? imageData : value });
  }
  function markPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!stroke.current || !view || !surface.current) return;
    const [x,y] = pointAt(e, surface.current, view);
    const d = stroke.current;
    const pts = d.kind === "draw" ? [...d.points, {x,y}] : [d.points[0], {x,y}];
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const rect = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(1, Math.max(...xs)-Math.min(...xs)), height: Math.max(1, Math.max(...ys)-Math.min(...ys)) };
    stroke.current = { ...d, points: pts, rect };
    setPreview({ id: "preview", page: page-1, kind: d.kind, rect, points: pts, color, size: fontSize, value: "" });
  }
  function finishStroke() {
    const d = stroke.current;
    if (d && d.points.length > 1) {
      addMark({ id: crypto.randomUUID(), page: page-1, kind: d.kind, rect: d.rect,
        points: d.points, color, size: fontSize, value: "" });
    }
    stroke.current = null; setPreview(null);
  }
  async function printCopy() {
    if (!bytes || busy || restricted) return;
    const win = window.open("", "_blank");
    if (!win) { setError("Allow pop-ups to open the printable PDF."); return; }
    win.opener = null;
    setBusy(true); setError("");
    try {
      const data = await exportWorkspacePdf(bytes, fields, names, marks, order);
      const url = URL.createObjectURL(new Blob([new Uint8Array(data)], {type:"application/pdf"}));
      win.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 300000);
    } catch (e) { win.close(); setError(e instanceof Error ? e.message : "Unable to prepare the PDF."); }
    finally { setBusy(false); }
  }
  function movePage(index: number, direction: number) {
    const dest = index + direction;
    if (dest < 0 || dest >= order.length) return;
    const next = [...order]; [next[index], next[dest]] = [next[dest], next[index]];
    checkpoint();setOrder(next); setDirty(true);
  }
  function renderMark(m: PdfMark, isPreview = false) {
    if (!view) return null;
    const selected = selectedMark === m.id;
    const coords = m.points?.map(p => view.convertToViewportPoint(p.x,p.y));
    return <div key={m.id} className={"pdf-mark " + (selected ? "is-selected" : "")}
      style={{ ...fieldStyle(m.rect, view), pointerEvents: isPreview || tool !== "select" ? "none" : "auto",
        color: m.color, fontSize: (m.size / view.width * 100) + "cqw" }}
      onPointerDown={e => {
        e.stopPropagation();
        if (isPreview || tool !== "select" || restricted || !surface.current || view.rotation !== 0) return;
        const [x,y] = pointAt(e, surface.current, view);
        checkpoint();markDrag.current = { mark: m, x, y };
        e.currentTarget.setPointerCapture(e.pointerId);
        setSelectedMark(m.id); setSelected(null); setInspector(true); setColor(m.color); setFontSize(m.size);
      }}
      onPointerMove={e => {
        const d = markDrag.current;
        if (!d || !surface.current) return;
        const [x,y] = pointAt(e, surface.current, view);
        const r = d.mark.rect, box = boxFor(view);
        const dx = Math.max(box.x-r.x, Math.min(box.x+box.width-r.x-r.width, x-d.x));
        const dy = Math.max(box.y-r.y, Math.min(box.y+box.height-r.y-r.height, y-d.y));
        setMarks(old => old.map(item => item.id === d.mark.id ? { ...item,
          rect: { ...r, x:r.x+dx, y:r.y+dy }, points: d.mark.points?.map(p => ({x:p.x+dx,y:p.y+dy})) } : item));
        setDirty(true);
      }}
      onPointerUp={() => { markDrag.current = null; }}
      onPointerCancel={() => { markDrag.current = null; }}>
      {m.kind === "draw" || m.kind === "line" ? <svg className="pdf-mark-lines" overflow="visible"
        viewBox={`${Math.min(...(coords || [[0,0]]).map(p=>p[0]))} ${Math.min(...(coords || [[0,0]]).map(p=>p[1]))} ${Math.max(1, Math.abs(m.rect.width))} ${Math.max(1, Math.abs(m.rect.height))}`}
        preserveAspectRatio="none"><polyline points={(coords || []).map(p => p.join(",")).join(" ")} fill="none" stroke={m.color} strokeWidth={Math.max(1,m.size/4)} strokeLinecap="round"/></svg>
        : m.kind === "highlight" ? <span className="pdf-mark-highlight" style={{ background: m.color }}/>
        : m.kind === "image" ? <img src={m.value} alt="Placed image"/>
        : m.kind === "link" ? <span className="pdf-mark-link">{m.value}</span>
        : <span>{m.kind === "note" ? "Note: " : ""}{m.value}</span>}
    </div>;
  }
  const pageIndex = order.indexOf(page - 1);
  return <div className="pdf-studio pdf-studio-modern">
    <input ref={input} type="file" accept=".pdf,application/pdf" hidden onChange={e => {
      const f = e.target.files?.[0]; e.target.value = ""; if (f) void loadFile(f);
    }}/>
    <input ref={imageInput} type="file" accept="image/png,image/jpeg" hidden onChange={e => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (!f) return;
      if (!["image/png","image/jpeg"].includes(f.type) || f.size > 5*1024*1024) { setError("Choose a PNG or JPEG under 5 MB."); setTool("select"); return; }
      const reader = new FileReader();
      reader.onload = () => { setImageData(String(reader.result)); setTool("image"); setMessage("Click the page to place the image."); };
      reader.onerror = () => setError("Unable to read the image.");
      reader.readAsDataURL(f);
    }}/>
    <header className="pdf-work-header">
      <div className="pdf-work-title"><FileText size={21}/><div><strong>PDF editor</strong><small>{doc ? name : "Open an agreement"}</small></div></div>
      <div className="pdf-work-actions">
        {doc && <>
          {SIGNING_SEND_ENABLED && workspaceId && <Button disabled={busy || !!restricted} onClick={() => setSendOpen(true)}><Send size={16}/> Send for signature</Button>}<Button variant="outline" disabled={busy} onClick={() => input.current?.click()}><FileUp size={16}/> Open PDF</Button>
          <Button variant="outline" disabled={busy || !!restricted || !name.trim()} onClick={() => void output(true)}><FolderDown size={16}/> Save to workspace</Button>
          <button type="button" className="studio-save-pdf" disabled={busy || !!restricted || !name.trim()} onClick={() => void output(false)}><Download size={16}/> Save as PDF</button>
          <button className="pdf-close" title="Open printable PDF" disabled={busy || !!restricted} onClick={() => void printCopy()}><Printer size={18}/></button></>}
        <button className="pdf-close" title="Exit PDF editor" onClick={() => {
          if (!dirtyRef.current || window.confirm("Leave the PDF editor with unsaved changes?")) onExit?.();
        }}><X size={20}/></button>
      </div>
    </header>
    {!doc ? <div className="pdf-dropzone" onDragOver={e => e.preventDefault()} onDrop={e => {
      e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && !busy) void loadFile(f);
    }}>
      <div className="pdf-upload-icon"><FileUp size={27}/></div><h2>Open a PDF agreement</h2>
      <p>Upload a PDF or drop it here to add text, annotations and signing fields.</p>
      <Button disabled={busy} onClick={() => input.current?.click()}><FileUp size={17}/> Choose PDF</Button>
      <small>PDF files up to 50 MB · Original stays unchanged</small>
    </div> : <>
      <div className="pdf-ribbon" role="toolbar" aria-label="PDF editing tools">
        <div className="pdf-ribbon-group">
          <button title="Undo last edit" disabled={!history.length || !!restricted} onClick={undoEdit}><Undo2/><span>Undo</span></button>
          <button title="Redo edit" disabled={!redo.length || !!restricted} onClick={redoEdit}><Redo2/><span>Redo</span></button>
        </div>
        {tools.map(({ id, label, icon: Icon }) => <button key={id} className={tool === id ? "active" : ""}
          disabled={!!restricted || !ready || (id !== "select" && view?.rotation !== 0)}
          onClick={() => chooseTool(id)} aria-pressed={tool === id}><Icon/><span>{label}</span></button>)}
        <div className="pdf-ribbon-group pdf-ribbon-end">
          <button className={manage ? "active" : ""} onClick={() => setManage(v => !v)}><FileText/><span>Pages</span></button>
          <button className={inspector ? "active" : ""} onClick={() => setInspector(v => !v)}><PanelRight/><span>Properties</span></button>
        </div>
      </div>
      <div className="pdf-formatbar">
        <label>Color <input type="color" value={color} onChange={e => {
          setColor(e.target.value); if (activeMark) updateMark({ color: e.target.value });
        }}/></label>
        <label>Size <input type="number" min={6} max={72} value={fontSize} onChange={e => {
          const n = Math.max(6,Math.min(72,Number(e.target.value)||16)); setFontSize(n); if (activeMark) updateMark({size:n});
        }}/></label>
        <span>{tool === "select" ? "Select a field or annotation" : "Place " + (tools.find(t=>t.id===tool)?.label || "item") + " on the page"}</span>
      </div>
      <div className={"pdf-work-body " + (inspector ? "" : "no-inspector")}>
        <aside className="pdf-thumbnails" aria-label="Page previews"><strong>Pages</strong>
          {order.map((original, index) => <div key={original} className="pdf-thumb-row">
            <button className={page === original+1 ? "active" : ""} onClick={() => {
              setPage(original+1); setSelected(null); setSelectedMark(null);
            }}><Thumbnail doc={doc} page={original+1}/><span>{index+1}</span></button>
            {manage && <div className="pdf-page-move">
              <button aria-label="Move page up" disabled={index===0 || !!restricted} onClick={() => movePage(index,-1)}><ArrowUp size={14}/></button>
              <button aria-label="Move page down" disabled={index===order.length-1 || !!restricted} onClick={() => movePage(index,1)}><ArrowDown size={14}/></button>
            </div>}
          </div>)}
        </aside>
        <section className="pdf-work-canvas" aria-label="PDF page editor">
          <div className="pdf-page" style={{ width: zoom + "%", maxWidth: 820 * zoom / 100, containerType: "inline-size" }}>
            <canvas ref={canvas} className="pdf-page-canvas" aria-label={"PDF page " + (pageIndex+1)}/>
            <div ref={surface} className={"pdf-overlay " + (tool !== "select" ? "is-placing" : "")}
              onPointerDown={markPointerDown} onPointerMove={markPointerMove}
              onPointerUp={finishStroke} onPointerCancel={() => { stroke.current = null; setPreview(null); }}>
              {view && ready && <>
              {marks.filter(m => m.page === page-1).map(m => renderMark(m))}
              {preview && renderMark(preview,true)}
              {fields.filter(f => f.page === page - 1).map(f => <div key={f.id}
                className={"pdf-field " + (selected === f.id ? "is-selected " : "") + (f.readOnly ? "is-readonly" : "")}
                style={fieldStyle(f.rect, view)}>
                <button type="button" className="pdf-field-face" title={f.name}
                  onPointerDown={e => { if (tool === "select") { startDrag(e,f); setSelectedMark(null); setInspector(true); } }}
                  onPointerMove={moveDrag} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
                  onClick={e => { e.stopPropagation(); setSelected(f.id); setSelectedMark(null); setTool("select");setInspector(true); }}>
                  {f.kind === "signature" && typeof f.value === "string" && f.value.startsWith("data:")
                    ? <img alt="Visible signature" src={f.value}/> : f.kind === "checkbox" ? (f.value ? "✓" : "")
                    : (typeof f.value === "string" && f.value ? f.value : signingKind(f.kind) ? <span className="pdf-field-summary">{f.rule?.label?.trim()||fieldKindLabel(f.kind)}{(choiceField(f.kind)||f.kind==="signerCheckbox")&&!!f.rule?.options?.filter(v=>v.trim()).length&&<small>{f.rule.options.filter(v=>v.trim()).length} options{f.kind==="dropdown"?" ▾":""}</small>}</span> : f.name)}
                </button>
                {selected === f.id && !f.existing && !restricted && <button type="button" className="pdf-resize" aria-label="Resize field"
                  onPointerDown={e => startDrag(e, f, true)} onPointerMove={moveDrag}
                  onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}/>}
              </div>)}
              </>}
            </div>
          </div>
        </section>
        {inspector && <aside className="pdf-properties">
          <div className="pdf-prop-title"><strong>Properties</strong><button onClick={() => setInspector(false)} aria-label="Close properties"><X size={16}/></button></div>
          <label>Output file name<Input value={name} maxLength={180} onChange={e => { setName(e.target.value); setDirty(true); }}/></label>
          {restricted && <p className="studio-error">{restricted}</p>}
          {view && view.rotation !== 0 && <p>Editing rotated pages is unavailable. Use a copy with rotation set to 0°.</p>}
          {isMark(tool) && <div className="pdf-prop-section"><strong>{tools.find(t=>t.id===tool)?.label}</strong>
            {["label","stamp","link","note"].includes(tool) && <label>{tool === "link" ? "URL" : "Text"}
              <textarea value={value} onChange={e => setValue(e.target.value)} placeholder={tool === "link" ? "https://example.com" : "Enter text"}/></label>}
            <p>{["draw","line","highlight"].includes(tool) ? "Drag on the page to draw." : "Click the page to place this item."}</p>
          </div>}
          {activeMark && <div className="pdf-prop-section"><strong>Selected annotation</strong>
            {["label","stamp","link","note"].includes(activeMark.kind) && <label>Content<textarea value={activeMark.value} onChange={e => updateMark({value:e.target.value})}/></label>}
            {activeMark.kind==="image"&&<label>Replace image<Input type="file" accept="image/png,image/jpeg" onChange={e=>{const f=e.target.files?.[0];if(!f)return;if(!["image/png","image/jpeg"].includes(f.type)||f.size>5*1024*1024){setError("Choose a PNG or JPEG under 5 MB.");return;}const id=activeMark.id,reader=new FileReader();reader.onload=()=>{checkpoint();setMarks(old=>old.map(m=>m.id===id?{...m,value:String(reader.result)}:m));setDirty(true);};reader.readAsDataURL(f);}}/></label>}
            <label>Width (pt)<Input type="number" min={12} value={Math.round(activeMark.rect.width)} disabled={["draw","line","highlight"].includes(activeMark.kind)}
              onChange={e => { if (view) updateMark({rect:clampRect({...activeMark.rect,width:Number(e.target.value)||12},boxFor(view))}); }}/></label>
            <label>Height (pt)<Input type="number" min={12} value={Math.round(activeMark.rect.height)} disabled={["draw","line","highlight"].includes(activeMark.kind)}
              onChange={e => { if (view) updateMark({rect:clampRect({...activeMark.rect,height:Number(e.target.value)||12},boxFor(view))}); }}/></label>
            <Button variant="outline" onClick={() => { checkpoint();setMarks(old => old.filter(m=>m.id!==selectedMark)); setSelectedMark(null); setDirty(true); }}><Trash2 size={16}/> Remove annotation</Button>
          </div>}
          {current && <div className="pdf-prop-section"><strong>Selected field</strong>
            <label>Field name<Input value={current.name} disabled={current.existing || !!restricted}
              onChange={e => changeField(current.id, { name: e.target.value })}/></label>
            {current.kind === "text" && <label>Text value<Input value={String(current.value)} disabled={current.readOnly || !!restricted}
              onChange={e => changeField(current.id, { value: e.target.value })}/></label>}
            {current.kind === "checkbox" && <><label><input type="checkbox" checked={current.value === true} disabled={current.readOnly || !!restricted}
              onChange={e => changeField(current.id, { value: e.target.checked })}/> Checked</label><p>Regular PDF checkbox (checked or unchecked). For choices that recipients select while signing, use Signer checkbox.</p></>}
            <p className="text-xs text-muted-foreground">{fieldKindLabel(current.kind)}{current.existing?" · Existing PDF field":""}</p>
            {!current.existing&&view&&<div className="grid grid-cols-2 gap-2">
              <label>Width (pt)<Input type="number" min={12} value={Math.round(current.rect.width)} disabled={!!restricted} onChange={e=>changeField(current.id,{rect:clampRect({...current.rect,width:Number(e.target.value)||12},boxFor(view))})}/></label>
              <label>Height (pt)<Input type="number" min={12} value={Math.round(current.rect.height)} disabled={!!restricted} onChange={e=>changeField(current.id,{rect:clampRect({...current.rect,height:Number(e.target.value)||12},boxFor(view))})}/></label>
            </div>}
            {customField(current.kind)&&<><StudioFieldProperties kind={current.kind} rule={current.rule} disabled={current.readOnly||!!restricted} onChange={rule=>changeField(current.id,{rule})}/>
              {(current.rule?.options||[]).some(v=>v.trim())&&<div className="rounded-md border p-2 space-y-1"><strong className="text-xs">Recipient preview</strong>{current.kind==="dropdown"?<select aria-label="Dropdown preview" className="w-full rounded border bg-background p-1" disabled><option>Select an option</option>{current.rule?.options?.filter(v=>v.trim()).map((v,i)=><option key={i}>{v}</option>)}</select>:current.rule?.options?.filter(v=>v.trim()).map((v,i)=><div key={i} className="flex gap-2 items-center text-xs"><input disabled type={current.kind==="radio"?"radio":"checkbox"}/>{v}</div>)}</div>}</>}
            {signingKind(current.kind)&&current.kind!=="signature"&&!customField(current.kind)&&<p className="text-xs text-muted-foreground">Automatically filled during online signing. Required when assigned to a recipient.</p>}
            {current.kind === "signature" && <Button variant="outline" disabled={current.readOnly || !!restricted} onClick={() => setSignatureOpen(true)}><PenLine size={16}/> Type, draw or upload</Button>}
            {current.kind === "signature" && current.value && !current.readOnly && !restricted && <Button variant="outline" onClick={() => changeField(current.id, {value:""})}>Clear signature</Button>}
            {!current.existing && <Button variant="outline" onClick={() => {
              checkpoint();setFields(old => old.filter(f => f.id !== current.id)); setSelected(null); setDirty(true);
            }}><Trash2 size={16}/> Remove field</Button>}
          </div>}
          {!activeMark && !current && <div className="pdf-prop-section"><strong>Field tools</strong>
            <p>Choose a tool, then click the document. Select any placed field to edit its options here. Text field and Checkbox are regular PDF form fields; Signer checkbox supports confirmations and multiple choices.</p></div>}
          <div className="pdf-prop-section"><strong>Export</strong><p>Exports a new PDF copy. Visible signatures are not certificate-backed digital signatures.</p></div>
        </aside>}
      </div>
      <footer className="pdf-work-footer">
        <div><button aria-label="Previous page" disabled={pageIndex <= 0} onClick={() => { setPage(order[pageIndex-1]+1); setSelected(null); setSelectedMark(null); }}><ChevronLeft size={17}/></button>
          <span>Page {pageIndex+1} / {doc.numPages}</span>
          <button aria-label="Next page" disabled={pageIndex >= doc.numPages-1} onClick={() => { setPage(order[pageIndex+1]+1); setSelected(null); setSelectedMark(null); }}><ChevronRight size={17}/></button></div>
        <div><button aria-label="Zoom out" onClick={() => setZoom(z => Math.max(50,z-10))}><ZoomOut size={17}/></button><span>{zoom}%</span>
          <button aria-label="Zoom in" onClick={() => setZoom(z => Math.min(200,z+10))}><ZoomIn size={17}/></button></div>
      </footer>
    </>}
    {(error || message || busy) && <div className="pdf-work-feedback" aria-live="polite">
      {busy && <p>Processing PDF…</p>}{error && <p role="alert" className="studio-error">{error}</p>}{message && <p>{message}</p>}
    </div>}
    {SIGNING_SEND_ENABLED && workspaceId && <SendSigningDialog open={sendOpen} onClose={() => setSendOpen(false)} title={name} prepare={prepareSigning} hasSignature={fields.some(f => f.kind === "signature" && !f.value)} workspaceId={workspaceId} signatureFields={fields.filter(f => signingKind(f.kind) && !f.value && !f.readOnly).map(f => ({name:f.name.trim(),page:order.indexOf(f.page)+1,kind:f.kind as import("@/lib/pdf-studio").SigningFieldKind,rule:f.rule}))} onSent={rules=>{if(rules)setFields(old=>old.map(f=>Object.hasOwn(rules,f.name.trim())?{...f,rule:rules[f.name.trim()]}:f));setDirty(false);}}/>}
    <PdfSignatureDialog open={signatureOpen} onClose={() => setSignatureOpen(false)} onApply={image => {
      if (current?.kind === "signature") changeField(current.id, { value: image });
      setSignatureOpen(false);
    }}/>
  </div>;
}
