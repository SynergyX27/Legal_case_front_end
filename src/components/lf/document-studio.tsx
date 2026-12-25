import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter, AlignLeft, AlignRight, ArrowLeft, Bold, ChevronLeft, ChevronRight,
  Download, ExternalLink, FileSpreadsheet, FileText, FolderDown, Italic, List,
  Minus, Plus, Presentation, Printer, RotateCcw, Type, Underline, Undo2, Redo2,
  SlidersHorizontal, Save, Trash2, FileUp, FilePenLine,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { createMicrosoftCopy, microsoftConfigured, prepareMicrosoft } from "@/lib/microsoft-studio";
import { can } from "@/lib/access";
import { useMe } from "@/lib/store";
import { cellValue, columnName, formats, makeOfficeFile, sampleWord, sampleRows, sampleSlides, type StudioKind } from "@/lib/document-studio";
import { plainParagraphs, readStudioParagraphs, type StudioParagraph } from "@/lib/studio-rich-text";
import "./document-studio.css";
import { PdfStudio } from "./pdf-studio";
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

function PrintContent({ kind, name, paragraphs, rows, slides }: {
  kind: StudioKind; name: string; paragraphs: StudioParagraph[]; rows: string[][]; slides: typeof sampleSlides;
}) {
  return createPortal(<div className="studio-print">
    <h1>{name}</h1>
    {kind === "word" && paragraphs.map((p, i) => <p key={i} style={{
      textAlign: p.alignment, fontSize: p.heading === 1 ? "1.5em" : p.heading === 2 ? "1.2em" : undefined,
      fontWeight: p.heading ? 700 : undefined,
    }}>{p.bullet && "• "}{p.runs.map((r, j) => <span key={j} style={{
      fontWeight: r.bold ? 700 : undefined, fontStyle: r.italic ? "italic" : undefined,
      textDecoration: r.underline ? "underline" : undefined,
    }}>{r.text}</span>)}</p>)}
    {kind === "excel" && <table><tbody>{rows.map((row, r) => <tr key={r}>{row.map((_, c) =>
      <td key={c}>{cellValue(rows, r, c)}</td>)}</tr>)}</tbody></table>}
    {kind === "powerpoint" && slides.map((s, i) => <section key={i} className="studio-print-slide"><h2>{s.title}</h2><p>{s.body}</p></section>)}
  </div>, document.body);
}

export function DocumentStudio() {
  const me = useMe();
  const [kind, setKind] = useState<StudioKind>("word");
  const [mode, setMode] = useState<"office" | "pdf" | "author" | "canvas">(() => new URLSearchParams(window.location.search).has("pdf") ? "pdf" : "office");
  const [createdPdf, setCreatedPdf] = useState<File | null>(null);
  const [names, setNames] = useState(defaultNames);
  const [paragraphs, setParagraphs] = useState(() => plainParagraphs(sampleWord));
  const [rows, setRows] = useState(() => sampleRows.map(r => [...r]));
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
  const allowed = me?.role === "owner" && can(me, "company.manage");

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

  if (!allowed) return <p>Document Studio is available to authorized office owners.</p>;

  const word = paragraphs.map(p => p.runs.map(r => r.text).join("")).join("\n");
  const makeFile = () => makeOfficeFile({ kind, name: names[kind].trim(), word, paragraphs, rows, slides });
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
        const form = new FormData();
        form.append("file", file);
        await api("/company-files", { method: "POST", body: form });
        setMessage("Saved to Company documents in Unfiled.");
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
    if (kind === "word") { selectionRange.current = null; setParagraphs(plainParagraphs(sampleWord)); setRevision(n => n + 1); }
    if (kind === "excel") setRows(sampleRows.map(r => [...r]));
    if (kind === "powerpoint") { setSlides(sampleSlides.map(s => ({ ...s }))); setSlide(0); }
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
  function updateSlide(field: "title" | "body", value: string) {
    setSlides(old => old.map((s, i) => i === slide ? { ...s, [field]: value } : s));
  }
  function addSlide() {
    setSlides(old => [...old, { title: "New slide", body: "" }]); setSlide(slides.length);
  }
  function removeSlide() {
    if (slides.length < 2) return;
    setSlides(old => old.filter((_, i) => i !== slide)); setSlide(Math.max(0, slide - 1));
  }

  return <main className="studio-shell">
    <div className="studio-heading">
      <div>
        <Link to="/company-documents" className="studio-back"><ArrowLeft size={15}/> Company documents</Link>
        <h1>Document Studio</h1>
        <p>Create and prepare documents in your workspace.</p>
      </div>
      <div className="studio-type-switch" aria-label="File type">
        {choices.map(({ id, label, icon: Icon, color }) => <button type="button" key={id}
          disabled={busy} aria-pressed={mode === "office" && kind === id} onClick={() => changeKind(id)}>
          <Icon size={18} color={color}/>{label}
        </button>)}
        <button type="button" aria-pressed={mode === "canvas"} disabled={busy} onClick={() => setMode("canvas")}>
          <FilePenLine size={18} color="#087f83"/> Create PDF
        </button>
        <button type="button" aria-pressed={mode === "author"} disabled={busy} onClick={() => setMode("author")}>
          Proposal templates
        </button>
        <button type="button" aria-pressed={mode === "pdf"} disabled={busy} onClick={() => setMode("pdf")}>
          <FileUp size={18} color="#c34d48"/> PDF editor
        </button>
      </div>
    </div>
    <div hidden={mode !== "canvas"}><PdfCanvasDesigner active={mode === "canvas"} onOpenPdf={file => { setCreatedPdf(file); setMode("pdf"); }}/></div>
    <div hidden={mode !== "author"}><PdfAuthor onOpenPdf={file => { setCreatedPdf(file); setMode("pdf"); }}/></div>
    <div hidden={mode !== "pdf"}><PdfStudio initialFile={createdPdf}/></div>
    <div hidden={mode !== "office"}>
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
              <h2 className="studio-paper-title">{names.word || "Untitled"}</h2>
              <WordCanvas editor={editor} revision={revision} onChange={setParagraphs}/>
            </div>
            {kind === "excel" && <div className="studio-grid-scroll">
              <table className="studio-grid"><thead><tr><th>#</th>{rows[0].map((_, c) => <th key={c}>{columnName(c)}</th>)}</tr></thead>
                <tbody>{rows.map((row, r) => <tr key={r}><th>{r + 1}</th>{row.map((value, c) => <td key={c}>
                  <input aria-label={columnName(c) + (r + 1)} value={value} onChange={e => setRows(old => old.map((line, ri) =>
                    ri === r ? line.map((v, ci) => ci === c ? e.target.value : v) : line))}/>
                  {value.startsWith("=") && <small>{cellValue(rows, r, c)}</small>}
                </td>)}</tr>)}</tbody></table>
            </div>}
            {kind === "powerpoint" && <div className="studio-slide-editor">
              <span>Slide {slide + 1} of {slides.length}</span>
              <Input aria-label="Slide title" value={slides[slide].title} onChange={e => updateSlide("title", e.target.value)}/>
              <Textarea aria-label="Slide content" value={slides[slide].body} onChange={e => updateSlide("body", e.target.value)}/>
            </div>}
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
      <aside className="studio-tools" aria-label="Document tools">
        <div className="studio-tools-heading"><SlidersHorizontal size={19}/><h2>Tools</h2></div>
        <div className="studio-tool-section">
          <h3><Type size={16}/> File details</h3>
          <label className="studio-field">File name
            <Input value={names[kind]} maxLength={100} onChange={e => setNames(n => ({ ...n, [kind]: e.target.value }))}/>
          </label>
          <p className="studio-hint">Format · .{formats[kind].extension}</p>
        </div>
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
          </div>
          <p className="studio-hint">Select text on the page to format it.</p>
        </div>}
        {kind === "powerpoint" && <div className="studio-tool-section">
          <h3><Presentation size={16}/> Slides</h3>
          <div className="studio-slide-list">
            {slides.map((s, i) => <button key={i} type="button" aria-pressed={slide === i} onClick={() => setSlide(i)}>
              <span>{i + 1}</span>{s.title || "Untitled slide"}
            </button>)}
          </div>
        </div>}
        <div className="studio-tool-section">
          <h3><Save size={16}/> Export and save</h3>
          <Button className="studio-primary-action" disabled={busy} onClick={() => void output(false)}><Download size={16}/> Download file</Button>
          <Button variant="outline" className="studio-secondary-action" disabled={busy} onClick={() => void output(true)}><FolderDown size={16}/> Save to company files</Button>
          <Button variant="outline" className="studio-secondary-action" onClick={() => window.print()}><Printer size={16}/> Print / Save as PDF</Button>
          <p className="studio-hint">Use your browser’s print dialog to save a PDF.</p>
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
      </aside>
    </div>
    </div>
    {mode === "office" && <PrintContent kind={kind} name={names[kind]} paragraphs={paragraphs} rows={rows} slides={slides}/>}
  </main>;
}
