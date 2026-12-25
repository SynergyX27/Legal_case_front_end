import { useEffect, useState } from "react";
import { FileText, Sheet, Presentation, Download, FolderDown, Plus, Trash2, ArrowLeft, ExternalLink } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { createMicrosoftCopy, microsoftConfigured, prepareMicrosoft } from "@/lib/microsoft-studio";
import { can } from "@/lib/access";
import { useMe } from "@/lib/store";
import { cellValue, columnName, formats, makeOfficeFile, sampleWord, sampleRows, sampleSlides, type StudioKind } from "@/lib/document-studio";

const choices = [
  { id: "word", label: "Word document", detail: "Letters and agreements", icon: FileText, color: "text-blue-600" },
  { id: "excel", label: "Excel spreadsheet", detail: "Rates and calculations", icon: Sheet, color: "text-emerald-600" },
  { id: "powerpoint", label: "PowerPoint", detail: "Slides and presentations", icon: Presentation, color: "text-orange-600" },
] as const;
const defaultNames = { word: "Crew service agreement", excel: "Service rate sheet", powerpoint: "Crew orientation" };

export function DocumentStudio() {
  const me = useMe();
  const [kind, setKind] = useState<StudioKind>("word");
  const [names, setNames] = useState(defaultNames);
  const [word, setWord] = useState(sampleWord);
  const [rows, setRows] = useState(() => sampleRows.map(r => [...r]));
  const [slides, setSlides] = useState(() => sampleSlides.map(s => ({ ...s })));
  const [slide, setSlide] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [microsoftReady, setMicrosoftReady] = useState(false);
  useEffect(() => {
    if (!microsoftConfigured || me?.role !== "owner" || !can(me, "company.manage")) return;
    let active = true;
    prepareMicrosoft().then(() => { if (active) setMicrosoftReady(true); })
      .catch(() => { if (active) setError("Microsoft 365 could not be initialized. Check the app configuration."); });
    return () => { active = false; };
  }, [me?.id, me?.role, me?.permissions, me?.roleProfile]);
  const [officeLink, setOfficeLink] = useState<{ name: string; url: string } | null>(null);
  if (me?.role !== "owner" || !can(me, "company.manage")) return <p>Document Studio is available to authorized office owners.</p>;

  async function output(save: boolean) {
    if (busy) return;
    if (!names[kind].trim()) { setError("Enter a document name."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const file = await makeOfficeFile({ kind, name: names[kind], word, rows, slides });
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
    if (!names[kind].trim()) { setError("Enter a document name."); return; }
    setBusy(true); setError(""); setMessage(""); setOfficeLink(null);
    try {
      const link = await createMicrosoftCopy(() => makeOfficeFile({ kind, name: names[kind], word, rows, slides }));
      setOfficeLink(link);
      setMessage("A copy was created in your Microsoft OneDrive. Open it to edit in Office.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Microsoft sign-in or file creation failed.");
    } finally { setBusy(false); }
  }
  function reset() {
    if (kind === "word") setWord(sampleWord);
    if (kind === "excel") setRows(sampleRows.map(r => [...r]));
    if (kind === "powerpoint") { setSlides(sampleSlides.map(s => ({ ...s }))); setSlide(0); }
    setNames(n => ({ ...n, [kind]: defaultNames[kind] }));
    setConfirmReset(false); setMessage("Sample restored."); setError("");
  }
  function updateSlide(field: "title" | "body", value: string) {
    setSlides(old => old.map((s, i) => i === slide ? { ...s, [field]: value } : s));
  }

  return <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-8">
    <Link to="/company-documents" className="inline-flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft size={16}/> Company documents</Link>
    <header className="rounded-2xl border bg-card p-6 md:p-8">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">Office workspace · Interactive demo</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Document Studio</h1>
      <p className="mt-2 text-sm text-muted-foreground">Choose a file type, edit the example and download an Office file or save a copy to Company documents.</p>
    </header>
    <section className="grid gap-3 md:grid-cols-3" aria-label="Choose file type">
      {choices.map(({ id, label, detail, icon: Icon, color }) => <button key={id} type="button" aria-pressed={kind === id}
        onClick={() => { setKind(id); setMessage(""); setError(""); setConfirmReset(false); setOfficeLink(null); }}
        className={`flex items-center gap-4 rounded-xl border p-4 text-left transition ${kind === id ? "border-primary bg-primary/5 ring-1 ring-primary" : "bg-card hover:bg-muted/50"}`}>
        <span className={`rounded-lg bg-muted p-3 ${color}`}><Icon size={25}/></span>
        <span><span className="block font-semibold">{label}</span><span className="text-sm text-muted-foreground">{detail}</span></span>
      </button>)}
    </section>
    <section className="space-y-5 rounded-2xl border bg-card p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid min-w-0 flex-1 gap-2 text-sm font-medium">File name
          <div className="flex items-center gap-2"><Input value={names[kind]} maxLength={100} onChange={e => setNames(n => ({ ...n, [kind]: e.target.value }))}/><span className="text-muted-foreground">.{formats[kind].extension}</span></div>
        </label>
        <Button variant="outline" size="sm" onClick={() => setConfirmReset(true)}>Restore sample</Button>
      </div>
      {confirmReset && <div className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">Replace your edits for this file type?
        <Button size="sm" variant="destructive" onClick={reset}>Replace edits</Button>
        <Button size="sm" variant="outline" onClick={() => setConfirmReset(false)}>Cancel</Button></div>}
      {kind === "word" && <div className="space-y-3">
        <h2 className="font-semibold">Document editor</h2>
        <p className="text-sm text-muted-foreground">Edit the sample agreement. The file name becomes the document heading.</p>
        <div className="rounded-xl bg-muted p-3 md:p-6"><div className="mx-auto max-w-2xl rounded-lg border bg-background p-5 shadow-sm md:p-9">
          <h3 className="mb-4 text-xl font-semibold">{names.word || "Untitled"}</h3>
          <Textarea aria-label="Document body" value={word} onChange={e => setWord(e.target.value)} className="min-h-72 resize-y border-0 bg-transparent p-0 text-base leading-7 shadow-none focus-visible:ring-0"/>
        </div></div>
      </div>}
      {kind === "excel" && <div className="space-y-3">
        <h2 className="font-semibold">Spreadsheet editor</h2>
        <p className="text-sm text-muted-foreground">Edit any cell. Simple formulas such as =B2*C2 and =SUM(D2:D3) are supported.</p>
        <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[480px] border-collapse text-sm">
          <thead><tr className="bg-muted"><th className="w-10 p-2">#</th>{rows[0].map((_, c) => <th key={c} className="p-2">{columnName(c)}</th>)}</tr></thead>
          <tbody>{rows.map((row, r) => <tr key={r}><th className="border bg-muted p-2">{r + 1}</th>
            {row.map((value, c) => <td key={c} className={`border p-1 ${r === 0 ? "bg-emerald-600/10 font-semibold" : ""}`}>
              <Input aria-label={columnName(c) + (r + 1)} className="h-9 min-w-20 border-0 bg-transparent px-1 shadow-none" value={value}
                onChange={e => setRows(old => old.map((line, ri) => ri === r ? line.map((v, ci) => ci === c ? e.target.value : v) : line))}/>
              {value.startsWith("=") && <span className="block px-1 pb-1 text-xs text-muted-foreground">= {cellValue(rows, r, c)}</span>}
            </td>)}</tr>)}</tbody>
        </table></div>
        <Button variant="outline" size="sm" disabled={rows.length >= 100} onClick={() => setRows(old => [...old, old[0].map(() => "")])}><Plus size={16}/> Add row</Button>
      </div>}
      {kind === "powerpoint" && <div className="space-y-3">
        <h2 className="font-semibold">Presentation editor</h2>
        <div className="grid gap-4 md:grid-cols-[180px_1fr]"><div className="space-y-2">
          {slides.map((s, i) => <button key={i} onClick={() => setSlide(i)} className={`w-full rounded-lg border p-3 text-left text-sm ${slide === i ? "border-primary bg-primary/5" : "bg-muted/30"}`}>{i + 1}. {s.title || "Untitled slide"}</button>)}
          <Button variant="outline" size="sm" onClick={() => { setSlides(old => [...old, { title: "New slide", body: "" }]); setSlide(slides.length); }}><Plus size={16}/> Add slide</Button>
        </div><div className="space-y-3">
          <div className="aspect-video overflow-auto rounded-xl bg-slate-900 p-6 text-white md:p-9">
            <p className="text-xs uppercase tracking-widest text-teal-300">Slide {slide + 1}</p>
            <h3 className="mt-4 text-2xl font-bold">{slides[slide].title || "Untitled slide"}</h3>
            <p className="mt-3 whitespace-pre-wrap text-sm md:text-base">{slides[slide].body}</p>
          </div>
          <label className="grid gap-1 text-sm font-medium">Slide title<Input value={slides[slide].title} onChange={e => updateSlide("title", e.target.value)}/></label>
          <label className="grid gap-1 text-sm font-medium">Slide content<Textarea value={slides[slide].body} onChange={e => updateSlide("body", e.target.value)}/></label>
          <Button variant="outline" size="sm" disabled={slides.length === 1} onClick={() => { setSlides(old => old.filter((_, i) => i !== slide)); setSlide(Math.max(0, slide - 1)); }}><Trash2 size={16}/> Remove slide</Button>
        </div></div>
      </div>}
      <div className="flex flex-wrap gap-3 border-t pt-5">
        <Button disabled={busy} onClick={() => void output(false)}><Download size={17}/> Download file</Button>
        <Button variant="outline" disabled={busy} onClick={() => void output(true)}><FolderDown size={17}/> Save to company files</Button>
      </div>
      <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
        <h2 className="font-semibold">Microsoft 365 sample</h2>
        <p className="text-sm text-muted-foreground">Create a copy of the selected file in your Microsoft OneDrive, then open it in Word, Excel or PowerPoint for the web. Changes made there stay in OneDrive.</p>
        <Button variant="outline" disabled={busy || !microsoftReady} onClick={() => void openInMicrosoft()}>
          Create copy in Microsoft 365 <ExternalLink size={16}/>
        </Button>
        {!microsoftConfigured && <p className="text-xs text-muted-foreground">An administrator must configure the Microsoft Entra application before this sample can be used.</p>}
        {officeLink && <a className="inline-flex items-center gap-2 text-sm font-medium text-primary underline" href={officeLink.url} target="_blank" rel="noopener noreferrer">Open {officeLink.name} in Microsoft 365 <ExternalLink size={15}/></a>}
      </div>
      {busy && <p role="status" className="text-sm">Preparing file…</p>}
      {message && <p role="status" className="text-sm text-emerald-600">{message}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">This sample editor supports basic content. Edits remain on this page until you download or save a copy. Saving requires the existing company file storage connection.</p>
    </section>
  </main>;
}
