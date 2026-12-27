import { useSaveStudioDocument, useStudioWorkspace } from "./studio-workspace-context";
import { StudioFloatingTools } from "./studio-floating-tools";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useStudioDraft } from "./studio-draft-guard";
import {
  ArrowDown, ArrowUp, CheckSquare, Circle, Copy, Download, FilePlus2, FolderDown, Image, Layers, Minus,
  MousePointer2, PenLine, Plus, Redo2, Square, Trash2, Type, Undo2, FolderOpen, Save, Heading1, Heading2,
  AlignHorizontalJustifyCenter, AlignHorizontalJustifyStart, AlignHorizontalJustifyEnd,
  AlignVerticalJustifyCenter, AlignVerticalJustifyStart, AlignVerticalJustifyEnd,
  Eraser, Pencil, Highlighter, Stamp, Link as LinkIcon, StickyNote,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import {
  blankCanvas, blankPage, canvasLabels, canvasFontNames, canvasFontCss, canvasMeasure, loadCanvasFonts, exportCanvas, fitItem, newItem, pageSizes, readCanvasProject, textLines, textOverflows, uid,
  type CanvasDraft, type CanvasItem, type CanvasKind, type CanvasFont, type CanvasFonts, type CanvasMeasure,
} from "@/lib/pdf-canvas";
import "./pdf-canvas-designer.css";

const tools = [
  { kind: "text", icon: Type }, { kind: "rectangle", icon: Square }, { kind: "ellipse", icon: Circle },
  { kind: "line", icon: Minus }, { kind: "image", icon: Image }, { kind: "signature", icon: PenLine },
  { kind: "field", icon: Type }, { kind: "checkbox", icon: CheckSquare },
  { kind: "highlight", icon: Highlighter }, { kind: "stamp", icon: Stamp },
  { kind: "link", icon: LinkIcon }, { kind: "note", icon: StickyNote },
] as const;
type History = { present: CanvasDraft; past: CanvasDraft[]; future: CanvasDraft[] };
type Drag = { id: string; page: string; x: number; y: number; item: CanvasItem; base: CanvasDraft; next: CanvasDraft; resize: boolean };

function ItemArt({ item: r, measure }: { item: CanvasItem; measure: CanvasMeasure }) {
  if (r.kind === "draw") return <polyline points={(r.points ?? []).map(p => (r.x+p.x*r.w)+","+(r.y+p.y*r.h)).join(" ")}
    fill="none" stroke={r.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"/>;
  if (r.kind === "highlight") return <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} opacity={0.32}/>;
  if (r.kind === "stamp" || r.kind === "link" || r.kind === "note") return <g>
    {r.kind === "stamp" && <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="none" stroke={r.color}/>}
    {r.kind === "note" && <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill}/>}
    {textLines(r, measure).map((line,i) => <text key={i} x={r.x} y={r.y+r.fontSize+i*r.fontSize*1.35}
      fontSize={r.fontSize} fontFamily={canvasFontCss[r.fontFamily]} fill={r.color}
      textDecoration={r.kind === "link" ? "underline" : undefined}>{line}</text>)}
  </g>;
  const common = { stroke: r.color, strokeWidth: 1, fill: r.fill };
  if (r.kind === "text") return <g>{r.textBackground && <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill}/>}
    {textLines(r, measure).map((line, i) => {
    const width = measure(line, r.fontSize, r.bold, r.fontFamily);
    const offset = r.align === "center" ? (r.w - width) / 2 : r.align === "right" ? r.w - width : 0;
    return (i + 1) * r.fontSize * 1.35 <= r.h + .01 && <text key={i} x={r.x + offset} y={r.y + r.fontSize + i * r.fontSize * 1.35}
      fontSize={r.fontSize} fontFamily={canvasFontCss[r.fontFamily]} textDecoration={r.underline ? "underline" : undefined} fontWeight={r.bold ? 700 : 400} fill={r.color}>{line}</text>;
  })}</g>;
  if (r.kind === "rectangle") return <rect x={r.x} y={r.y} width={r.w} height={r.h} {...common}/>;
  if (r.kind === "ellipse") return <ellipse cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2} ry={r.h / 2} {...common}/>;
  if (r.kind === "line") return <line x1={r.x} x2={r.x + r.w} y1={r.y + r.h / 2} y2={r.y + r.h / 2} stroke={r.color} strokeWidth={2}/>;
  if (r.kind === "image" && r.image) return <image href={r.image} x={r.x} y={r.y} width={r.w} height={r.h} preserveAspectRatio="xMidYMid meet"/>;
  return <g>
    <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="#ffffff" stroke={r.color} strokeDasharray="4 2"/>
    {r.kind !== "checkbox" && <text x={r.x + 5} y={r.y + Math.min(r.h - 3, 16)} fontSize={10} fill={r.color}>{canvasLabels[r.kind]}</text>}
  </g>;
}

export function PdfCanvasDesigner({ active, onOpenPdf, initialDraft }: { active: boolean; onOpenPdf: (file: File) => void; initialDraft?:CanvasDraft }) {
  const saveStudioDocument=useSaveStudioDocument();
  const workspaceId=useStudioWorkspace();
  const [history, setHistory] = useState<History>(() => ({ present: initialDraft??blankCanvas(), past: [], future: [] }));
  const [preview, setPreview] = useState<CanvasDraft | null>(null);
  const draft = preview ?? history.present;
  const [pageId, setPageId] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [inline, setInline] = useState<string | null>(null);
  const [fonts, setFonts] = useState<CanvasFonts | null>(null);
  const [measure, setMeasure] = useState<CanvasMeasure | null>(null);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(100);
  const svg = useRef<SVGSVGElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const projectInput = useRef<HTMLInputElement>(null);
  const textInput = useRef<HTMLTextAreaElement>(null);
  const drag = useRef<Drag | null>(null);
  const [tool, setTool] = useState<"select" | "edit" | "erase" | "draw">("select");
  const stroke = useRef<{ x: number; y: number }[] | null>(null);
  const [strokePreview, setStrokePreview] = useState<{ x: number; y: number }[]>([]);
  const size = pageSizes[draft.size];
  const page = draft.pages.find(p => p.id === pageId) ?? draft.pages[0];
  const pageIndex = draft.pages.findIndex(p => p.id === page.id);
  const item = page.items.find(i => i.id === selected);
  useEffect(() => {
    let live = true;
    loadCanvasFonts().then(async f => ({ f, m: await canvasMeasure(f) })).then(({ f, m }) => {
      if (live) { setFonts(f); setMeasure(() => m); }
    }).catch(() => { if (live) setError("Could not load document fonts. Refresh to retry."); });
    return () => { live = false; };
  }, []);
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);
  useStudioDraft(dirty);
  function commit(next: CanvasDraft | ((d: CanvasDraft) => CanvasDraft)) {
    setHistory(h => ({ present: typeof next === "function" ? next(h.present) : next, past: [...h.past.slice(-39), h.present], future: [] }));
    setDirty(true); setMessage(""); setError("");
  }
  function updatePage(d: CanvasDraft, fn: (p: CanvasDraft["pages"][number]) => CanvasDraft["pages"][number]) {
    return { ...d, pages: d.pages.map(p => p.id === page.id ? fn(p) : p) };
  }
  function changeItem(patch: Partial<CanvasItem>) {
    if (!item) return;
    commit(d => {
      const bounds = pageSizes[d.size];
      return updatePage(d, p => ({ ...p, items: p.items.map(i => i.id === item.id ? fitItem({ ...i, ...patch }, bounds.w, bounds.h) : i) }));
    });
  }
  function undo() {
    setHistory(h => h.past.length ? { present: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.present, ...h.future] } : h);
    setDirty(true); setMessage("");
  }
  function redo() {
    setHistory(h => h.future.length ? { present: h.future[0], past: [...h.past, h.present], future: h.future.slice(1) } : h);
    setDirty(true); setMessage("");
  }
  function removeItem() {
    if (!item) return;
    commit(d => updatePage(d, p => ({ ...p, items: p.items.filter(i => i.id !== item.id) })));
    setSelected(null); setInline(null);
  }
  function duplicate() {
    if (!item || page.items.length >= 150) return;
    const copy = fitItem({ ...item, id: uid(), x: item.x + 14, y: item.y + 14 }, size.w, size.h);
    commit(d => updatePage(d, p => ({ ...p, items: [...p.items, copy] }))); setSelected(copy.id);
  }
  function layer(direction: number) {
    if (!item) return;
    const index = page.items.findIndex(i => i.id === item.id), to = index + direction;
    if (to < 0 || to >= page.items.length) return;
    commit(d => updatePage(d, p => {
      const items = [...p.items], from = items.findIndex(i => i.id === item.id);
      [items[from], items[to]] = [items[to], items[from]];
      return { ...p, items };
    }));
  }
  function add(kind: CanvasKind, image?: string, preset?: Partial<CanvasItem>) {
    if (page.items.length >= 150) { setError("This page has reached the 150 object limit."); return; }
    setTool("select");
    const next = newItem(kind, size.w, size.h);
    const offset = (page.items.length % 7) * 12;
    const placed = fitItem({ ...next, x: next.x + offset, y: next.y + offset, image, ...preset }, size.w, size.h);
    commit(d => updatePage(d, p => ({ ...p, items: [...p.items, placed] }))); setSelected(placed.id);
  }
  function addPage() {
    if (draft.pages.length >= 20) { setError("The document can contain up to 20 pages."); return; }
    const next = blankPage();
    commit(d => ({ ...d, pages: [...d.pages, next] })); setPageId(next.id); setSelected(null);
  }
  function removePage() {
    if (draft.pages.length < 2 || !window.confirm("Delete this page and its objects?")) return;
    const remaining = draft.pages.filter(p => p.id !== page.id);
    commit(d => ({ ...d, pages: d.pages.filter(p => p.id !== page.id) }));
    setPageId(remaining[Math.max(0, pageIndex - 1)].id); setSelected(null);
  }
  function coordinate(e: ReactPointerEvent) {
    const b = svg.current!.getBoundingClientRect();
    return { x: (e.clientX - b.left) / b.width * size.w, y: (e.clientY - b.top) / b.height * size.h };
  }
  function start(e: ReactPointerEvent<SVGElement>, r: CanvasItem, resize = false) {
    if (e.button !== 0 || !svg.current) return;
    e.preventDefault(); e.stopPropagation();
    if (tool === "edit") {
      if (r.kind === "text") { setSelected(r.id); setInline(r.id); }
      return;
    }
    if (tool === "erase") {
      if (r.kind === "text") {
        commit(d => updatePage(d, p => ({ ...p, items: p.items.filter(i => i.id !== r.id) })));
        setSelected(null); setInline(null);
      }
      return;
    }
    if (tool === "draw") { beginStroke(e); return; }
    const p = coordinate(e);
    setSelected(r.id); setInline(null);
    drag.current = { id: r.id, page: page.id, x: p.x, y: p.y, item: r, base: history.present, next: history.present, resize };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function boundedPoint(e: ReactPointerEvent) {
    const p = coordinate(e);
    return { x: Math.max(0, Math.min(size.w,p.x)), y: Math.max(0, Math.min(size.h,p.y)) };
  }
  function beginStroke(e: ReactPointerEvent<SVGElement>) {
    if (tool !== "draw" || !svg.current || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const points = [boundedPoint(e)];
    stroke.current = points; setStrokePreview(points);
    svg.current.setPointerCapture(e.pointerId);
  }
  function finishStroke() {
    const pts = stroke.current;
    if (!pts) return false;
    stroke.current = null; setStrokePreview([]);
    if (pts.length < 2) return true;
    if (page.items.length >= 150) { setError("This page has reached the 150 object limit."); return true; }
    const x = Math.min(...pts.map(p=>p.x)), y = Math.min(...pts.map(p=>p.y));
    const w = Math.max(8, Math.max(...pts.map(p=>p.x))-x), h = Math.max(8, Math.max(...pts.map(p=>p.y))-y);
    const item = fitItem({ ...newItem("draw",size.w,size.h), x,y,w,h,
      points:pts.map(p=>({x:(p.x-x)/w,y:(p.y-y)/h})) },size.w,size.h);
    commit(d=>updatePage(d,p=>({...p,items:[...p.items,item]}))); setSelected(item.id);
    return true;
  }
  function move(e: ReactPointerEvent<SVGSVGElement>) {
    if (stroke.current) {
      if (stroke.current.length < 5000) {
        const next = [...stroke.current,boundedPoint(e)];
        stroke.current = next; setStrokePreview(next);
      }
      return;
    }
    const d = drag.current;
    if (!d || !svg.current) return;
    const p = coordinate(e), dx = p.x - d.x, dy = p.y - d.y;
    const nextItem = fitItem(d.resize
      ? { ...d.item, w: Math.max(12, Math.min(size.w - d.item.x, d.item.w + dx)), h: Math.max(12, Math.min(size.h - d.item.y, d.item.h + dy)) }
      : { ...d.item, x: d.item.x + dx, y: d.item.y + dy }, size.w, size.h);
    d.next = { ...d.base, pages: d.base.pages.map(p => p.id === d.page ? { ...p, items: p.items.map(i => i.id === d.id ? nextItem : i) } : p) };
    setPreview(d.next);
  }
  function finish() {
    if (finishStroke()) return;
    if (!drag.current) return;
    const d = drag.current; drag.current = null; setPreview(null);
    if (d.next !== d.base) commit(d.next);
  }
  useEffect(() => {
    if (!active) return;
    function key(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName) || target?.isContentEditable) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
      if (!item) return;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); removeItem(); }
      if (e.key === "Escape") setSelected(null);
      const deltas: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (deltas[e.key]) {
        e.preventDefault(); const [x, y] = deltas[e.key], n = e.shiftKey ? 10 : 1;
        changeItem({ x: item.x + x * n, y: item.y + y * n });
      }
    }
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  });
  async function output(action: "download" | "save" | "edit") {
    if (!fonts || !draft.name.trim() || busy) return;
    if (action === "edit" && !window.confirm("Open a PDF copy in the field editor? Unsaved field editor changes may be replaced.")) return;
    setBusy(true); setMessage(""); setError("");
    try {
      const bytes = await exportCanvas(history.present, fonts);
      const name = draft.name.trim().replace(/[\\/:*?"<>|]/g, "_").replace(/\.pdf$/i, "") + ".pdf";
      const file = new File([new Uint8Array(bytes)], name, { type: "application/pdf" });
      if (action === "save") {
        setMessage(await saveStudioDocument(file));
      } else if (action === "download") {
        const url = URL.createObjectURL(file), a = document.createElement("a"); a.href = url; a.download = name; a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000); setMessage("PDF download prepared.");
      } else { onOpenPdf(file); setMessage("PDF copy opened in the field editor."); }
    } catch (e) { setError(e instanceof Error ? e.message : "Could not export PDF."); }
    finally { setBusy(false); }
  }
  async function saveDesignToWorkspace(){
    if(busy)return;setBusy(true);setError("");setMessage("");
    try{const file=new File([JSON.stringify({version:1,design:history.present})],(draft.name.trim()||"Untitled").replace(/[\\/:*?"<>|]/g,"_").slice(0,120)+".relmm.json",{type:"application/json"});
      if(file.size>12*1024*1024)throw new Error("Design exceeds the 12 MB workspace limit.");
      setMessage(await saveStudioDocument(file));setDirty(false);
    }catch(e){setError(e instanceof Error?e.message:"Could not save design.");}finally{setBusy(false);}
  }
  function saveDesign() {
    const blob = new Blob([JSON.stringify({ version: 1, design: history.present })], { type: "application/json" });
    if (blob.size > 50 * 1024 * 1024) { setError("This design exceeds the 50 MB project limit. Remove or reduce images before downloading."); return; }
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = (draft.name.trim() || "Untitled").replace(/[\\/:*?"<>|]/g, "_") + ".relmm.json";
    a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDirty(false); setMessage("Editable design downloaded."); setError("");
  }
  function replaceDesign(next: CanvasDraft) {
    commit(next); setPageId(next.pages[0].id); setSelected(null); setInline(null);
  }
  function newDesign() {
    if (dirtyRef.current && !window.confirm("Replace the current canvas with a new blank design?")) return;
    replaceDesign(blankCanvas());
  }
  const overflow = useMemo(() => measure ? draft.pages.some(p => p.items.some(i => textOverflows(i, measure))) : false, [draft, measure]);
  return <div className="studio-workspace canvas-workspace">
      <div className="canvas-palette" aria-label="Add objects">
        <button onClick={() => add("text", undefined, { text: "Heading", fontSize: 32, bold: true, h: 65 })}><Heading1 size={17}/> Heading</button>
        <button onClick={() => add("text", undefined, { text: "Subheading", fontSize: 22, bold: true, h: 48 })}><Heading2 size={17}/> Subheading</button>
        {tools.map(({ kind, icon: Icon }) => <button key={kind} type="button" onClick={() => kind === "image" ? upload.current?.click() : add(kind)}>
          <Icon size={17}/>{canvasLabels[kind]}
        </button>)}
        <input ref={upload} type="file" hidden accept="image/png,image/jpeg" onChange={e => {
          const f = e.target.files?.[0]; e.target.value = "";
          if (!f) return;
          if (!["image/png", "image/jpeg"].includes(f.type) || f.size > 5 * 1024 * 1024) { setError("Choose a PNG or JPEG under 5 MB."); return; }
          const reader = new FileReader();
          reader.onload = () => { if (typeof reader.result === "string") add("image", reader.result); };
          reader.onerror = () => setError("Could not read the image."); reader.readAsDataURL(f);
        }}/>
      </div>
      <div className="canvas-palette">
        <button aria-pressed={tool === "select"} onClick={() => setTool("select")}><MousePointer2 size={16}/> Select</button>
        <button aria-pressed={tool === "edit"} onClick={() => { setTool(t=>t==="edit"?"select":"edit"); setInline(null); }}><PenLine size={16}/> Edit text</button>
        <button aria-pressed={tool === "draw"} onClick={() => { setTool(t=>t==="draw"?"select":"draw"); setInline(null); }}><Pencil size={16}/> Draw</button>
        <button aria-pressed={tool === "erase"} onClick={() => { setTool(t=>t==="erase"?"select":"erase"); setInline(null); }}><Eraser size={16}/> Erase text</button>
        <button disabled={!history.past.length} onClick={undo} title="Undo"><Undo2 size={16}/> Undo</button>
        <button disabled={!history.future.length} onClick={redo} title="Redo"><Redo2 size={16}/> Redo</button>
        <button disabled={!item} onClick={duplicate}><Copy size={16}/> Duplicate</button>
        <button disabled={!item} onClick={removeItem}><Trash2 size={16}/> Delete</button>
      </div>
      <aside className="canvas-page-previews" aria-label="Design pages">
        <strong>Pages</strong>
        {draft.pages.map((p, i) => <button key={p.id} aria-pressed={p.id === page.id} onClick={() => {
          setPageId(p.id); setSelected(null); setInline(null);
        }}>
          <svg viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden="true">
            <rect width={size.w} height={size.h} fill={p.background}/>
            {measure && p.items.map(r => <ItemArt key={r.id} item={r} measure={measure}/>)}
          </svg><span>{i + 1}</span>
        </button>)}
      </aside>
      <section className="studio-editor-panel">
      <div className="studio-canvas canvas-surface">
        {tool === "edit" && <p className="canvas-empty-hint">Click a text box to edit its characters.</p>}
        {tool === "erase" && <p className="canvas-empty-hint">Click a text box to remove it. Use Undo to restore it. Double-click text in Select mode to edit individual characters.</p>}
        {tool === "draw" && <p className="canvas-empty-hint">Draw directly on the page with your pointer or finger.</p>}
        {!page.items.length && <p className="canvas-empty-hint">Blank page · Add text, shapes or signing fields using the toolbar.</p>}
        {measure ? <svg ref={svg} viewBox={`0 0 ${size.w} ${size.h}`} className="canvas-sheet" style={{ width: zoom + "%", maxWidth: 760 * zoom / 100 }}
          onPointerDown={e => { if (tool === "draw") { beginStroke(e); return; } setSelected(null); setInline(null); }} onPointerMove={move} onPointerUp={finish}
          onPointerCancel={() => { stroke.current = null; setStrokePreview([]); drag.current = null; setPreview(null); }}
          aria-label={"Design canvas page " + (pageIndex + 1)}>
          <rect width={size.w} height={size.h} fill={page.background}/>
          {page.items.map(r => <g key={r.id}>
            <g pointerEvents="none"><ItemArt item={r} measure={measure}/></g>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="transparent" className={"canvas-object " + ((tool === "erase" || tool === "edit") && r.kind === "text" ? "canvas-erasable" : "")}
              onPointerDown={e => start(e, r)} onDoubleClick={() => { if (tool === "select") { setSelected(r.id); if (r.kind === "text") setInline(r.id); } }}/>
          </g>)}
          {strokePreview.length > 0 && <polyline points={strokePreview.map(p=>p.x+","+p.y).join(" ")} fill="none"
            stroke="#172d3c" strokeWidth={2} strokeLinecap="round" pointerEvents="none"/>}
          {item && tool === "select" && <g>
            <rect x={item.x} y={item.y} width={item.w} height={item.h} fill="none" stroke="#2589c4" strokeWidth={1.5} pointerEvents="none"/>
            <rect x={item.x + item.w - 5} y={item.y + item.h - 5} width={10} height={10} fill="#2589c4" stroke="white"
              className="canvas-resize" onPointerDown={e => start(e, item, true)}/>
          </g>}
          {item?.kind === "text" && inline === item.id && <foreignObject x={item.x} y={item.y} width={item.w} height={item.h}
            onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
            <textarea autoFocus aria-label="Edit text on page" value={item.text}
              style={{ width: "100%", height: "100%", resize: "none", background: "#ffffffee", color: item.color,
                fontFamily: canvasFontCss[item.fontFamily], textDecoration: item.underline ? "underline" : undefined, fontSize: item.fontSize, fontWeight: item.bold ? 700 : 400,
                textAlign: item.align, lineHeight: 1.35, padding: 0, border: "1px solid #2589c4" }}
              onChange={e => changeItem({ text: e.target.value })} onBlur={() => setInline(null)}
              onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); setInline(null); } }}/>
          </foreignObject>}
        </svg> : <p>Loading canvas…</p>}
      </div>
      <div className="studio-statusbar">
        <div className="canvas-pages">
          {draft.pages.map((p, i) => <button key={p.id} aria-pressed={p.id === page.id} onClick={() => { setPageId(p.id); setSelected(null); }}>{i + 1}</button>)}
          <button onClick={addPage} title="Add page"><Plus size={16}/></button>
        </div>
        <div className="studio-zoom">
          <button onClick={() => setZoom(z => Math.max(60, z - 10))}>−</button><span>{zoom}%</span>
          <button onClick={() => setZoom(z => Math.min(150, z + 10))}>+</button>
        </div>
      </div>
    </section>
    <StudioFloatingTools title="Design tools" icon={<MousePointer2 size={18}/>} className="canvas-inspector">
      <div className="studio-tool-section">
        <h3>Document</h3>
        <div className="author-actions">
          <button onClick={newDesign}><FilePlus2 size={15}/> New blank</button>
          <button onClick={() => projectInput.current?.click()}><FolderOpen size={15}/> Open design</button>
        </div>
        <input hidden ref={projectInput} type="file" accept=".json,.relmm.json,application/json" onChange={async e => {
          const f = e.target.files?.[0]; e.target.value = "";
          if (!f) return;
          if (f.size > 50 * 1024 * 1024) { setError("Choose a design smaller than 50 MB."); return; }
          try {
            const next = readCanvasProject(await f.text());
            if (!dirtyRef.current || window.confirm("Replace the current canvas with this design?")) replaceDesign(next);
          } catch (err) { setError(err instanceof Error ? err.message : "Could not open this design."); }
        }}/>
        {workspaceId&&<button className="canvas-project-save" disabled={busy} onClick={()=>void saveDesignToWorkspace()}><Save size={15}/> Save editable design</button>}
        <button className="canvas-project-save" onClick={saveDesign}><Download size={15}/> Download design</button>
        <label className="studio-field">File name<Input value={draft.name} maxLength={120} onChange={e => commit(d => ({ ...d, name: e.target.value }))}/></label>
        <label className="studio-field">Page size<select className="author-select" value={draft.size} onChange={e => {
          const s = e.target.value as CanvasDraft["size"], bounds = pageSizes[s];
          commit(d => ({ ...d, size: s, pages: d.pages.map(p => ({ ...p, items: p.items.map(i => fitItem(i, bounds.w, bounds.h)) })) }));
        }}><option value="letter">US Letter</option><option value="a4">A4</option></select></label>
        <label className="author-color">Page background<input type="color" value={page.background} onChange={e => commit(d => updatePage(d, p => ({ ...p, background: e.target.value })))}/></label>
        <div className="author-actions"><button onClick={addPage}><FilePlus2 size={15}/> Add page</button><button disabled={draft.pages.length < 2} onClick={removePage}><Trash2 size={15}/> Remove page</button></div>
      </div>
      {item && <div className="studio-tool-section">
        <h3>Edit {canvasLabels[item.kind]}</h3>
        {item.kind === "text" && <>
          <button className="canvas-project-save" onClick={() => setInline(item.id)}><PenLine size={15}/> Edit on page</button>
          <button className="canvas-project-save" onClick={() => changeItem({text:""})}><Eraser size={15}/> Clear text</button>
          <label className="studio-field">Text<textarea ref={textInput} className="canvas-text-input" value={item.text} maxLength={12000} onChange={e => changeItem({ text: e.target.value })}/></label>
          <label className="studio-field">Font family<select className="author-select" value={item.fontFamily}
            onChange={e => changeItem({ fontFamily: e.target.value as CanvasFont })}>
            {(Object.keys(canvasFontNames) as CanvasFont[]).map(f => <option key={f} value={f}>{canvasFontNames[f]}</option>)}
          </select></label>
          <label className="studio-field">Font size<Input type="number" min={6} max={96} value={item.fontSize} onChange={e => changeItem({ fontSize: Math.max(6, Math.min(96, Number(e.target.value) || 6)) })}/></label>
          <label className="studio-field">Alignment<select className="author-select" value={item.align} onChange={e => changeItem({ align: e.target.value as CanvasItem["align"] })}>
            <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
          <label className="author-color">Bold<input type="checkbox" checked={item.bold} onChange={e => changeItem({ bold: e.target.checked })}/></label>
          <label className="author-color">Underline<input type="checkbox" checked={!!item.underline} onChange={e => changeItem({ underline: e.target.checked })}/></label>
          {measure && textOverflows(item, measure) && <p className="studio-error">Enlarge this text box or reduce the font size.</p>}
        </>}
        {["stamp", "link", "note"].includes(item.kind) && <label className="studio-field">Text
          <textarea className="canvas-text-input" value={item.text} maxLength={12000} onChange={e=>changeItem({text:e.target.value})}/></label>}
        {["stamp", "link", "note"].includes(item.kind) && <label className="studio-field">Font size
          <Input type="number" min={6} max={96} value={item.fontSize} onChange={e=>changeItem({fontSize:Math.max(6,Math.min(96,Number(e.target.value)||6))})}/></label>}
        {item.kind === "link" && <label className="studio-field">Link URL
          <Input value={item.url ?? ""} onChange={e=>changeItem({url:e.target.value})} placeholder="https://example.com"/></label>}
        {["highlight", "note"].includes(item.kind) && <label className="author-color">Fill color
          <input type="color" value={item.fill} onChange={e=>changeItem({fill:e.target.value})}/></label>}
        {["text", "rectangle", "ellipse", "line", "draw", "stamp", "link", "note"].includes(item.kind) && <label className="author-color">{item.kind === "text" ? "Text color" : "Border / line color"}<input type="color" value={item.color} onChange={e => changeItem({ color: e.target.value })}/></label>}
        {["rectangle", "ellipse"].includes(item.kind) && <label className="author-color">Fill color<input type="color" value={item.fill} onChange={e => changeItem({ fill: e.target.value })}/></label>}
        {item.kind === "text" && <>
          <label className="author-color">Text box background<input type="checkbox" checked={!!item.textBackground}
            onChange={e => changeItem({ textBackground: e.target.checked })}/></label>
          {item.textBackground && <label className="author-color">Background color<input type="color" value={item.fill}
            onChange={e => changeItem({ fill: e.target.value })}/></label>}
        </>}
        {["signature", "field", "checkbox"].includes(item.kind) && <label className="studio-field">Field name
          <Input maxLength={60} value={item.text} onChange={e => changeItem({ text: e.target.value })}/></label>}
        <div className="canvas-numbers">
          {(["x", "y", "w", "h"] as const).map(k => <label className="studio-field" key={k}>{{ x: "X", y: "Y", w: "Width", h: "Height" }[k]}
            <Input type="number" value={Math.round(item[k])} onChange={e => changeItem({ [k]: Number(e.target.value) || 0 })}/></label>)}
        </div>
        <div className="author-actions"><button onClick={() => layer(1)}><ArrowUp size={15}/> Forward</button><button onClick={() => layer(-1)}><ArrowDown size={15}/> Back</button></div>
        <p className="studio-hint">Align to page</p>
        <div className="office-style-buttons">
          {([
            ["Left", AlignHorizontalJustifyStart, { x: 0 }], ["Horizontal center", AlignHorizontalJustifyCenter, { x: (size.w - item.w) / 2 }],
            ["Right", AlignHorizontalJustifyEnd, { x: size.w - item.w }], ["Top", AlignVerticalJustifyStart, { y: 0 }],
            ["Vertical center", AlignVerticalJustifyCenter, { y: (size.h - item.h) / 2 }], ["Bottom", AlignVerticalJustifyEnd, { y: size.h - item.h }],
          ] as const).map(([label, Icon, patch]) => <button key={label} title={label} aria-label={"Align to page " + label}
            onClick={() => changeItem(patch)}><Icon size={16}/></button>)}
        </div>
      </div>}
      <div className="studio-tool-section">
        <h3><Layers size={16}/> Layers</h3>
        <div className="author-section-list">{[...page.items].reverse().map((r, i) => <button key={r.id} aria-pressed={selected === r.id} onClick={() => { setSelected(r.id); setTool("select"); }}>
          {canvasLabels[r.kind]} {page.items.length - i}{r.kind === "text" && r.text ? " · " + r.text.slice(0, 22) : ""}
        </button>)}</div>
        {!page.items.length && <p className="studio-hint">Add an object using the toolbar.</p>}
      </div>
      <div className="studio-tool-section">
        <h3>Export</h3>
        {overflow && <p className="studio-error">A text box overflows. Resize it before exporting.</p>}
        <button type="button" className="studio-save-pdf" disabled={busy || !fonts || overflow || !draft.name.trim()} onClick={() => void output("download")}><Download size={16}/> Save as PDF</button>
        <Button variant="outline" className="studio-secondary-action" disabled={busy || !fonts || overflow || !draft.name.trim()} onClick={() => void output("save")}><FolderDown size={16}/> Save to workspace</Button>
        <Button variant="outline" className="studio-secondary-action" disabled={busy || !fonts || overflow || !draft.name.trim()} onClick={() => void output("edit")}><PenLine size={16}/> Open in PDF editor</Button>
        <p className="studio-hint">Double-click text to edit it on the page. Drag objects to move them and use the corner handle to resize. Save the editable design to continue editing from your workspace.</p>
        <div aria-live="polite">{busy && <p>Preparing PDF…</p>}{message && <p className="studio-success">{message}</p>}{error && <p role="alert" className="studio-error">{error}</p>}</div>
      </div>
    </StudioFloatingTools>
  </div>;
}
