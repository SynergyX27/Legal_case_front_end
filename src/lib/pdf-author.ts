import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import regularUrl from "@/assets/author-fonts/DejaVuSans.ttf?url";
import boldUrl from "@/assets/author-fonts/DejaVuSans-Bold.ttf?url";
import { exportEditedPdf, type PdfStudioField } from "./pdf-studio";

export type BlockKind = "heading" | "paragraph" | "step" | "signature" | "textfield" | "checkbox";
export type AuthorBlock = { id: string; kind: BlockKind; title: string; body: string };
export type AuthorDraft = {
  brand: string; category: string; eyebrow: string; title: string; intro: string;
  headerColor: string; accent: string; blocks: AuthorBlock[];
};
export type Template = "proposal" | "agreement" | "blank";
export const blockLabels: Record<BlockKind, string> = {
  heading: "Section heading", paragraph: "Paragraph", step: "Numbered step", signature: "Signature box",
  textfield: "Fillable text field", checkbox: "Fillable checkbox",
};
export function makeBlock(kind: BlockKind): AuthorBlock {
  const defaults: Record<BlockKind, [string, string]> = {
    heading: ["Section heading", ""], paragraph: ["", "Enter your paragraph here."],
    step: ["Step title", "Describe this step."], signature: ["Authorized signature", "Name and date"],
    textfield: ["Full name", ""], checkbox: ["I agree", ""],
  };
  return { id: crypto.randomUUID(), kind, title: defaults[kind][0], body: defaults[kind][1] };
}
export function makeDraft(template: Template): AuthorDraft {
  const base = { brand: "RELMM", category: "PROJECT PROPOSAL", eyebrow: "01 / PROJECT OVERVIEW", headerColor: "#163448", accent: "#087f83" };
  if (template === "blank") return { ...base, category: "DOCUMENT", eyebrow: "", title: "Untitled document", intro: "", blocks: [] };
  if (template === "agreement") return {
    ...base, category: "AGREEMENT", eyebrow: "SERVICE AGREEMENT", title: "Service agreement",
    intro: "This agreement describes the services provided by the parties.",
    blocks: [
      { ...makeBlock("heading"), title: "Parties" },
      { ...makeBlock("paragraph"), body: "Enter the names and contact details of both parties." },
      { ...makeBlock("heading"), title: "Terms of service" },
      { ...makeBlock("paragraph"), body: "Describe the services, payment terms and relevant dates." },
      { ...makeBlock("signature"), title: "First party", body: "Name and date" },
      { ...makeBlock("signature"), title: "Second party", body: "Name and date" },
    ],
  };
  return {
    ...base, title: "Document upload & signing",
    intro: "We propose a first release that lets office staff upload existing documents, send them to crew members for electronic signature, and retain the completed records in Relmm.",
    blocks: [
      { ...makeBlock("heading"), title: "What will be included" },
      { ...makeBlock("paragraph"), body: "A secure document library with titles, descriptions, categories and status. Assign a signer, track progress and download completed copies." },
      { ...makeBlock("heading"), title: "How a document is signed" },
      { ...makeBlock("step"), title: "Upload and prepare", body: "Office staff upload a PDF, enter a title and description, and select the signer. They place or confirm the signature and date fields." },
      { ...makeBlock("step"), title: "Send the request", body: "The signer receives an email with a secure link." },
      { ...makeBlock("step"), title: "Review and sign", body: "The signer reviews the PDF, consents to electronic signing and signs or declines." },
      { ...makeBlock("step"), title: "Save the completed record", body: "The office stores the signed PDF and available audit record for authorized users." },
      { ...makeBlock("signature"), title: "Sign here", body: "" },
    ],
  };
}

export const PAGE_W = 612, PAGE_H = 792;
type TextOp = { type: "text"; x: number; y: number; text: string; size: number; bold: boolean; color: string };
type RectOp = { type: "rect"; x: number; y: number; w: number; h: number; color: string; stroke?: string };
type CircleOp = { type: "circle"; x: number; y: number; r: number; color: string };
export type DrawOp = TextOp | RectOp | CircleOp;
export type Hit = { id: string; x: number; y: number; w: number; h: number };
export type AuthorPage = { ops: DrawOp[]; hits: Hit[] };
export type SignaturePlace = { page: number; x: number; y: number; width: number; height: number };
export type AuthorLayout = { pages: AuthorPage[]; fields: (SignaturePlace & { kind: "signature" | "text" | "checkbox" })[] };
export type Measure = (text: string, size: number, bold: boolean) => number;
const validColor = (v: string, fallback: string) => /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;

export function wrapText(text: string, max: number, size: number, bold: boolean, measure: Measure): string[] {
  const result: string[] = [];
  for (const paragraph of text.replace(/\r/g, "").split("\n")) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/).filter(Boolean)) {
      if (line && measure(line + " " + word, size, bold) <= max) { line += " " + word; continue; }
      if (line) { result.push(line); line = ""; }
      let rest = "";
      for (const char of word) {
        if (rest && measure(rest + char, size, bold) > max) { result.push(rest); rest = ""; }
        rest += char;
      }
      line = rest;
    }
    result.push(line);
  }
  return result;
}

export function layoutDraft(d: AuthorDraft, measure: Measure): AuthorLayout {
  const header = validColor(d.headerColor, "#163448"), accent = validColor(d.accent, "#087f83");
  const ink = "#172d3c", muted = "#394a56", pale = "#e5f1f1";
  const pages: AuthorPage[] = [], fields: AuthorLayout["fields"] = [];
  let page!: AuthorPage;
  let y = 0;
  const text = (x: number, baseline: number, value: string, size: number, bold: boolean, color: string) =>
    page.ops.push({ type: "text", x, y: baseline, text: value, size, bold, color });
  const rect = (x: number, top: number, w: number, h: number, color: string, stroke?: string) =>
    page.ops.push({ type: "rect", x, y: top, w, h, color, stroke });
  function newPage() {
    page = { ops: [], hits: [] }; pages.push(page);
    rect(0, 0, PAGE_W, 54, header);
    const fit = (s: string, width: number, size: number, bold: boolean) => {
      let out = s.replace(/[\r\n]/g, " ");
      while (out && measure(out, size, bold) > width) out = Array.from(out).slice(0, -1).join("");
      return out;
    };
    text(42, 33, fit(d.brand || "RELMM", 260, 16, true), 16, true, "#ffffff");
    const cat = fit(d.category, 220, 9, true);
    text(570 - measure(cat, 9, true), 32, cat, 9, true, "#ffffff");
    page.hits.push({ id: "branding", x: 0, y: 0, w: PAGE_W, h: 54 });
    y = 79;
  }
  function ensure(h: number) { if (y + h > 732) newPage(); }
  function hit(id: string, top: number, height: number, x = 42, w = 528) {
    if (height > 0) page.hits.push({ id, x, y: top, w, h: height });
  }
  function lines(value: string, id: string, x: number, width: number, size: number, bold: boolean, color: string, leading: number) {
    for (const line of wrapText(value, width, size, bold, measure)) {
      ensure(leading);
      const top = y;
      if (line) text(x, y + size, line, size, bold, color);
      y += leading; hit(id, top, leading, x, width);
    }
  }
  newPage();
  if (d.eyebrow) { lines(d.eyebrow, "branding", 42, 528, 9, true, accent, 13); y += 3; }
  lines(d.title || "Untitled document", "title", 42, 528, 24, true, ink, 30);
  y += 9;
  if (d.intro) { lines(d.intro, "intro", 42, 528, 11, false, muted, 16); y += 13; }
  let step = 0;
  for (const b of d.blocks) {
    if (b.kind === "heading") {
      ensure(42);
      lines(b.title || "Section heading", b.id, 42, 528, 15, true, accent, 20);
      if (b.body) lines(b.body, b.id, 42, 528, 11, false, muted, 16);
      y += 6;
    } else if (b.kind === "paragraph") {
      if (b.title) { ensure(32); lines(b.title, b.id, 42, 528, 12, true, ink, 17); }
      lines(b.body, b.id, 42, 528, 11, false, muted, 16); y += 10;
    } else if (b.kind === "step") {
      step++; ensure(42);
      const top = y;
      page.ops.push({ type: "circle", x: 53, y: y + 10, r: 11, color: pale });
      const number = String(step);
      text(53 - measure(number, 11, true) / 2, y + 14, number, 11, true, accent);
      hit(b.id, top, 22, 42, 23);
      lines(b.title || "Step title", b.id, 77, 493, 13, true, ink, 18);
      if (b.body) lines(b.body, b.id, 77, 493, 11, false, muted, 16);
      y += 12;
    } else if (b.kind === "signature") {
      ensure(78);
      lines(b.title || "Signature", b.id, 42, 528, 12, true, ink, 17);
      const top = y + 3, width = 190, height = 40;
      rect(42, top, width, height, "#ffffff", accent);
      text(52, top + 24, "Sign here", 10, false, muted);
      fields.push({ kind: "signature", page: pages.length - 1, x: 42, y: PAGE_H - top - height, width, height });
      hit(b.id, top, height, 42, width); y = top + height + 3;
      if (b.body) lines(b.body, b.id, 42, 528, 9, false, muted, 13);
      y += 12;
    } else {
      ensure(55);
      lines(b.title || (b.kind === "checkbox" ? "Checkbox" : "Text field"), b.id, 42, 528, 12, true, ink, 17);
      const top = y + 3, width = b.kind === "checkbox" ? 20 : 260, height = b.kind === "checkbox" ? 20 : 26;
      rect(42, top, width, height, "#ffffff", accent);
      fields.push({ kind: b.kind === "checkbox" ? "checkbox" : "text", page: pages.length - 1, x: 42, y: PAGE_H - top - height, width, height });
      hit(b.id, top, height, 42, width); y = top + height + 12;
      if (b.body) lines(b.body, b.id, 42, 528, 9, false, muted, 13);
      y += 8;
    }
  }
  pages.forEach((p, i) => {
    p.ops.push({ type: "rect", x: 42, y: 749, w: 528, h: 1, color: "#d6dfe3" });
    p.ops.push({ type: "text", x: 42, y: 768, text: d.brand.slice(0, 30), size: 9, bold: false, color: muted });
    const label = (i + 1) + " / " + pages.length;
    p.ops.push({ type: "text", x: 570 - measure(label, 9, false), y: 768, text: label, size: 9, bold: false, color: muted });
  });
  return { pages, fields };
}

export type FontBytes = { regular: Uint8Array; bold: Uint8Array };
export async function loadAuthorFonts(): Promise<FontBytes> {
  const responses = await Promise.all([fetch(regularUrl), fetch(boldUrl)]);
  if (responses.some(r => !r.ok)) throw new Error("Could not load the document fonts.");
  const [regular, bold] = await Promise.all(responses.map(r => r.arrayBuffer()));
  return { regular: new Uint8Array(regular), bold: new Uint8Array(bold) };
}
async function embedFonts(doc: PDFDocument, bytes: FontBytes) {
  doc.registerFontkit(fontkit);
  const [regular, bold] = await Promise.all([
    doc.embedFont(bytes.regular, { subset: true }), doc.embedFont(bytes.bold, { subset: true }),
  ]);
  return { regular, bold };
}
export async function authorMeasure(bytes: FontBytes): Promise<Measure> {
  const doc = await PDFDocument.create();
  const fonts = await embedFonts(doc, bytes);
  return (s, size, bold) => (bold ? fonts.bold : fonts.regular).widthOfTextAtSize(s, size);
}
function color(hex: string) {
  return rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
}
export async function makeAuthorPdf(d: AuthorDraft, bytes: FontBytes): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts = await embedFonts(doc, bytes);
  const supported = new Set([...fonts.regular.getCharacterSet(), ...fonts.bold.getCharacterSet()]);
  const values = [d.brand, d.category, d.eyebrow, d.title, d.intro, ...d.blocks.flatMap(b => [b.title, b.body])];
  const missing = values.flatMap(s => Array.from(s)).find(c => !/\s/u.test(c) && !supported.has(c.codePointAt(0)!));
  if (missing) throw new Error("The document font does not support the character “" + missing + "”. Replace it before exporting.");
  const measure: Measure = (s, size, bold) => (bold ? fonts.bold : fonts.regular).widthOfTextAtSize(s, size);
  const layout = layoutDraft(d, measure);
  for (const p of layout.pages) {
    const page = doc.addPage([PAGE_W, PAGE_H]);
    for (const op of p.ops) {
      if (op.type === "text") page.drawText(op.text, { x: op.x, y: PAGE_H - op.y, size: op.size, font: op.bold ? fonts.bold : fonts.regular, color: color(op.color) });
      else if (op.type === "rect") page.drawRectangle({ x: op.x, y: PAGE_H - op.y - op.h, width: op.w, height: op.h, color: color(op.color), borderColor: op.stroke ? color(op.stroke) : undefined, borderWidth: op.stroke ? 1 : 0 });
      else page.drawCircle({ x: op.x, y: PAGE_H - op.y, size: op.r, color: color(op.color) });
    }
  }
  doc.setTitle(d.title || "Untitled document"); doc.setCreator("Relmm Document Studio");
  const pdf = await doc.save();
  if (!layout.fields.length) return pdf;
  const counts = { signature: 0, text: 0, checkbox: 0 };
  const fields: PdfStudioField[] = layout.fields.map((s, i) => ({
    id: "field-" + i, name: ({ signature: "Signature", text: "Text", checkbox: "Checkbox" })[s.kind] + "_" + (++counts[s.kind]), kind: s.kind, page: s.page,
    rect: { x: s.x, y: s.y, width: s.width, height: s.height }, value: s.kind === "checkbox" ? false : "", existing: false,
  }));
  return exportEditedPdf(pdf, fields, []);
}
