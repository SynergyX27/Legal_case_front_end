import { StudioFloatingTools } from "./studio-floating-tools";
import { useEffect, useMemo, useRef, useState } from "react";
import { useBlocker } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Download, FilePenLine, FolderDown, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import {
  authorMeasure, blockLabels, layoutDraft, loadAuthorFonts, makeAuthorPdf, makeBlock, makeDraft, PAGE_H, PAGE_W,
  type AuthorDraft, type AuthorPage, type BlockKind, type FontBytes, type Measure, type Template,
} from "@/lib/pdf-author";
import "./pdf-author.css";

const templates: { id: Template; label: string }[] = [
  { id: "proposal", label: "Project proposal" }, { id: "agreement", label: "Service agreement" }, { id: "blank", label: "Blank document" },
];

function PagePreview({ page, selected, onSelect }: { page: AuthorPage; selected: string; onSelect: (id: string) => void }) {
  return <svg className="author-page" viewBox={`0 0 ${PAGE_W} ${PAGE_H}`} aria-label="Live PDF page preview">
    <rect width={PAGE_W} height={PAGE_H} fill="white"/>
    <g pointerEvents="none">
      {page.ops.map((op, i) => op.type === "text"
        ? <text key={i} x={op.x} y={op.y} fontSize={op.size} fontWeight={op.bold ? 700 : 400} fill={op.color}>{op.text}</text>
        : op.type === "rect" ? <rect key={i} x={op.x} y={op.y} width={op.w} height={op.h} fill={op.color} stroke={op.stroke} strokeWidth={op.stroke ? 1 : 0}/>
          : <circle key={i} cx={op.x} cy={op.y} r={op.r} fill={op.color}/>)}
    </g>
    {page.hits.map((hit, i) => <rect key={i} x={hit.x} y={hit.y} width={hit.w} height={hit.h}
      className={"author-hit " + (selected === hit.id ? "selected" : "")}
      role="button" tabIndex={0} aria-label={"Edit " + hit.id}
      onClick={() => onSelect(hit.id)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(hit.id); } }}/>)}
  </svg>;
}

export function PdfAuthor({ onOpenPdf }: { onOpenPdf: (file: File) => void }) {
  const [draft, setDraft] = useState<AuthorDraft>(() => makeDraft("proposal"));
  const [template, setTemplate] = useState<Template>("proposal");
  const [selected, setSelected] = useState("title");
  const [fontBytes, setFontBytes] = useState<FontBytes | null>(null);
  const [measure, setMeasure] = useState<Measure | null>(null);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [addKind, setAddKind] = useState<BlockKind>("heading");
  useEffect(() => {
    let active = true;
    loadAuthorFonts().then(async bytes => ({ bytes, measure: await authorMeasure(bytes) }))
      .then(({ bytes, measure }) => { if (active) { setFontBytes(bytes); setMeasure(() => measure); } })
      .catch(() => { if (active) setError("Document fonts could not be loaded. Refresh the page to try again."); });
    return () => { active = false; };
  }, []);
  useEffect(() => { dirtyRef.current = dirty; }, [dirty]);
  useBlocker({
    shouldBlockFn: () => dirtyRef.current && !window.confirm("Leave Document Studio and discard unsaved PDF authoring changes?"),
    enableBeforeUnload: () => dirtyRef.current,
  });
  const layout = useMemo(() => measure ? layoutDraft(draft, measure) : null, [draft, measure]);
  const blockIndex = draft.blocks.findIndex(b => b.id === selected);
  const block = draft.blocks[blockIndex];
  function update(next: (old: AuthorDraft) => AuthorDraft) {
    setDraft(next); setDirty(true); setMessage(""); setError("");
  }
  function updateBlock(patch: Partial<AuthorDraft["blocks"][number]>) {
    update(old => ({ ...old, blocks: old.blocks.map(b => b.id === selected ? { ...b, ...patch } : b) }));
  }
  function addBlock() {
    const next = makeBlock(addKind);
    update(old => {
      const blocks = [...old.blocks];
      blocks.splice(blockIndex < 0 ? blocks.length : blockIndex + 1, 0, next);
      return { ...old, blocks };
    });
    setSelected(next.id);
  }
  function move(direction: number) {
    if (blockIndex < 0 || blockIndex + direction < 0 || blockIndex + direction >= draft.blocks.length) return;
    update(old => {
      const blocks = [...old.blocks];
      [blocks[blockIndex], blocks[blockIndex + direction]] = [blocks[blockIndex + direction], blocks[blockIndex]];
      return { ...old, blocks };
    });
  }
  function remove() {
    if (!block) return;
    update(old => ({ ...old, blocks: old.blocks.filter(b => b.id !== selected) }));
    setSelected("title");
  }
  function changeTemplate(next: Template) {
    if (dirty && !window.confirm("Replace the current PDF draft with this template?")) return;
    setDraft(makeDraft(next)); setTemplate(next); setSelected("title"); setDirty(true); setMessage(""); setError("");
  }
  async function output(action: "download" | "save" | "edit") {
    if (!fontBytes || busy) return;
    if (!draft.title.trim()) { setError("Enter a document title first."); return; }
    if (action === "edit" && !window.confirm("Open a PDF copy in the PDF editor? Any unsaved PDF editor changes may be replaced.")) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const data = await makeAuthorPdf(draft, fontBytes);
      const name = draft.title.trim().replace(/[\\/:*?"<>|]/g, "_").slice(0, 150) + ".pdf";
      const file = new File([new Uint8Array(data)], name, { type: "application/pdf" });
      if (action === "save") {
        const form = new FormData(); form.append("file", file);
        await api("/company-files", { method: "POST", body: form });
        setMessage("PDF saved to Company documents in Unfiled.");
      } else if (action === "download") {
        const url = URL.createObjectURL(file);
        const a = document.createElement("a"); a.href = url; a.download = name; a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage("PDF download prepared.");
      } else {
        onOpenPdf(file); setMessage("A PDF copy was sent to the PDF editor. Your authoring draft remains here.");
      }
      if (action !== "edit") setDirty(false);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to generate the PDF."); }
    finally { setBusy(false); }
  }
  return <div className="studio-workspace author-workspace">
    <section className="studio-editor-panel">
      <div className="studio-toolbar">
        <span className="studio-toolbar-label"><FilePenLine size={17}/> Create PDF</span>
        <span className="studio-hint">Select text or a section on the page to edit it.</span>
      </div>
      <div className="studio-canvas author-canvas">
        {layout ? layout.pages.map((page, i) => <div className="author-page-wrap" key={i}>
          <PagePreview page={page} selected={selected} onSelect={setSelected}/>
          <span>Page {i + 1} of {layout.pages.length}</span>
        </div>) : <p>Loading document preview…</p>}
      </div>
    </section>
    <StudioFloatingTools title="Document tools" icon={<FilePenLine size={18}/>} className="author-tools">
      <div className="studio-tool-section">
        <h3>Template</h3>
        <select className="author-select" value={template} onChange={e => changeTemplate(e.target.value as Template)}>
          {templates.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <Button variant="outline" className="studio-secondary-action" onClick={() => changeTemplate(template)}><RotateCcw size={15}/> Restore template</Button>
      </div>
      <div className="studio-tool-section">
        <h3>Page content</h3>
        <div className="author-section-list">
          {[["branding", "Header and colors"], ["title", "Document title"], ["intro", "Introduction"],
            ...draft.blocks.map((b, i) => [b.id, `${i + 1}. ${b.title || blockLabels[b.kind]}`])].map(([id, label]) =>
            <button key={id} type="button" aria-pressed={selected === id} onClick={() => setSelected(id)}>{label}</button>)}
        </div>
      </div>
      <div className="studio-tool-section">
        <h3>Edit selection</h3>
        {selected === "branding" && <>
          <label className="studio-field">Company name<Input maxLength={60} value={draft.brand} onChange={e => update(d => ({ ...d, brand: e.target.value }))}/></label>
          <label className="studio-field">Document category<Input maxLength={60} value={draft.category} onChange={e => update(d => ({ ...d, category: e.target.value }))}/></label>
          <label className="studio-field">Section label<Input maxLength={60} value={draft.eyebrow} onChange={e => update(d => ({ ...d, eyebrow: e.target.value }))}/></label>
          {(["headerColor", "accent"] as const).map(key => <label className="author-color" key={key}>
            {key === "headerColor" ? "Header color" : "Accent color"}
            <input type="color" value={draft[key]} onChange={e => update(d => ({ ...d, [key]: e.target.value }))}/>
          </label>)}
        </>}
        {selected === "title" && <label className="studio-field">Document title<Input maxLength={160} value={draft.title} onChange={e => update(d => ({ ...d, title: e.target.value }))}/></label>}
        {selected === "intro" && <label className="studio-field">Introduction<Textarea maxLength={3000} value={draft.intro} onChange={e => update(d => ({ ...d, intro: e.target.value }))}/></label>}
        {block && <>
          <p className="studio-hint">{blockLabels[block.kind]}</p>
          {block.kind !== "paragraph" && <label className="studio-field">Title<Input maxLength={160} value={block.title} onChange={e => updateBlock({ title: e.target.value })}/></label>}
          {block.kind !== "heading" && <label className="studio-field">{block.kind === "signature" ? "Caption" : "Text"}<Textarea maxLength={12000} value={block.body} onChange={e => updateBlock({ body: e.target.value })}/></label>}
          <div className="author-actions">
            <button disabled={blockIndex <= 0} onClick={() => move(-1)} title="Move up"><ArrowUp size={16}/></button>
            <button disabled={blockIndex >= draft.blocks.length - 1} onClick={() => move(1)} title="Move down"><ArrowDown size={16}/></button>
            <button onClick={remove}><Trash2 size={16}/> Remove</button>
          </div>
        </>}
      </div>
      <div className="studio-tool-section">
        <h3>Add content</h3>
        <select className="author-select" value={addKind} onChange={e => setAddKind(e.target.value as BlockKind)}>
          {(Object.keys(blockLabels) as BlockKind[]).map(k => <option key={k} value={k}>{blockLabels[k]}</option>)}
        </select>
        <Button variant="outline" className="studio-secondary-action" disabled={draft.blocks.length >= 100} onClick={addBlock}><Plus size={16}/> Add to document</Button>
      </div>
      <div className="studio-tool-section">
        <h3>Export PDF</h3>
        <Button disabled={busy || !fontBytes} onClick={() => void output("download")}><Download size={16}/> Download PDF</Button>
        <Button variant="outline" className="studio-secondary-action" disabled={busy || !fontBytes} onClick={() => void output("save")}><FolderDown size={16}/> Save to company files</Button>
        <Button variant="outline" className="studio-secondary-action" disabled={busy || !fontBytes} onClick={() => void output("edit")}><FilePenLine size={16}/> Open in PDF editor</Button>
        <p className="studio-hint">Signature boxes become unsigned PDF fields. Save or download a copy to keep your work.</p>
        <div aria-live="polite">{busy && <p>Preparing PDF…</p>}{message && <p className="studio-success">{message}</p>}{error && <p role="alert" className="studio-error">{error}</p>}</div>
      </div>
    </StudioFloatingTools>
  </div>;
}
