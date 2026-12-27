import type { CanvasDraft } from "@/lib/pdf-canvas";
import { useSaveStudioDocument } from "./studio-workspace-context";
import { ExcelWorkspace } from "./excel-workspace";
import { excelToPdf, slidesToPdf, downloadPdf } from "@/lib/office-pdf";
import { WordRibbonStudio } from "./word-ribbon-studio";
import { StudioFloatingTools } from "./studio-floating-tools";
import { OfficeStyleTools } from "./office-style-tools";
import { StudioSlideCanvas } from "./studio-slide-canvas";
import { studioFonts, type StudioFont } from "@/lib/studio-rich-text";
import { cellStyle, formatCellDisplay, officeCss, textStyle, type CellStyle, type SheetStyles, type OfficeTextStyle, type SlideElement } from "@/lib/studio-office-style";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowLeft, Bold, ChevronLeft, ChevronRight,
  Download, ExternalLink, FileSpreadsheet, FileText, FolderDown, Italic, List, ListOrdered,
  Minus, Plus, Presentation, Printer, RotateCcw, Type, Underline, Undo2, Redo2,
  SlidersHorizontal, Save, Trash2, FileUp, FilePenLine, PenLine, FileDown,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { createMicrosoftCopy, microsoftConfigured, prepareMicrosoft } from "@/lib/microsoft-studio";
import { can } from "@/lib/access";
import { useMe } from "@/lib/store";
import { cellValue, columnName, formats, makeOfficeFile, sampleWord, sampleRows, sampleSlides, slideTitleStyle, slideBodyStyle, type Slide, type StudioKind } from "@/lib/document-studio";
import { plainParagraphs, readStudioParagraphs, type StudioParagraph } from "@/lib/studio-rich-text";
import "./document-studio.css";
import { PdfStudio } from "./pdf-studio";
import { StudioDraftGuard } from "./studio-draft-guard";
import { PdfAuthor } from "./pdf-author";
import { PdfCanvasDesigner } from "./pdf-canvas-designer";

const choices = [
  { id: "word", label: "Word", icon: FileText, color: "#2865c7" },
  { id: "excel", label: "Excel", icon: FileSpreadsheet, color: "#16805b" },
  { id: "powerpoint", label: "PowerPoint", icon: Presentation, color: "#c65b32" },
] as const;
const defaultNames = { word: "Crew service agreement", excel: "Service rate sheet", powerpoint: "Crew orientation" };

function WordCanvas({ editor, revision, onChange }: {
  editor: React.RefObject<HTMLDivElement | null>; revision: number; onChange: (p: StudioParagraph[]) => void;
}) {
  useLayoutEffect(() => {
    if (!editor.current) return;
    editor.current.replaceChildren();
    for (const line of sampleWord.split("\n")) {
      const p = document.createElement("p");
      p.textContent = line;
      if (!line) p.appendChild(document.createElement("br"));
      editor.current.appendChild(p);
    }
  }, [editor, revision]);
  return <div ref={editor} contentEditable suppressContentEditableWarning role="textbox"
    aria-label="Document body" aria-multiline="true" className="studio-word-editor"
    onInput={e => onChange(readStudioParagraphs(e.currentTarget))}
    onPaste={e => {
      e.preventDefault();
      document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
      if (editor.current) onChange(readStudioParagraphs(editor.current));
    }}/>;
}

function ToolButton({ label, children, onClick, active = false }: {
  label: string; children: ReactNode; onClick: () => void; active?: boolean;
}) {
  return <button type="button" className={"studio-icon-button" + (active ? " is-active" : "")}
    title={label} aria-label={label} aria-pressed={active}
    onMouseDown={(e: MouseEvent) => e.preventDefault()} onClick={onClick}>{children}</button>;
}

function PrintContent({ kind, name, paragraphs, rows, slides, sheetStyles, wordTitleStyle }: {
  kind: StudioKind; name: string; paragraphs: StudioParagraph[]; rows: string[][]; slides: typeof sampleSlides;
  sheetStyles: SheetStyles; wordTitleStyle: OfficeTextStyle;
}) {
  return createPortal(<div className="studio-print">
    {kind !== "powerpoint" && <h1 style={kind === "word" ? officeCss(wordTitleStyle) : undefined}>{name}</h1>}
    {kind === "word" && paragraphs.map((p, i) => <p key={i} style={{
      textAlign: p.alignment, fontSize: p.heading === 1 ? "1.5em" : p.heading === 2 ? "1.2em" : undefined,
      fontWeight: p.heading ? 700 : undefined,
    }}>{p.bullet && "• "}{p.numbered && "1. "}{p.runs.map((r, j) => <span key={j} style={{
      fontWeight: r.bold ? 700 : undefined, fontStyle: r.italic ? "italic" : undefined,
      textDecoration: r.underline ? "underline" : undefined, color: r.color ? "#" + r.color : undefined,
      backgroundColor: r.highlight ? "#" + r.highlight : undefined, fontFamily: r.font, fontSize: r.size ? r.size + "pt" : undefined,
    }}>{r.text}</span>)}</p>)}
    {kind === "excel" && <table><tbody>{rows.map((row, r) => <tr key={r}>{row.map((_, c) =>
      <td key={c} style={{ ...officeCss(cellStyle(sheetStyles, r, c)), background: cellStyle(sheetStyles, r, c).fill,
        border: cellStyle(sheetStyles, r, c).border ? "1px solid #94A3B8" : undefined }}>{formatCellDisplay(cellValue(rows, r, c), cellStyle(sheetStyles, r, c).format)}</td>)}</tr>)}</tbody></table>}
    {kind === "powerpoint" && slides.map((s, i) => <section key={i} className="studio-print-slide" style={{ background: s.background ?? "#F2F7F7" }}>
      <h2 style={officeCss(s.titleStyle ?? slideTitleStyle())}>{s.title}</h2><p style={officeCss(s.bodyStyle ?? slideBodyStyle())}>{s.body}</p>
      {(s.elements ?? []).map(el => <div key={el.id} style={{ ...officeCss(el.style), position: "absolute",
        left: el.x / 13.333 * 100 + "%", top: el.y / 7.5 * 100 + "%", width: el.w / 13.333 * 100 + "%",
        height: el.h / 7.5 * 100 + "%", background: el.kind === "text" ? undefined : el.fill,
        border: el.kind === "text" ? undefined : "1px solid " + el.style.color,
        borderRadius: el.kind === "ellipse" ? "50%" : undefined }}>{el.kind === "text" ? el.text : ""}</div>)}
    </section>)}
  </div>, document.body);
}

export function DocumentStudio({workspaceName,onBack,initialFile,initialDesign}: {workspaceName?:string;onBack?:()=>void;initialFile?:File|null;initialDesign?:CanvasDraft}={}) {
  const saveStudioDocument=useSaveStudioDocument();
  const me = useMe();
  const [kind, setKind] = useState<StudioKind>("word");
  const [mode, setMode] = useState<"office" | "pdf" | "author" | "canvas">(() => initialDesign ? "canvas" : initialFile?.name.toLowerCase().endsWith(".docx") ? "office" : initialFile ? "pdf" : new URLSearchParams(window.location.search).has("pdf") ? "pdf" : "canvas");
  const [createdPdf, setCreatedPdf] = useState<File | null>(initialFile?.name.toLowerCase().endsWith(".pdf")?initialFile:null);
  const [signaturePlacement, setSignaturePlacement] = useState(false);
  const pdfInput = useRef<HTMLInputElement>(null);
  const [pdfError, setPdfError] = useState("");
  const [names, setNames] = useState(defaultNames);
  const [paragraphs, setParagraphs] = useState(() => plainParagraphs(sampleWord));
  const [rows, setRows] = useState(() => sampleRows.map(r => [...r]));
  const [sheetStyles, setSheetStyles] = useState<SheetStyles>({});
  const [columnWidths, setColumnWidths] = useState<Record<number, number>>({});
  const [cell, setCell] = useState({ row: 0, col: 0 });
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [cellScope, setCellScope] = useState<"cell" | "row" | "column">("cell");
  const [slideTarget, setSlideTarget] = useState("title");
  const [wordFont, setWordFont] = useState<StudioFont>("Arial");
  const [wordSize, setWordSize] = useState(12);
  const [wordColor, setWordColor] = useState("#243B4C");
  const [wordHighlight, setWordHighlight] = useState("#FFF2A8");
  const [wordTitleStyle, setWordTitleStyle] = useState<OfficeTextStyle>(() => textStyle({ size: 26, bold: true, color: "#123047" }));
  const [slides, setSlides] = useState(() => sampleSlides.map(s => ({ ...s })));
  const [slide, setSlide] = useState(0);
  const [revision, setRevision] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [microsoftReady, setMicrosoftReady] = useState(false);
  const [officeLink, setOfficeLink] = useState<{ name: string; url: string } | null>(null);
  const [marks, setMarks] = useState({ bold: false, italic: false, underline: false });
  const editor = useRef<HTMLDivElement>(null);
  const selectionRange = useRef<Range | null>(null);
  const allowed = can(me, "document_studio.manage");

  useEffect(() => {
    if (!microsoftConfigured || !allowed) return;
    let active = true;
    prepareMicrosoft().then(() => { if (active) setMicrosoftReady(true); }).catch(() => {});
    return () => { active = false; };
  }, [allowed]);
  useEffect(() => {
    const update = () => {
      const selection = window.getSelection();
      if (!selection?.anchorNode || !editor.current?.contains(selection.anchorNode)) return;
      if (selection.rangeCount) selectionRange.current = selection.getRangeAt(0).cloneRange();
      setMarks({ bold: document.queryCommandState("bold"), italic: document.queryCommandState("italic"), underline: document.queryCommandState("underline") });
    };
    document.addEventListener("selectionchange", update);
    return () => document.removeEventListener("selectionchange", update);
  }, []);

  if (!allowed) return <p>Document Studio is available to authorized company users.</p>;

  const word = paragraphs.map(p => p.runs.map(r => r.text).join("")).join("\n");
  const makeFile = () => makeOfficeFile({ kind, name: names[kind].trim(), word, paragraphs, rows, slides, sheetStyles, columnWidths, wordTitleStyle });
  function changeKind(next: StudioKind) {
    setMode("office"); setKind(next); setMessage(""); setError(""); setConfirmReset(false); setOfficeLink(null);
  }
  async function output(save: boolean) {
    if (busy) return;
    if (!names[kind].trim()) { setError("Enter a file name first."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const file = await makeFile();
      if (save) {
        setMessage(await saveStudioDocument(file));
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement("a");
        a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage("Download prepared.");
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create the file."); }
    finally { setBusy(false); }
  }
  function openPreparedPdf(file: File, signature = false) {
    setSignaturePlacement(signature); setCreatedPdf(file); setMode("pdf");
  }
  async function officePdf(signature: boolean, snapshot?: string[][]) {
    if (busy) return;
    if (!names[kind].trim()) { setError("Enter a file name first."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const file = kind === "excel"
        ? await excelToPdf(names.excel, snapshot ?? rows, sheetStyles, columnWidths)
        : await slidesToPdf(names.powerpoint, slides);
      if (signature) openPreparedPdf(file, true);
      else { downloadPdf(file); setMessage("PDF download prepared."); }
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to create the PDF."); }
    finally { setBusy(false); }
  }
  async function openInMicrosoft() {
    if (busy || !microsoftReady) return;
    if (!names[kind].trim()) { setError("Enter a file name first."); return; }
    setBusy(true); setError(""); setMessage(""); setOfficeLink(null);
    try {
      setOfficeLink(await createMicrosoftCopy(makeFile));
      setMessage("A copy was created in your Microsoft OneDrive.");
    } catch (e) { setError(e instanceof Error ? e.message : "Microsoft file creation failed."); }
    finally { setBusy(false); }
  }
  function reset() {
    if (kind === "word") { selectionRange.current = null; setParagraphs(plainParagraphs(sampleWord)); setWordTitleStyle(textStyle({ size: 26, bold: true, color: "#123047" })); setRevision(n => n + 1); }
    if (kind === "excel") { setRows(sampleRows.map(r => [...r])); setSheetStyles({}); setColumnWidths({}); setCell({ row: 0, col: 0 }); }
    if (kind === "powerpoint") { setSlides(sampleSlides.map(s => ({ ...s }))); setSlide(0); setSlideTarget("title"); }
    setNames(n => ({ ...n, [kind]: defaultNames[kind] }));
    setConfirmReset(false); setMessage("Sample restored."); setError(""); setOfficeLink(null);
  }
  function command(cmd: string, value?: string) {
    if (!editor.current) return;
    editor.current.focus();
    const selection = window.getSelection();
    if (selection && selectionRange.current && editor.current.contains(selectionRange.current.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(selectionRange.current);
    }
    document.execCommand(cmd, false, value);
    setParagraphs(readStudioParagraphs(editor.current));
    setMarks({ bold: document.queryCommandState("bold"), italic: document.queryCommandState("italic"), underline: document.queryCommandState("underline") });
    setMessage("");
  }
  function wordStyle(style: Partial<CSSStyleDeclaration>) {
    if (!editor.current) return;
    const range = selectionRange.current?.cloneRange();
    if (!range || !editor.current.contains(range.commonAncestorContainer)) {
      setError("Select text in the Word document first."); return;
    }
    editor.current.focus();
    if (range.collapsed) {
      let node: Node | null = range.startContainer;
      if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
      const block = node instanceof Element ? node.closest("p,div,h1,h2,h3,li") : null;
      if (!block || !editor.current.contains(block)) { setError("Select text in the Word document first."); return; }
      range.selectNodeContents(block);
    }
    const selection = window.getSelection();
    if (!selection) return;
    const span = document.createElement("span");
    Object.assign(span.style, style);
    span.dataset["studioMark"] = crypto.randomUUID();
    span.appendChild(range.cloneContents());
    for (const child of span.querySelectorAll<HTMLElement>("*")) Object.assign(child.style, style);
    selection.removeAllRanges(); selection.addRange(range);
    document.execCommand("insertHTML", false, span.outerHTML);
    const inserted = editor.current.querySelector<HTMLElement>('[data-studio-mark="' + span.dataset["studioMark"] + '"]');
    if (inserted) {
      inserted.removeAttribute("data-studio-mark");
      const next = document.createRange(); next.selectNodeContents(inserted);
      selection.removeAllRanges(); selection.addRange(next); selectionRange.current = next.cloneRange();
    }
    setParagraphs(readStudioParagraphs(editor.current)); setError("");
  }
  function styleCells(patch: CellStyle) {
    setSheetStyles(old => {
      const next = { ...old };
      rows.forEach((row, r) => row.forEach((_, c) => {
        if ((cellScope === "cell" && r === cell.row && c === cell.col) ||
            (cellScope === "row" && r === cell.row) || (cellScope === "column" && c === cell.col)) {
          const key = r + ":" + c; next[key] = { ...next[key], ...patch };
        }
      }));
      return next;
    });
  }
  function updateSlide(patch: Partial<Slide>) {
    setSlides(old => old.map((s, i) => i === slide ? { ...s, ...patch } : s));
  }
  const currentSlide = slides[slide];
  const currentElement = currentSlide.elements?.find(e => e.id === slideTarget);
  const selectedSlideStyle = slideTarget === "title" ? currentSlide.titleStyle ?? slideTitleStyle()
    : slideTarget === "body" ? currentSlide.bodyStyle ?? slideBodyStyle() : currentElement?.style ?? slideBodyStyle();
  function styleSlide(patch: Partial<OfficeTextStyle>) {
    const style = { ...selectedSlideStyle, ...patch };
    if (slideTarget === "title") updateSlide({ titleStyle: style });
    else if (slideTarget === "body") updateSlide({ bodyStyle: style });
    else updateSlide({ elements: (currentSlide.elements ?? []).map(e => e.id === slideTarget ? { ...e, style } : e) });
  }
  function addElement(kind: SlideElement["kind"]) {
    const id = crypto.randomUUID();
    const element: SlideElement = { id, kind, text: kind === "text" ? "New text box" : "",
      x: 2, y: 2, w: 3, h: 1.1, fill: "#D7E8EA", style: textStyle({ size: 18 }) };
    updateSlide({ elements: [...(currentSlide.elements ?? []), element] }); setSlideTarget(id);
  }
  function updateElement(patch: Partial<SlideElement>) {
    updateSlide({ elements: (currentSlide.elements ?? []).map(e => e.id === slideTarget ? { ...e, ...patch } : e) });
  }
  function addSlide() {
    setSlides(old => [...old, { title: "New slide", body: "" }]); setSlide(slides.length); setSlideTarget("title");
  }
  function removeSlide() {
    if (slides.length < 2) return;
    setSlides(old => old.filter((_, i) => i !== slide)); setSlide(Math.max(0, slide - 1)); setSlideTarget("title");
  }

  const pdfMode = mode !== "office";
  return <StudioDraftGuard><main className="studio-shell studio-full-window">
    <header className="studio-full-header">
      <div className="studio-full-brand">
        {onBack?<button type="button" className="studio-back" onClick={()=>{if(window.confirm("Return to workspace? Save any unsaved work first."))onBack();}}><ArrowLeft size={17}/> Back to workspace</button>:<Link to="/company-documents" className="studio-back"><ArrowLeft size={17}/> Back to documents</Link>}
        <strong>{workspaceName || "Document Studio"}</strong>
      </div>
      <nav className="studio-full-tabs" aria-label="Document type">
        <button type="button" aria-pressed={pdfMode} disabled={busy} onClick={() => {
          if (!pdfMode) setMode(createdPdf || new URLSearchParams(window.location.search).has("pdf") ? "pdf" : "canvas");
        }}><FilePenLine size={18}/> PDF</button>
        {choices.map(({ id, label, icon: Icon }) => <button type="button" key={id}
          disabled={busy} aria-pressed={mode === "office" && kind === id} onClick={() => changeKind(id)}>
          <Icon size={18}/>{label}
        </button>)}
      </nav>
    </header>
    {pdfMode && <div className="studio-pdf-navigation">
      <div className="studio-pdf-subtabs" aria-label="PDF workspace">
        <button aria-pressed={mode === "canvas"} onClick={() => setMode("canvas")}>Design canvas</button>
        <button aria-pressed={mode === "pdf"} onClick={() => setMode("pdf")}>PDF document</button>
        <button aria-pressed={mode === "author"} onClick={() => setMode("author")}>Templates</button>
      </div>
      <button className="studio-open-pdf" onClick={() => pdfInput.current?.click()}><FileUp size={16}/> Open PDF</button>
    </div>}
    <input ref={pdfInput} type="file" hidden accept=".pdf,application/pdf" onChange={e => {
      const file = e.target.files?.[0]; e.target.value = "";
      if (!file) return;
      if ((!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") || file.size > 50 * 1024 * 1024) {
        setPdfError("Choose a PDF under 50 MB."); return;
      }
      setPdfError(""); openPreparedPdf(file);
    }}/>
    {pdfError && <div className="studio-pdf-error" role="alert">{pdfError}
      <button onClick={() => setPdfError("")} aria-label="Dismiss error">×</button></div>}
    <div className="studio-mode-pane" hidden={mode !== "canvas"}><PdfCanvasDesigner active={mode === "canvas"} initialDraft={initialDesign} onOpenPdf={file => openPreparedPdf(file)}/></div>
    <div className="studio-mode-pane" hidden={mode !== "author"}><PdfAuthor onOpenPdf={file => openPreparedPdf(file)}/></div>
    <div className="studio-mode-pane studio-pdf-pane" hidden={mode !== "pdf"}><PdfStudio initialFile={createdPdf} startWithSignature={signaturePlacement} onExit={() => setMode("canvas")}/></div>
    <div className="studio-mode-pane studio-word-pane" hidden={mode !== "office" || kind !== "word"}><WordRibbonStudio active={mode === "office" && kind === "word"} initialFile={initialFile?.name.toLowerCase().endsWith(".docx")?initialFile:undefined} onPreparePdf={openPreparedPdf}/></div>
    <div className="studio-mode-pane" hidden={mode !== "office" || kind !== "excel"}>
      <ExcelWorkspace rows={rows} setRows={setRows} styles={sheetStyles} setStyles={setSheetStyles}
        widths={columnWidths} setWidths={setColumnWidths} cell={cell} setCell={setCell}
        name={names.excel} setName={value => setNames(n => ({...n, excel:value}))} busy={busy}
        onPdf={snapshot => void officePdf(false, snapshot)} onSignature={snapshot => void officePdf(true, snapshot)}
        onDownload={() => void output(false)} onSave={() => void output(true)}/>
      {mode === "office" && kind === "excel" && (error || message) && <div className="studio-feedback" role="status">{error || message}</div>}
    </div>
    <div className="studio-mode-pane" hidden={mode !== "office" || kind !== "powerpoint"}>
    <div className="studio-workspace">
      <section className="studio-editor-panel" aria-label="Document editor">
        <div className="studio-toolbar">
          <div className="studio-toolbar-group">
            {kind === "word" ? <>
              <ToolButton label="Undo" onClick={() => command("undo")}><Undo2 size={17}/></ToolButton>
              <ToolButton label="Redo" onClick={() => command("redo")}><Redo2 size={17}/></ToolButton>
              <span className="studio-divider"/>
              <span className="studio-divider"/>
              <span className="studio-toolbar-label"><FileText size={17}/> Document canvas</span>
            </> : kind === "excel" ? <>
              <span className="studio-toolbar-label"><FileSpreadsheet size={17}/> Sheet 1</span>
              <span className="studio-divider"/>
              <button className="studio-text-button" disabled={rows.length >= 100} onClick={() => setRows(old => [...old, old[0].map(() => "")])}><Plus size={16}/> Row</button>
              <button className="studio-text-button" disabled={rows[0].length >= 26} onClick={() => setRows(old => old.map(r => [...r, ""]))}><Plus size={16}/> Column</button>
            </> : <>
              <button type="button" className="studio-save-pdf" disabled={busy} onClick={() => void officePdf(false)}><FileDown size={17}/> Save as PDF</button>
              <button type="button" className="studio-text-button" disabled={busy} onClick={() => void officePdf(true)}><PenLine size={16}/> Signature field</button>
              <span className="studio-toolbar-label"><Presentation size={17}/> Slides</span>
              <span className="studio-divider"/>
              <button className="studio-text-button" onClick={addSlide}><Plus size={16}/> Add slide</button>
              <button className="studio-text-button" disabled={slides.length < 2} onClick={removeSlide}><Trash2 size={16}/> Remove</button>
            </>}
          </div>
        </div>
        <div className="studio-canvas">
          <div className={"studio-paper " + (kind === "excel" ? "studio-paper-sheet" : kind === "powerpoint" ? "studio-paper-slide" : "")} style={{ zoom: zoom / 100 }}>
            <div hidden={kind !== "word"}>
              <h2 className="studio-paper-title" style={officeCss(wordTitleStyle)}>{names.word || "Untitled"}</h2>
              <WordCanvas editor={editor} revision={revision} onChange={setParagraphs}/>
            </div>
            {kind === "excel" && <div className="studio-grid-scroll">
              <table className="studio-grid"><colgroup>{rows[0].map((_, c) => <col key={c} style={{ width: (columnWidths[c] ?? 23) * 8 + "px" }}/>)}</colgroup><thead><tr><th>#</th>{rows[0].map((_, c) => <th key={c}>{columnName(c)}</th>)}</tr></thead>
                <tbody>{rows.map((row, r) => <tr key={r}><th>{r + 1}</th>{row.map((value, c) => {
                  const style = cellStyle(sheetStyles, r, c);
                  return <td key={c} className={cell.row === r && cell.col === c ? "office-cell-selected" : ""}
                    style={{ ...officeCss(style), background: style.fill, border: style.border ? "1px solid #94A3B8" : undefined }}>
                  <input aria-label={columnName(c) + (r + 1)}
                    value={editingCell === r + ":" + c ? value : formatCellDisplay(cellValue(rows, r, c), style.format)}
                    style={{ ...officeCss(style), background: "transparent" }}
                    onFocus={() => { setCell({ row: r, col: c }); setEditingCell(r + ":" + c); }} onBlur={() => setEditingCell(null)}
                    onChange={e => setRows(old => old.map((line, ri) =>
                    ri === r ? line.map((v, ci) => ci === c ? e.target.value : v) : line))}/>
                  {value.startsWith("=") && editingCell === r + ":" + c && <small>{cellValue(rows, r, c)}</small>}
                </td>})}</tr>)}</tbody></table>
            </div>}
            {kind === "powerpoint" && <StudioSlideCanvas slide={currentSlide} selected={slideTarget}
              onSelect={setSlideTarget} onChange={updateSlide}/>}
          </div>
        </div>
        <div className="studio-statusbar">
          <span>{kind === "word" ? "Document canvas" : kind === "excel" ? rows.length + " rows" : "Slide " + (slide + 1) + " / " + slides.length}</span>
          <div className="studio-zoom">
            {kind === "powerpoint" && <>
              <ToolButton label="Previous slide" onClick={() => setSlide(i => Math.max(0, i - 1))}><ChevronLeft size={16}/></ToolButton>
              <ToolButton label="Next slide" onClick={() => setSlide(i => Math.min(slides.length - 1, i + 1))}><ChevronRight size={16}/></ToolButton>
            </>}
            <ToolButton label="Zoom out" onClick={() => setZoom(z => Math.max(60, z - 10))}><Minus size={15}/></ToolButton>
            <button className="studio-zoom-value" title="Reset zoom" onClick={() => setZoom(100)}>{zoom}%</button>
            <ToolButton label="Zoom in" onClick={() => setZoom(z => Math.min(130, z + 10))}><Plus size={15}/></ToolButton>
          </div>
        </div>
      </section>
      <StudioFloatingTools title="Document tools" icon={<SlidersHorizontal size={18}/>}>
        <div className="studio-tool-section">
          <h3><Type size={16}/> File details</h3>
          <label className="studio-field">File name
            <Input value={names[kind]} maxLength={100} onChange={e => setNames(n => ({ ...n, [kind]: e.target.value }))}/>
          </label>
          <p className="studio-hint">Format · .{formats[kind].extension}</p>
        </div>
        {kind === "word" && <div className="studio-tool-section">
          <h3><Type size={16}/> Document title</h3>
          <OfficeStyleTools style={wordTitleStyle} onChange={patch => setWordTitleStyle(old => ({ ...old, ...patch }))}/>
        </div>}
        {kind === "word" && <div className="studio-tool-section">
          <h3><Type size={16}/> Text formatting</h3>
          <div className="studio-format-tools">
              <select aria-label="Paragraph style" defaultValue="p" onMouseDown={e => e.stopPropagation()}
                onChange={e => { command("formatBlock", e.target.value); e.target.value = "p"; }}>
                <option value="p">Normal text</option><option value="h1">Heading 1</option><option value="h2">Heading 2</option>
              </select>
              <span className="studio-divider"/>
              <ToolButton label="Bold" active={marks.bold} onClick={() => command("bold")}><Bold size={17}/></ToolButton>
              <ToolButton label="Italic" active={marks.italic} onClick={() => command("italic")}><Italic size={17}/></ToolButton>
              <ToolButton label="Underline" active={marks.underline} onClick={() => command("underline")}><Underline size={17}/></ToolButton>
              <span className="studio-divider"/>
              <ToolButton label="Align left" onClick={() => command("justifyLeft")}><AlignLeft size={17}/></ToolButton>
              <ToolButton label="Align center" onClick={() => command("justifyCenter")}><AlignCenter size={17}/></ToolButton>
              <ToolButton label="Align right" onClick={() => command("justifyRight")}><AlignRight size={17}/></ToolButton>
              <ToolButton label="Bulleted list" onClick={() => command("insertUnorderedList")}><List size={17}/></ToolButton>
              <ToolButton label="Numbered list" onClick={() => command("insertOrderedList")}><ListOrdered size={17}/></ToolButton>
          </div>
          <div className="office-style-tools">
            <label className="studio-field">Font family<select className="author-select" value={wordFont} onChange={e => {
              const font = e.target.value as StudioFont; setWordFont(font); wordStyle({ fontFamily: font });
            }}>{studioFonts.map(f => <option key={f}>{f}</option>)}</select></label>
            <label className="studio-field">Font size (pt)<input className="office-number" type="number" min={6} max={96} value={wordSize}
              onChange={e => setWordSize(Number(e.target.value))} onBlur={() => {
                const size = Math.max(6, Math.min(96, wordSize || 12)); setWordSize(size); wordStyle({ fontSize: size + "pt" });
              }}/></label>
            <label className="author-color">Font color<input type="color" value={wordColor} onChange={e => {
              setWordColor(e.target.value); wordStyle({ color: e.target.value });
            }}/></label>
            <label className="author-color">Highlight color<input type="color" value={wordHighlight} onChange={e => setWordHighlight(e.target.value)}/></label>
            <button className="studio-text-button" onClick={() => wordStyle({ backgroundColor: wordHighlight })}>Apply highlight</button>
          </div>
          <p className="studio-hint">Select text or place the cursor in a paragraph to format it.</p>
        </div>}
        {kind === "excel" && <div className="studio-tool-section">
          <h3><FileSpreadsheet size={16}/> Cell formatting</h3>
          <p className="studio-hint">Selected {columnName(cell.col)}{cell.row + 1}</p>
          <label className="studio-field">Apply to<select className="author-select" value={cellScope}
            onChange={e => setCellScope(e.target.value as typeof cellScope)}>
            <option value="cell">Cell</option><option value="row">Entire row</option><option value="column">Entire column</option>
          </select></label>
          <OfficeStyleTools style={{ ...textStyle(), ...cellStyle(sheetStyles, cell.row, cell.col) } as OfficeTextStyle} onChange={styleCells}/>
          <label className="author-color">Cell fill<input type="color" value={cellStyle(sheetStyles, cell.row, cell.col).fill}
            onChange={e => styleCells({ fill: e.target.value })}/></label>
          <label className="author-color">Cell border<input type="checkbox" checked={!!cellStyle(sheetStyles, cell.row, cell.col).border}
            onChange={e => styleCells({ border: e.target.checked })}/></label>
          <label className="studio-field">Number format<select className="author-select" value={cellStyle(sheetStyles, cell.row, cell.col).format}
            onChange={e => styleCells({ format: e.target.value })}>
            <option value="General">General</option><option value="0">Integer</option><option value="0.00">Decimal</option>
            <option value="$#,##0.00">Currency ($)</option><option value="0.00%">Percentage</option>
          </select></label>
          <label className="studio-field">Column width<input className="office-number" type="number" min={8} max={60}
            value={columnWidths[cell.col] ?? 23} onChange={e => setColumnWidths(old => ({ ...old, [cell.col]: Math.max(8, Math.min(60, Number(e.target.value) || 8)) }))}/></label>
        </div>}
        {kind === "powerpoint" && <>
          <div className="studio-tool-section">
            <h3><Presentation size={16}/> Slides</h3>
            <div className="studio-slide-list">{slides.map((s, i) => <button key={i} type="button" aria-pressed={slide === i}
              onClick={() => { setSlide(i); setSlideTarget("title"); }}><span>{i + 1}</span>{s.title || "Untitled slide"}</button>)}</div>
            <label className="author-color">Slide background<input type="color" value={currentSlide.background ?? "#F2F7F7"}
              onChange={e => updateSlide({ background: e.target.value })}/></label>
          </div>
          <div className="studio-tool-section">
            <h3><Type size={16}/> Slide objects</h3>
            <label className="studio-field">Selected object<select className="author-select" value={slideTarget} onChange={e => setSlideTarget(e.target.value)}>
              <option value="title">Heading</option><option value="body">Body text</option>
              {(currentSlide.elements ?? []).map((el, i) => <option key={el.id} value={el.id}>{el.kind} {i + 1}</option>)}
            </select></label>
            <button className="studio-text-button" onClick={() => addElement("text")}><Plus size={16}/> Text box</button>
            <button className="studio-text-button" onClick={() => addElement("rectangle")}><Plus size={16}/> Rectangle</button>
            <button className="studio-text-button" onClick={() => addElement("ellipse")}><Plus size={16}/> Circle</button>
            {currentElement && <>
              {currentElement.kind !== "text" && <label className="author-color">Shape fill<input type="color" value={currentElement.fill}
                onChange={e => updateElement({ fill: e.target.value })}/></label>}
              {(["x", "y", "w", "h"] as const).map(k => <label className="studio-field" key={k}>{{ x: "X", y: "Y", w: "Width", h: "Height" }[k]} (in)
                <input className="office-number" type="number" step=".1" value={Math.round(currentElement[k] * 10) / 10} onChange={e => {
                  const n = Number(e.target.value) || 0;
                  const max = k === "x" ? 13.333 - currentElement.w : k === "y" ? 7.5 - currentElement.h :
                    k === "w" ? 13.333 - currentElement.x : 7.5 - currentElement.y;
                  updateElement({ [k]: Math.min(max, Math.max(k === "x" || k === "y" ? 0 : .2, n)) });
                }}/></label>)}
              <button className="studio-text-button" onClick={() => {
                updateSlide({ elements: (currentSlide.elements ?? []).filter(e => e.id !== slideTarget) }); setSlideTarget("title");
              }}><Trash2 size={16}/> Remove object</button>
            </>}
            {(!currentElement || currentElement.kind === "text") && <OfficeStyleTools style={selectedSlideStyle} onChange={styleSlide}/>}
            <p className="studio-hint">Click text to edit. Drag the grip on an added object to move it.</p>
          </div>
        </>}
        <div className="studio-tool-section">
          <h3><Save size={16}/> Export and save</h3>
          <Button className="studio-primary-action" disabled={busy} onClick={() => void output(false)}><Download size={16}/> Download file</Button>
          <Button variant="outline" className="studio-secondary-action" disabled={busy} onClick={() => void output(true)}><FolderDown size={16}/> Save to workspace</Button>
          <Button variant="outline" className="studio-secondary-action" onClick={() => window.print()}><Printer size={16}/> Print</Button>
          <p className="studio-hint">Use Save as PDF to download a PDF or Signature field to prepare it for signing.</p>
        </div>
        <div className="studio-tool-section">
          <h3><RotateCcw size={16}/> Sample</h3>
          {confirmReset ? <div className="studio-confirm">
            <p>Replace your current edits for this file type?</p>
            <Button size="sm" variant="destructive" onClick={reset}>Replace</Button>
            <Button size="sm" variant="outline" onClick={() => setConfirmReset(false)}>Cancel</Button>
          </div> : <Button variant="outline" className="studio-secondary-action" onClick={() => setConfirmReset(true)}>Restore sample</Button>}
        </div>
        <details className="studio-tool-section">
          <summary>Microsoft 365 connection</summary>
          <p className="studio-hint">Optional. Business OneDrive requires an eligible Microsoft license.</p>
          <Button variant="outline" className="studio-secondary-action" disabled={busy || !microsoftReady} onClick={() => void openInMicrosoft()}>
            Create Microsoft copy <ExternalLink size={15}/>
          </Button>
          {!microsoftConfigured && <p className="studio-hint">Microsoft connection is not configured.</p>}
          {officeLink && <a className="studio-office-link" href={officeLink.url} target="_blank" rel="noopener noreferrer">Open in Microsoft 365 <ExternalLink size={14}/></a>}
        </details>
        <div className="studio-feedback" aria-live="polite">
          {busy && <p>Preparing file…</p>}
          {message && <p className="studio-success">{message}</p>}
          {error && <p role="alert" className="studio-error">{error}</p>}
        </div>
        <p className="studio-hint studio-footnote">Edits stay in this session until you download or save a copy.</p>
      </StudioFloatingTools>
    </div>
    </div>
    {mode === "office" && kind !== "word" && <PrintContent kind={kind} name={names[kind]} paragraphs={paragraphs} rows={rows} slides={slides}
      sheetStyles={sheetStyles} wordTitleStyle={wordTitleStyle}/>}
  </main></StudioDraftGuard>;
}
