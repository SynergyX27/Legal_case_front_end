import { PDFDocument, PDFString, rgb } from "pdf-lib";
import { safeLink } from "./pdf-workspace-marks";
import fontkit from "@pdf-lib/fontkit";
import { wrapText, loadAuthorFonts, type FontBytes } from "./pdf-author";
import serifUrl from "@/assets/author-fonts/DejaVuSerif.ttf?url";
import serifBoldUrl from "@/assets/author-fonts/DejaVuSerif-Bold.ttf?url";
import monoUrl from "@/assets/author-fonts/DejaVuSansMono.ttf?url";
import monoBoldUrl from "@/assets/author-fonts/DejaVuSansMono-Bold.ttf?url";
import { exportEditedPdf, type PdfStudioField } from "./pdf-studio";

export type CanvasFont = "sans" | "serif" | "mono";
export type CanvasFonts = Record<CanvasFont, FontBytes>;
export type CanvasMeasure = (text: string, size: number, bold: boolean, family: CanvasFont) => number;
export const canvasFontCss: Record<CanvasFont, string> = { sans: "Studio DejaVu", serif: "Studio Serif", mono: "Studio Monospace" };
export const canvasFontNames: Record<CanvasFont, string> = { sans: "Sans serif", serif: "Serif", mono: "Monospace" };
export async function loadCanvasFonts(): Promise<CanvasFonts> {
  const fetchFont = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Could not load document fonts.");
    return new Uint8Array(await response.arrayBuffer());
  };
  const [sans, sr, sb, mr, mb] = await Promise.all([loadAuthorFonts(), fetchFont(serifUrl), fetchFont(serifBoldUrl), fetchFont(monoUrl), fetchFont(monoBoldUrl)]);
  return { sans, serif: { regular: sr, bold: sb }, mono: { regular: mr, bold: mb } };
}
export async function embedCanvasFonts(doc: PDFDocument, bytes: CanvasFonts) {
  doc.registerFontkit(fontkit);
  const pairs = await Promise.all((["sans", "serif", "mono"] as const).map(async family => {
    const [regular, bold] = await Promise.all([
      doc.embedFont(bytes[family].regular, { subset: true }), doc.embedFont(bytes[family].bold, { subset: true }),
    ]);
    return [family, { regular, bold }] as const;
  }));
  return Object.fromEntries(pairs) as Record<CanvasFont, typeof pairs[number][1]>;
}
export async function canvasMeasure(bytes: CanvasFonts): Promise<CanvasMeasure> {
  const doc = await PDFDocument.create(), fonts = await embedCanvasFonts(doc, bytes);
  return (s, size, bold, family) => (bold ? fonts[family].bold : fonts[family].regular).widthOfTextAtSize(s, size);
}
export type CanvasKind = "text" | "rectangle" | "ellipse" | "line" | "image" | "signature" | "field" | "checkbox" |
  "draw" | "highlight" | "stamp" | "link" | "note";
export type CanvasItem = {
  id: string; kind: CanvasKind; x: number; y: number; w: number; h: number;
  text: string; color: string; fill: string; fontSize: number; bold: boolean;
  align: "left" | "center" | "right"; fontFamily: CanvasFont; underline?: boolean; textBackground?: boolean; image?: string; points?: { x: number; y: number }[]; url?: string;
};
export type CanvasPage = { id: string; background: string; items: CanvasItem[] };
export type CanvasDraft = { name: string; size: "letter" | "a4"; pages: CanvasPage[] };
export const pageSizes = { letter: { w: 612, h: 792 }, a4: { w: 595.28, h: 841.89 } };
export const canvasLabels: Record<CanvasKind, string> = {
  text: "Text", rectangle: "Rectangle", ellipse: "Circle", line: "Line", image: "Image",
  signature: "Signature", field: "Text field", checkbox: "Checkbox",
  draw: "Draw", highlight: "Highlight", stamp: "Stamp", link: "Link", note: "Note",
};
export const uid = () => crypto.randomUUID();
export function blankPage(): CanvasPage { return { id: uid(), background: "#ffffff", items: [] }; }
export function blankCanvas(): CanvasDraft { return { name: "Untitled agreement", size: "letter", pages: [blankPage()] }; }
export function newItem(kind: CanvasKind, width: number, height: number): CanvasItem {
  const sizes: Record<CanvasKind, [number, number]> = {
    text: [300, 65], rectangle: [180, 70], ellipse: [90, 90], line: [200, 12],
    image: [180, 120], signature: [180, 42], field: [180, 28], checkbox: [22, 22],
    draw: [180, 60], highlight: [180, 24], stamp: [150, 40], link: [220, 32], note: [200, 75],
  };
  const [w, h] = sizes[kind];
  return { id: uid(), kind, x: Math.max(0, Math.min(42, width - w)), y: Math.max(0, Math.min(60, height - h)),
    w, h, text: kind === "text" ? "Type your text here" : kind === "stamp" ? "APPROVED" :
      kind === "link" ? "Open link" : kind === "note" ? "Add a note" : canvasLabels[kind],
    ...(kind === "link" ? { url: "https://example.com" } : {}),
    ...(kind === "draw" ? { points: [{x:0,y:0.5},{x:1,y:0.5}] } : {}),
    color: "#172d3c", fill: kind === "highlight" || kind === "note" ? "#ffdf42" : kind === "rectangle" || kind === "ellipse" ? "#087f83" : "#ffffff",
    fontSize: 16, bold: false, align: "left", fontFamily: "sans" };
}
export function fitItem(item: CanvasItem, width: number, height: number): CanvasItem {
  const w = Math.max(8, Math.min(width, item.w)), h = Math.max(8, Math.min(height, item.h));
  return { ...item, w, h, x: Math.max(0, Math.min(width - w, item.x)), y: Math.max(0, Math.min(height - h, item.y)) };
}
export function readCanvasProject(source: string): CanvasDraft {
  const data = JSON.parse(source) as { version?: unknown; design?: CanvasDraft };
  const d = data.design;
  if (data.version !== 1 || !d || !["letter", "a4"].includes(d.size) ||
      typeof d.name !== "string" || !Array.isArray(d.pages) || !d.pages.length || d.pages.length > 20)
    throw new Error("This is not a supported Relmm canvas design.");
  const hex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
  const bounds = pageSizes[d.size];
  const pages = d.pages.map(p => {
    if (!p || !hex(p.background) || !Array.isArray(p.items) || p.items.length > 150) throw new Error("Invalid design page.");
    return { id: uid(), background: p.background, items: p.items.map(i => {
      if (!i || !Object.hasOwn(canvasLabels, i.kind) || !hex(i.color) || !hex(i.fill) ||
          ![i.x, i.y, i.w, i.h, i.fontSize].every(Number.isFinite) ||
          typeof i.text !== "string" || i.text.length > 12000 || typeof i.bold !== "boolean" ||
          !["left", "center", "right"].includes(i.align)) throw new Error("Invalid design object.");
      if (i.kind === "image" && (typeof i.image !== "string" || i.image.length > 7 * 1024 * 1024 ||
          !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(i.image))) throw new Error("Invalid design image.");
      if (i.kind === "draw" && (!Array.isArray(i.points) || i.points.length < 2 || i.points.length > 5000 ||
          i.points.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1)))
        throw new Error("Invalid drawing.");
      if (i.kind === "link" && (typeof i.url !== "string" || i.url.length > 2048 || !safeLink(i.url)))
        throw new Error("Invalid link.");
      if (i.fontFamily !== undefined && !["sans", "serif", "mono"].includes(i.fontFamily)) throw new Error("Invalid font family.");
      return fitItem({ ...i, id: uid(), fontFamily: i.fontFamily ?? "sans", fontSize: Math.max(6, Math.min(96, i.fontSize)) }, bounds.w, bounds.h);
    }) };
  });
  return { name: d.name.slice(0, 120), size: d.size, pages };
}
export function textLines(item: CanvasItem, measure: CanvasMeasure): string[] {
  return wrapText(item.text, Math.max(1, item.w), item.fontSize, item.bold, (s, z, b) => measure(s, z, b, item.fontFamily));
}
export function textOverflows(item: CanvasItem, measure: CanvasMeasure): boolean {
  return ["text", "stamp", "link", "note"].includes(item.kind) &&
    textLines(item, measure).length * item.fontSize * 1.35 > item.h + .01;
}
function color(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error("Invalid color.");
  return rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
}
function imageBytes(data: string) {
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(data);
  if (!match) throw new Error("Use a PNG or JPEG image.");
  return { kind: match[1], bytes: Uint8Array.from(atob(match[2]), c => c.charCodeAt(0)) };
}
export async function exportCanvas(draft: CanvasDraft, bytes: CanvasFonts): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts = await embedCanvasFonts(doc, bytes);
  const supported = Object.fromEntries((["sans", "serif", "mono"] as const).map(f =>
    [f, [new Set(fonts[f].regular.getCharacterSet()), new Set(fonts[f].bold.getCharacterSet())]])) as Record<CanvasFont, Set<number>[]>;
  const measure: CanvasMeasure = (s, size, bold, family) => (bold ? fonts[family].bold : fonts[family].regular).widthOfTextAtSize(s, size);
  const size = pageSizes[draft.size], fields: PdfStudioField[] = [];
  const counts = { signature: 0, text: 0, checkbox: 0 };
  const fieldNames = new Set<string>();
  for (const [index, source] of draft.pages.entries()) {
    const page = doc.addPage([size.w, size.h]);
    page.drawRectangle({ x: 0, y: 0, width: size.w, height: size.h, color: color(source.background) });
    for (const item of source.items) {
      const r = fitItem(item, size.w, size.h), bottom = size.h - r.y - r.h;
      if (["text", "stamp", "link", "note"].includes(r.kind)) {
        if (r.kind === "stamp") page.drawRectangle({ x:r.x, y:bottom, width:r.w, height:r.h, borderColor:color(r.color), borderWidth:1 });
        if (r.kind === "note") page.drawRectangle({ x:r.x, y:bottom, width:r.w, height:r.h, color:color(r.fill) });
        if (r.kind === "link") {
          const url = safeLink(r.url ?? "");
          if (!url) throw new Error("Enter a valid link before exporting.");
          const annot = doc.context.obj({ Type:"Annot", Subtype:"Link", Rect:[r.x,bottom,r.x+r.w,bottom+r.h],
            Border:[0,0,0], A:{Type:"Action", S:"URI", URI:PDFString.of(url)} });
          page.node.addAnnot(doc.context.register(annot));
        }
        if (r.kind === "text" && r.textBackground) page.drawRectangle({ x: r.x, y: bottom, width: r.w, height: r.h, color: color(r.fill) });
        const missing = Array.from(r.text).find(c => !/\s/u.test(c) && !supported[r.fontFamily][Number(r.bold)].has(c.codePointAt(0)!));
        if (missing) throw new Error("The document font does not support “" + missing + "”. Replace it before exporting.");
        if (textOverflows(r, measure)) throw new Error("A text box overflows. Enlarge it or reduce the font size before exporting.");
        textLines(r, measure).forEach((line, i) => {
          if (!line) return;
          const width = measure(line, r.fontSize, r.bold, r.fontFamily);
          const offset = r.align === "center" ? (r.w - width) / 2 : r.align === "right" ? r.w - width : 0;
          const baseline = size.h - r.y - r.fontSize - i * r.fontSize * 1.35;
          page.drawText(line, { x: r.x + offset, y: baseline,
            size: r.fontSize, font: r.bold ? fonts[r.fontFamily].bold : fonts[r.fontFamily].regular, color: color(r.color) });
          if (r.underline || r.kind === "link") page.drawLine({ start: { x: r.x + offset, y: baseline - 2 },
            end: { x: r.x + offset + width, y: baseline - 2 }, thickness: Math.max(1, r.fontSize / 16), color: color(r.color) });
        });
      } else if (r.kind === "highlight") {
        page.drawRectangle({ x:r.x, y:bottom, width:r.w, height:r.h, color:color(r.fill), opacity:0.32 });
      } else if (r.kind === "draw") {
        const points = r.points ?? [];
        for (let i=1; i<points.length; i++) {
          const a=points[i-1], b=points[i];
          page.drawLine({ start:{x:r.x+a.x*r.w,y:bottom+(1-a.y)*r.h},
            end:{x:r.x+b.x*r.w,y:bottom+(1-b.y)*r.h}, thickness:2, color:color(r.color) });
        }
      } else if (r.kind === "rectangle") {
        page.drawRectangle({ x: r.x, y: bottom, width: r.w, height: r.h, color: color(r.fill), borderColor: color(r.color), borderWidth: 1 });
      } else if (r.kind === "ellipse") {
        page.drawEllipse({ x: r.x + r.w / 2, y: bottom + r.h / 2, xScale: r.w / 2, yScale: r.h / 2,
          color: color(r.fill), borderColor: color(r.color), borderWidth: 1 });
      } else if (r.kind === "line") {
        page.drawLine({ start: { x: r.x, y: bottom + r.h / 2 }, end: { x: r.x + r.w, y: bottom + r.h / 2 }, thickness: 2, color: color(r.color) });
      } else if (r.kind === "image" && r.image) {
        const image = imageBytes(r.image);
        const embedded = image.kind === "png" ? await doc.embedPng(image.bytes) : await doc.embedJpg(image.bytes);
        const scale = Math.min(r.w / embedded.width, r.h / embedded.height);
        page.drawImage(embedded, { x: r.x + (r.w - embedded.width * scale) / 2, y: bottom + (r.h - embedded.height * scale) / 2,
          width: embedded.width * scale, height: embedded.height * scale });
      } else if (r.kind === "signature" || r.kind === "field" || r.kind === "checkbox") {
        const kind = r.kind === "field" ? "text" : r.kind;
        const prefix = r.text.trim().replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60)
          || ({ signature: "Signature", text: "Text", checkbox: "Checkbox" })[kind];
        let name: string;
        do { name = prefix + "_" + (++counts[kind]); } while (fieldNames.has(name));
        fieldNames.add(name);
        fields.push({ id: r.id, name, kind, page: index, rect: { x: r.x, y: bottom, width: r.w, height: r.h },
          existing: false, value: kind === "checkbox" ? false : "" });
      }
    }
  }
  doc.setTitle(draft.name); doc.setCreator("Relmm Document Studio");
  const pdf = await doc.save();
  return fields.length ? exportEditedPdf(pdf, fields, []) : pdf;
}
