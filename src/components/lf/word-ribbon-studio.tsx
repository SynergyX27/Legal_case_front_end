import type {AutomationTemplate} from "./document-automation";
import { useSaveStudioDocument } from "./studio-workspace-context";
import { wordToPdf, downloadPdf } from "@/lib/office-pdf";
import { PenLine, Braces } from "lucide-react";
import { WordPlaceholderPicker, placeholderCodes, placeholderToken, type PlaceholderCatalog, type PlaceholderChoice } from "./word-placeholder-picker";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlignLeft, AlignCenter, AlignRight, Bold, Italic, Underline, Strikethrough, List, ListOrdered,
  Undo2, Redo2, Highlighter, Type, Link as LinkIcon, Table, ImagePlus, FilePlus, FileDown, FolderOpen,
  Save, Printer, Search, Replace, PanelLeft, ZoomIn, ZoomOut, FileText, Scissors, Copy, HelpCircle,
  BookOpen, LayoutGrid, Check, FileUp, Subscript, Superscript, AlignJustify, IndentIncrease, IndentDecrease, RemoveFormatting } from "lucide-react";
import { studioFonts } from "@/lib/studio-rich-text";
import { defaultWordLayout, readWordBlocks, sanitizeWordHtml, wordPageSize, type WordLayout } from "@/lib/studio-word-blocks";
import { makeOfficeFile, sampleRows, sampleSlides, sampleWord } from "@/lib/document-studio";
import { api } from "@/lib/api";

type Tab = "File" | "Home" | "Insert" | "Layout" | "References" | "Review" | "View" | "Help";
const tabs: Tab[] = ["File", "Home", "Insert", "Layout", "References", "Review", "View", "Help"];

function Tool({ label, children, action, active, disabled }: {
  label: string; children: ReactNode; action: () => void; active?: boolean; disabled?: boolean;
}) {
  return <button type="button" className={"word-tool" + (active ? " selected" : "")} title={label}
    aria-label={label} aria-pressed={active} disabled={disabled}
    onMouseDown={e => e.preventDefault()} onClick={action}>{children}</button>;
}
function Group({ label, children }: { label: string; children: ReactNode }) {
  return <div className="word-ribbon-group"><div className="word-group-controls">{children}</div><span>{label}</span></div>;
}
export function WordRibbonStudio({ active, onPreparePdf,initialFile,automationTemplate,onAutomationSaved,placeholderCatalog }: { active: boolean; onPreparePdf: (file:File, signature:boolean)=>void;initialFile?:File;automationTemplate?:AutomationTemplate;onAutomationSaved?:()=>void;placeholderCatalog?:PlaceholderCatalog }) {
  const editor = useRef<HTMLDivElement>(null);
  const selection = useRef<Range | null>(null);
  const placeholderRange = useRef<Range | null>(null);
  const pendingPlaceholder = useRef<PlaceholderChoice | null>(null);
  const [placeholderOpen,setPlaceholderOpen]=useState(false);
  const [usedPlaceholderCodes,setUsedPlaceholderCodes]=useState<string[]>([]);
  const [mappings,setMappings]=useState<Record<string,string>>(()=>({...automationTemplate?.mappings}));
  const docInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const saveStudioDocument=useSaveStudioDocument();
  const [tab, setTab] = useState<Tab>("Home");
  const [name, setName] = useState(automationTemplate?.name|| (onAutomationSaved?"Untitled template":"Crew service agreement"));
  const [layout, setLayout] = useState<WordLayout>(automationTemplate?.layout||defaultWordLayout);
  const [zoom, setZoom] = useState(100);
  const [dark, setDark] = useState(true);
  const [navigation, setNavigation] = useState(false);
  const [spellcheck, setSpellcheck] = useState(true);
  const [font, setFont] = useState("Calibri");
  const [size, setSize] = useState(12);
  const [color, setColor] = useState("#243B4C");
  const [highlight, setHighlight] = useState("#FFF2A8");
  const [marks, setMarks] = useState({ bold: false, italic: false, underline: false });
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState<"find" | "replace" | "link" | "table" | null>(null);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [linkText, setLinkText] = useState("");
  const [url, setUrl] = useState("");
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState({ words: 0, chars: 0, headings: [] as { text: string; level: number }[] });
  const [printing, setPrinting] = useState(false);

  const [savedSignatures,setSavedSignatures]=useState<{id:string;name:string}[]>([]);
  useEffect(()=>{if(onAutomationSaved)void api<{signatures:{id:string;name:string}[]}>("/document-automation/signatures").then(r=>setSavedSignatures(r.signatures)).catch(()=>{});},[!!onAutomationSaved]);
  function signatureMarker(id:string,label:string){
    const div=document.createElement("div");div.dataset["automationSignature"]=id;div.contentEditable="false";div.className="word-automation-signature";div.textContent="Signature: "+label;return div;
  }
  function insertSavedSignature(id:string){
    const root=editor.current;if(!root)return;const sig=savedSignatures.find(s=>s.id===id);if(!sig)return;
    const sel=restore();let node:Node|null=sel?.anchorNode||null;
    while(node&&node.parentNode!==root&&node!==root)node=node.parentNode;
    const marker=signatureMarker(id,sig.name);if(node&&node.parentNode===root)root.insertBefore(marker,node.nextSibling);else root.append(marker);
    const next=document.createElement("p");next.append(document.createElement("br"));marker.after(next);
    const r=document.createRange();r.selectNodeContents(next);r.collapse(true);sel?.removeAllRanges();sel?.addRange(r);selection.current=r;sync();
  }
  async function saveAutomation(){
    if(!editor.current||busy)return;setBusy(true);setStatus("");
    try{
      const blocks:AutomationTemplate["blocks"]=[];
      for(const child of editor.current.childNodes){
        if(child instanceof HTMLElement&&child.dataset["automationSignature"])blocks.push({type:"signature",signatureId:child.dataset["automationSignature"]});
        else{const wrapper=document.createElement("div");wrapper.append(child.cloneNode(true));blocks.push(...readWordBlocks(wrapper));}
      }
      await api("/document-automation/templates"+(automationTemplate?"/"+automationTemplate.id:""),{method:automationTemplate?"PUT":"POST",body:{name,blocks,layout,mappings}});
      setStatus("Automation template saved.");onAutomationSaved?.();
    }catch(e){setStatus(e instanceof Error?e.message:"Unable to save template.");}finally{setBusy(false);}
  }
  async function exportPdf(signature:boolean) {
    if (!editor.current || busy) return;
    if (!name.trim()) { setStatus("Enter a file name first."); return; }
    setBusy(true); setStatus("");
    try {
      const file=await wordToPdf(name,readWordBlocks(editor.current),layout);
      if (signature) onPreparePdf(file,true);
      else { downloadPdf(file); setStatus("PDF download prepared."); }
    } catch(e) { setStatus(e instanceof Error ? e.message : "Unable to create PDF."); }
    finally { setBusy(false); }
  }
  function sync() {
    const el = editor.current;
    if (!el) return;
    const text = el.innerText ?? el.textContent ?? "";
    setStats({ words: text.trim() ? text.trim().split(/\s+/).length : 0, chars: text.length,
      headings: Array.from(el.querySelectorAll("h1,h2,h3"), h => ({
        text: h.textContent ?? "", level: Number(h.tagName.slice(1)),
      })) });
  }
  useEffect(() => {
    if (!editor.current) return;
    if(revision===0&&automationTemplate){
      const el=editor.current;el.replaceChildren();
      const para=(p:import("@/lib/studio-rich-text").StudioParagraph)=>{
        const node=document.createElement(p.heading?"h"+p.heading:"p");node.style.textAlign=p.alignment||"left";
        if(p.indent)node.style.marginLeft=p.indent*16+"px";
        for(const r of p.runs){const span=document.createElement("span");span.textContent=r.text;span.style.whiteSpace="pre-wrap";if(r.bold)span.style.fontWeight="bold";if(r.italic)span.style.fontStyle="italic";if(r.underline||r.strike)span.style.textDecoration=[r.underline?"underline":"",r.strike?"line-through":""].join(" ");if(r.font)span.style.fontFamily=r.font;if(r.size)span.style.fontSize=r.size+"pt";if(r.color)span.style.color="#"+r.color;if(r.highlight)span.style.backgroundColor="#"+r.highlight;node.append(span);}if(!node.childNodes.length)node.append(document.createElement("br"));return node;
      };
      for(const b of automationTemplate.blocks){if(b.type==="paragraph")el.append(para(b.paragraph));else if(b.type==="table"){const table=document.createElement("table");for(const row of b.rows){const tr=table.insertRow();for(const cell of row){const td=tr.insertCell();cell.forEach(p=>td.append(para(p)));}}el.append(table);}else if(b.type==="image"){const img=document.createElement("img");img.src=b.data;img.width=b.width;img.height=b.height;el.append(img);}else if(b.type==="break"){const div=document.createElement("div");div.setAttribute("data-word-page-break","");el.append(div);}else if(b.type==="signature"){el.append(signatureMarker(b.signatureId,"Saved authorized signature"));}}
      selection.current=null;sync();return;
    }
    if(revision===0&&onAutomationSaved){editor.current.innerHTML="<p><br></p>";sync();return;}
    const h = document.createElement("h1"); h.textContent = "Crew service agreement";
    editor.current.replaceChildren(h);
    for (const line of sampleWord.split("\n")) {
      const p = document.createElement("p"); p.textContent = line;
      if (!line) p.append(document.createElement("br"));
      editor.current.append(p);
    }
    selection.current = null; sync();
  }, [revision]);
  useEffect(() => {
    const capture = () => {
      const sel = window.getSelection();
      if (!sel?.rangeCount || !editor.current?.contains(sel.anchorNode)) return;
      selection.current = sel.getRangeAt(0).cloneRange();
      setMarks({ bold: document.queryCommandState("bold"), italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline") });
    };
    document.addEventListener("selectionchange", capture);
    return () => document.removeEventListener("selectionchange", capture);
  }, []);
  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "f" || e.key.toLowerCase() === "h")) {
        e.preventDefault(); setDialog(e.key.toLowerCase() === "h" ? "replace" : "find");
      }
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [active]);

  function restore() {
    const el = editor.current; if (!el) return null;
    el.focus();
    const sel = window.getSelection(); if (!sel) return null;
    if (selection.current && el.contains(selection.current.commonAncestorContainer)) {
      sel.removeAllRanges(); sel.addRange(selection.current);
    } else {
      const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
      sel.removeAllRanges(); sel.addRange(r);
    }
    return sel;
  }
  function command(cmd: string, value?: string) {
    if (!restore()) return;
    document.execCommand(cmd, false, value); sync(); setStatus("");
    const sel = window.getSelection(); if (sel?.rangeCount) selection.current = sel.getRangeAt(0).cloneRange();
  }
  function openPlaceholderPicker(){
    const sel=window.getSelection();
    const root=editor.current;
    const range=sel?.rangeCount?sel.getRangeAt(0):null;
    placeholderRange.current=range&&root?.contains(range.commonAncestorContainer)?range.cloneRange():selection.current?.cloneRange()||null;
    pendingPlaceholder.current=null;
    setUsedPlaceholderCodes(placeholderCodes(root?.innerText||root?.textContent||""));
    setPlaceholderOpen(true);
  }
  function insertPlaceholder(choice:PlaceholderChoice){
    pendingPlaceholder.current=choice;setPlaceholderOpen(false);
  }
  function finishPlaceholderPicker(){
    const choice=pendingPlaceholder.current;pendingPlaceholder.current=null;
    selection.current=placeholderRange.current;placeholderRange.current=null;
    if(!choice){restore();return;}
    if(!restore())return;
    command("insertText",placeholderToken(choice.code));
    setMappings(previous=>({...previous,[choice.code]:choice.source}));
  }
  function styleText(style: Partial<CSSStyleDeclaration>) {
    const sel = restore(); if (!sel?.rangeCount) return;
    const r = sel.getRangeAt(0).cloneRange();
    if (r.collapsed) {
      const node = r.startContainer instanceof Element ? r.startContainer : r.startContainer.parentElement;
      const block = node?.closest("p,h1,h2,h3,li,td,th");
      if (!block || !editor.current?.contains(block)) { setStatus("Select text first."); return; }
      r.selectNodeContents(block);
    }
    const span = document.createElement("span"); Object.assign(span.style, style);
    span.append(r.extractContents());
    for (const child of span.querySelectorAll<HTMLElement>("*")) Object.assign(child.style, style);
    r.insertNode(span); r.selectNodeContents(span);
    sel.removeAllRanges(); sel.addRange(r); selection.current = r.cloneRange(); sync();
  }
  function insertBlock(node: HTMLElement) {
    const sel = restore(); const el = editor.current; if (!sel || !el) return;
    let anchor: Node | null = sel.anchorNode;
    while (anchor && anchor.parentNode !== el && anchor !== el) anchor = anchor.parentNode;
    const p = document.createElement("p"); p.append(document.createElement("br"));
    if (anchor && anchor !== el) { anchor.parentNode!.insertBefore(node, anchor.nextSibling); node.after(p); }
    else { el.append(node, p); }
    const r = document.createRange(); r.selectNodeContents(p); r.collapse(true);
    sel.removeAllRanges(); sel.addRange(r); selection.current = r.cloneRange(); sync();
  }
  function insertLink() {
    let parsed: URL;
    try { parsed = new URL(url); if (!["https:", "http:", "mailto:"].includes(parsed.protocol)) throw new Error(); }
    catch { setStatus("Enter a valid http, https or mailto link."); return; }
    const a = document.createElement("a"); a.href = parsed.href; a.textContent = linkText || url;
    command("insertHTML", a.outerHTML); setDialog(null); setUrl(""); setLinkText("");
  }
  function insertTable() {
    const table = document.createElement("table");
    for (let r = 0; r < Math.min(20, Math.max(1, tableRows)); r++) {
      const row = table.insertRow();
      for (let c = 0; c < Math.min(10, Math.max(1, tableCols)); c++) row.insertCell().append(document.createElement("br"));
    }
    insertBlock(table); setDialog(null);
  }
  function addImage(file?: File) {
    if (!file) return;
    if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setStatus("Choose a PNG or JPEG under 8 MB."); return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image(); img.alt = file.name;
      img.onload = () => {
        const scale = Math.min(1, 560 / img.naturalWidth, 700 / img.naturalHeight);
        img.width = Math.round(img.naturalWidth * scale); img.height = Math.round(img.naturalHeight * scale);
        img.dataset["wordImage"] = ""; insertBlock(img);
      };
      img.onerror = () => setStatus("The image could not be opened.");
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }
  async function openDoc(file?: File,confirmReplace=true) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".docx") || file.size > 20 * 1024 * 1024) {
      setStatus("Choose a DOCX file under 20 MB."); return;
    }
    if (confirmReplace && !window.confirm("Replace the current document with this Word file? Download or save your current work first.")) return;
    setBusy(true);
    try {
      const mammoth = await import("mammoth/mammoth.browser");
      const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
      const content = sanitizeWordHtml(result.value);
      if (!editor.current) return;
      editor.current.replaceChildren(content); selection.current = null;
      setName(file.name.replace(/\.docx$/i, "")); setLayout(defaultWordLayout); sync(); setTab("Home");
      setStatus("Opened in the editor. Complex Word formatting may change on export.");
    } catch { setStatus("This Word file could not be opened."); }
    finally { setBusy(false); }
  }
  useEffect(()=>{if(initialFile)void openDoc(initialFile,false);},[initialFile]);
  function blank() {
    if (!window.confirm("Replace the current document with a blank document?")) return;
    editor.current?.replaceChildren(document.createElement("p"));
    editor.current?.firstElementChild?.append(document.createElement("br"));
    selection.current = null; setName("Untitled"); setLayout(defaultWordLayout); sync(); setTab("Home");
  }
  async function output(save: boolean) {
    if (!editor.current || busy) return;
    if (!name.trim()) { setStatus("Enter a file name first."); return; }
    setBusy(true); setStatus("");
    try {
      const blocks = readWordBlocks(editor.current);
      const file = await makeOfficeFile({ kind: "word", name, word: "", rows: sampleRows, slides: sampleSlides,
        wordBlocks: blocks, wordLayout: layout });
      if (save) {
        setStatus(await saveStudioDocument(file));
      } else {
        const href = URL.createObjectURL(file); const a = document.createElement("a");
        a.href = href; a.download = file.name; document.body.append(a); a.click(); a.remove();
        window.setTimeout(() => URL.revokeObjectURL(href), 1000); setStatus("Word download prepared.");
      }
    } catch (e) { setStatus(e instanceof Error ? e.message : "Could not export the document."); }
    finally { setBusy(false); }
  }
  function textNodes() {
    if (!editor.current) return [];
    const walker = document.createTreeWalker(editor.current, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = []; while (walker.nextNode()) nodes.push(walker.currentNode as Text); return nodes;
  }
  function findNext() {
    if (!query) return;
    const nodes = textNodes(); const current = selection.current;
    const matches: Range[] = [];
    for (const node of nodes) {
      const text = node.data.toLocaleLowerCase(); const needle = query.toLocaleLowerCase();
      for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + needle.length)) {
        const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + needle.length); matches.push(r);
      }
    }
    if (!matches.length) { setStatus("No matches found."); return; }
    const next = current ? matches.find(r => current.comparePoint(r.startContainer, r.startOffset) > 0) ?? matches[0] : matches[0];
    editor.current?.focus(); const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(next);
    selection.current = next.cloneRange(); next.startContainer.parentElement?.scrollIntoView({ block: "nearest" });
    setStatus(matches.length + " match(es) found.");
  }
  function replaceAll() {
    if (!query) return;
    let count = 0;
    for (const node of textNodes()) {
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      node.data = node.data.replace(new RegExp(escaped, "gi"), () => { count++; return replacement; });
    }
    selection.current = null; sync(); setStatus(count + " replacement(s) made.");
  }
  function openDialog(next: typeof dialog) {
    if (next === "link") { setLinkText(selection.current?.toString() ?? ""); setUrl(""); }
    setDialog(next);
  }
  function goHeading(index: number) {
    const h = editor.current?.querySelectorAll("h1,h2,h3")[index];
    if (h) { h.scrollIntoView({ block: "center" }); const r = document.createRange(); r.selectNodeContents(h);
      selection.current = r; }
  }
  const page = wordPageSize(layout);
  const width = page.width / 15, height = page.height / 15, margin = page.margin / 15;
  const tool = (label: string, icon: ReactNode, action: () => void, on?: boolean) =>
    <Tool label={label} action={action} active={on}>{icon}</Tool>;
  return <section className={"word-studio" + (dark ? " word-dark" : "")} aria-label="Word editor">
    <input hidden ref={docInput} type="file" accept=".docx" onChange={e => { void openDoc(e.target.files?.[0]); e.target.value = ""; }}/>
    <input hidden ref={imageInput} type="file" accept="image/png,image/jpeg" onChange={e => { addImage(e.target.files?.[0]); e.target.value = ""; }}/>
    <header className="word-titlebar"><span className="word-logo"><FileText size={21}/></span>
      <input aria-label="Word file name" value={name} maxLength={100} onChange={e => setName(e.target.value)}/>
      <span className="word-extension">.docx</span>
      <div className="word-quick-actions">
        {onAutomationSaved&&<select aria-label="Insert saved signature" className="word-tool" value="" onChange={e=>insertSavedSignature(e.target.value)}><option value="">Insert signature</option>{savedSignatures.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>}
        <button type="button" className="studio-save-pdf" disabled={busy} onClick={()=>void saveAutomation()}><Save size={16}/> Save as automation template</button>
        <button type="button" className="word-tool" onMouseDown={e=>e.preventDefault()} onClick={openPlaceholderPicker}><Braces size={17}/> Insert placeholder</button>
        <button type="button" className="studio-save-pdf" disabled={busy} onClick={()=>void exportPdf(false)}><FileDown size={17}/> Save as PDF</button>
        <button type="button" className="studio-sign-field" disabled={busy} onClick={()=>void exportPdf(true)}><PenLine size={17}/> Signature field</button>
        {tool("Open Word file", <FolderOpen size={18}/>, () => docInput.current?.click())}
        {tool("Download DOCX", <FileDown size={18}/>, () => void output(false))}
        {tool("Save to workspace", <Save size={18}/>, () => void output(true))}
      </div>
    </header>
    <nav className="word-tabs" aria-label="Word tools">{tabs.map(t =>
      <button type="button" key={t} aria-current={tab === t ? "page" : undefined} onClick={() => setTab(t)}>{t}</button>)}</nav>
    <div className="word-ribbon">
      {tab === "Home" && <>
        <Group label="Clipboard">
          {tool("Cut", <Scissors size={17}/>, () => command("cut"))}
          {tool("Copy", <Copy size={17}/>, () => command("copy"))}
          <span className="word-small">Paste with Ctrl+V</span>
        </Group>
        <Group label="Font">
          <div className="word-font-controls">
            <select aria-label="Font family" value={font} onChange={e => { setFont(e.target.value); styleText({ fontFamily: e.target.value }); }}>
              {studioFonts.map(f => <option key={f}>{f}</option>)}</select>
            <select aria-label="Font size" value={size} onChange={e => { const n = Number(e.target.value); setSize(n); styleText({ fontSize: n + "pt" }); }}>
              {[8,9,10,11,12,14,16,18,20,24,28,32,36,48,60,72].map(n => <option key={n}>{n}</option>)}</select>
          </div>
          <div className="word-inline">
            {tool("Bold", <Bold size={17}/>, () => command("bold"), marks.bold)}
            {tool("Italic", <Italic size={17}/>, () => command("italic"), marks.italic)}
            {tool("Underline", <Underline size={17}/>, () => command("underline"), marks.underline)}
            {tool("Strikethrough", <Strikethrough size={17}/>, () => command("strikeThrough"))}
            {tool("Subscript", <Subscript size={17}/>, () => command("subscript"))}
            {tool("Superscript", <Superscript size={17}/>, () => command("superscript"))}
            {tool("Clear formatting", <RemoveFormatting size={17}/>, () => command("removeFormat"))}
            <label className="word-color" title="Font color"><Type size={17}/><input aria-label="Font color" type="color" value={color}
              onChange={e => { setColor(e.target.value); styleText({ color: e.target.value }); }}/></label>
            <label className="word-color" title="Highlight color"><Highlighter size={17}/><input aria-label="Highlight color" type="color" value={highlight}
              onChange={e => { setHighlight(e.target.value); styleText({ backgroundColor: e.target.value }); }}/></label>
          </div>
        </Group>
        <Group label="Paragraph"><div className="word-inline">
          {tool("Bulleted list", <List size={18}/>, () => command("insertUnorderedList"))}
          {tool("Numbered list", <ListOrdered size={18}/>, () => command("insertOrderedList"))}
          {tool("Align left", <AlignLeft size={18}/>, () => command("justifyLeft"))}
          {tool("Center", <AlignCenter size={18}/>, () => command("justifyCenter"))}
          {tool("Align right", <AlignRight size={18}/>, () => command("justifyRight"))}
          {tool("Justify", <AlignJustify size={18}/>, () => command("justifyFull"))}
        </div><div className="word-inline">
          {tool("Undo", <Undo2 size={17}/>, () => command("undo"))}
          {tool("Redo", <Redo2 size={17}/>, () => command("redo"))}
          {tool("Increase indent", <IndentIncrease size={17}/>, () => command("indent"))}
          {tool("Decrease indent", <IndentDecrease size={17}/>, () => command("outdent"))}
        </div></Group>
        <Group label="Styles"><div className="word-inline">
          {[["Normal","p"],["Heading 1","h1"],["Heading 2","h2"]].map(([label, tag]) =>
            <Tool key={tag} label={label} action={() => command("formatBlock", tag)}><span className={"word-style " + tag}>{label}</span></Tool>)}
        </div></Group>
        <Group label="Editing"><div className="word-inline">
          {tool("Find", <Search size={18}/>, () => openDialog("find"))}
          {tool("Replace", <Replace size={18}/>, () => openDialog("replace"))}
        </div></Group>
      </>}
      {tab === "File" && <Group label="Document"><div className="word-inline">
        {tool("Blank document", <><FilePlus size={18}/> New</>, blank)}
        {tool("Open Word file", <><FolderOpen size={18}/> Open</>, () => docInput.current?.click())}
        {tool("Download DOCX", <><FileDown size={18}/> Download</>, () => void output(false))}
        {tool("Save to workspace", <><Save size={18}/> Save</>, () => void output(true))}
        {tool("Print or save as PDF", <><Printer size={18}/> Print</>, () => setPrinting(true))}
      </div></Group>}
      {tab === "Insert" && <Group label="Insert"><div className="word-inline">
        {tool("Insert placeholder", <><Braces size={18}/> Placeholder</>, openPlaceholderPicker)}
        {tool("Insert table", <><Table size={18}/> Table</>, () => openDialog("table"))}
        {tool("Insert image", <><ImagePlus size={18}/> Picture</>, () => imageInput.current?.click())}
        {tool("Insert link", <><LinkIcon size={18}/> Link</>, () => openDialog("link"))}
        {tool("Insert page break", <><FileUp size={18}/> Page break</>, () => {
          const b = document.createElement("div"); b.dataset["wordPageBreak"] = ""; b.contentEditable = "false";
          b.className = "word-page-break"; b.textContent = "Page break"; insertBlock(b);
        })}
      </div></Group>}
      {tab === "Layout" && <>
        <Group label="Page setup">
          <label>Paper <select value={layout.paper} onChange={e => setLayout(l => ({ ...l, paper: e.target.value as WordLayout["paper"] }))}>
            <option value="letter">Letter</option><option value="a4">A4</option></select></label>
          <label>Orientation <select value={String(layout.landscape)} onChange={e => setLayout(l => ({ ...l, landscape: e.target.value === "true" }))}>
            <option value="false">Portrait</option><option value="true">Landscape</option></select></label>
          <label>Margins <select value={layout.margin} onChange={e => setLayout(l => ({ ...l, margin: e.target.value as WordLayout["margin"] }))}>
            <option value="normal">Normal</option><option value="narrow">Narrow</option><option value="wide">Wide</option></select></label>
        </Group>
      </>}
      {tab === "References" && <Group label="References"><div className="word-inline">
        {tool("Show headings", <><BookOpen size={18}/> Headings</>, () => setNavigation(v => !v))}
        {tool("Insert reference link", <><LinkIcon size={18}/> Link</>, () => openDialog("link"))}
      </div></Group>}
      {tab === "Review" && <Group label="Review"><div className="word-inline">
        {tool("Find", <><Search size={18}/> Find</>, () => openDialog("find"))}
        {tool("Replace", <><Replace size={18}/> Replace</>, () => openDialog("replace"))}
        {tool("Toggle spelling underlines", <><Check size={18}/> Spelling {spellcheck ? "on" : "off"}</>, () => setSpellcheck(v => !v))}
        <span>{stats.words} words · {stats.chars} characters</span>
      </div></Group>}
      {tab === "View" && <Group label="View"><div className="word-inline">
        {tool("Navigation pane", <><PanelLeft size={18}/> Navigation</>, () => setNavigation(v => !v), navigation)}
        {tool("Dark workspace", <><LayoutGrid size={18}/> Dark workspace</>, () => setDark(v => !v), dark)}
        {tool("Zoom out", <ZoomOut size={18}/>, () => setZoom(v => Math.max(60, v - 10)))}
        <span>{zoom}%</span>{tool("Zoom in", <ZoomIn size={18}/>, () => setZoom(v => Math.min(150, v + 10)))}
      </div></Group>}
      {tab === "Help" && <Group label="Help"><span><HelpCircle size={16}/> Select text to format it. Use Ctrl+F to find and Ctrl+H to replace. Open File to save or download.</span></Group>}
    </div>
    <div className="word-canvas-area">
      {navigation && <aside className="word-navigation"><strong>Headings</strong>
        {stats.headings.length ? stats.headings.map((h, i) => <button key={i} style={{ paddingLeft: h.level * 10 }} onClick={() => goHeading(i)}>{h.text || "Untitled heading"}</button>)
          : <p>Apply a heading style to see it here.</p>}</aside>}
      <div className="word-scroll">
        <div className="word-page" style={{ width, minHeight: height, padding: margin, zoom: zoom / 100 }}>
          <div className="word-editable" ref={editor} contentEditable suppressContentEditableWarning role="textbox"
            aria-label="Word document body" aria-multiline="true" spellCheck={spellcheck} onInput={sync}
            onPaste={e => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); sync(); }}/>
        </div>
      </div>
    </div>
    <footer className="word-status"><span>{stats.words} words</span><span>Word document</span>
      <div className="word-inline">{tool("Zoom out", <ZoomOut size={16}/>, () => setZoom(v => Math.max(60, v - 10)))}
        <button onClick={() => setZoom(100)}>{zoom}%</button>{tool("Zoom in", <ZoomIn size={16}/>, () => setZoom(v => Math.min(150, v + 10)))}</div>
    </footer>
    {status && <div className="word-message" role="status">{status}<button onClick={() => setStatus("")} aria-label="Dismiss">×</button></div>}
    {dialog && <div className="word-modal-back" onMouseDown={e => { if (e.target === e.currentTarget) setDialog(null); }}>
      <div className="word-modal" role="dialog" aria-modal="true" aria-label={dialog}>
        <h3>{dialog === "find" ? "Find text" : dialog === "replace" ? "Find and replace" : dialog === "link" ? "Insert link" : "Insert table"}</h3>
        {(dialog === "find" || dialog === "replace") && <>
          <label>Find<input autoFocus value={query} onChange={e => setQuery(e.target.value)}/></label>
          {dialog === "replace" && <label>Replace with<input value={replacement} onChange={e => setReplacement(e.target.value)}/></label>}
          <div className="word-inline"><button onClick={() => { setDialog(null); findNext(); }}>Find next</button>
            {dialog === "replace" && <button onClick={replaceAll}>Replace all</button>}</div>
        </>}
        {dialog === "link" && <><label>Text<input autoFocus value={linkText} onChange={e => setLinkText(e.target.value)}/></label>
          <label>URL<input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://"/></label><button onClick={insertLink}>Insert</button></>}
        {dialog === "table" && <><label>Rows<input type="number" min={1} max={20} value={tableRows} onChange={e => setTableRows(Math.min(20, Math.max(1, Number(e.target.value) || 1)))}/></label>
          <label>Columns<input type="number" min={1} max={10} value={tableCols} onChange={e => setTableCols(Math.min(10, Math.max(1, Number(e.target.value) || 1)))}/></label>
          <button onClick={insertTable}>Insert</button></>}
        <button onClick={() => setDialog(null)}>Close</button>
      </div>
    </div>}
    <WordPlaceholderPicker open={placeholderOpen} onOpenChange={setPlaceholderOpen} onInsert={insertPlaceholder} onClosed={finishPlaceholderPicker} catalog={placeholderCatalog} mappings={mappings} usedCodes={usedPlaceholderCodes}/>
    {printing && <WordPrint html={editor.current?.innerHTML ?? ""} layout={layout} onDone={() => setPrinting(false)}/>}
  </section>;
}
function WordPrint({ html, layout, onDone }: { html: string; layout: WordLayout; onDone: () => void }) {
  useEffect(() => {
    const done = () => onDone();
    window.addEventListener("afterprint", done);
    const timer = window.setTimeout(() => { window.print(); onDone(); }, 100);
    return () => { window.clearTimeout(timer); window.removeEventListener("afterprint", done); };
  }, []);
  const page = wordPageSize(layout);
  return createPortal(<div className="studio-print word-print">
    <style>{`@page { size: ${page.width / 1440}in ${page.height / 1440}in; margin: ${page.margin / 1440}in; }`}</style>
    <div dangerouslySetInnerHTML={{ __html: html }}/></div>, document.body);
}
