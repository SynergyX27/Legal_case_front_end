import { PDFDocument, PDFName, PDFString, StandardFonts, rgb } from "pdf-lib";
import { exportEditedPdf, type PdfStudioField, type PdfRect } from "./pdf-studio";

export type MarkKind = "label" | "draw" | "line" | "highlight" | "image" | "stamp" | "link" | "note";
export type PdfMark = {
  id: string; page: number; kind: MarkKind; rect: PdfRect; color: string;
  size: number; value: string; points?: { x: number; y: number }[];
};
export function hexColor(hex: string) {
  const v = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "243b4c";
  return rgb(parseInt(v.slice(0, 2), 16)/255, parseInt(v.slice(2, 4), 16)/255, parseInt(v.slice(4, 6), 16)/255);
}
export function safeLink(value: string) {
  try { const url = new URL(value); return ["https:", "http:", "mailto:"].includes(url.protocol) ? url.href : ""; }
  catch { return ""; }
}
export async function exportWorkspacePdf(bytes: Uint8Array, fields: PdfStudioField[], names: string[], marks: PdfMark[], order: number[]) {
  const base = await exportEditedPdf(bytes, fields, names);
  if (!marks.length && order.every((p, i) => p === i)) return base;
  const doc = await PDFDocument.load(base, { updateMetadata: false });
  const pages = doc.getPages();
  if (order.length !== pages.length || new Set(order).size !== pages.length || order.some(i => !pages[i]))
    throw new Error("Invalid page order.");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const m of marks) {
    const p = pages[m.page];
    if (!p) throw new Error("A mark refers to a missing page.");
    const r = m.rect, color = hexColor(m.color);
    if (m.kind === "highlight") p.drawRectangle({ ...r, color, opacity: 0.32 });
    else if (m.kind === "draw" || m.kind === "line") {
      const pts = m.points || [];
      for (let i = 1; i < pts.length; i++) p.drawLine({ start: pts[i-1], end: pts[i], thickness: Math.max(1, m.size / 4), color });
    } else if (m.kind === "image") {
      const image = m.value.startsWith("data:image/png") ? await doc.embedPng(m.value) : await doc.embedJpg(m.value);
      const scale = Math.min(r.width / image.width, r.height / image.height);
      p.drawImage(image, { x: r.x, y: r.y + r.height - image.height * scale, width: image.width * scale, height: image.height * scale });
    } else if (m.kind === "link") {
      const url = safeLink(m.value);
      if (!url) throw new Error("Enter a valid link.");
      const annot = doc.context.obj({ Type: "Annot", Subtype: "Link",
        Rect: [r.x, r.y, r.x + r.width, r.y + r.height], Border: [0, 0, 0],
        A: { Type: "Action", S: "URI", URI: PDFString.of(url) } });
      p.node.addAnnot(doc.context.register(annot));
    } else {
      const size = Math.max(6, Math.min(m.size, 72, r.height - 2));
      const value = m.kind === "note" ? "Note: " + m.value : m.value;
      try {
        const lines: string[] = [];
        for (const paragraph of value.split("\n")) {
          let line = "";
          for (const word of paragraph.split(" ")) {
            const next = line ? line + " " + word : word;
            if (line && font.widthOfTextAtSize(next, size) > r.width) { lines.push(line); line = word; } else line = next;
          }
          lines.push(line);
        }
        if (lines.length * size * 1.15 > r.height + 1) throw new Error("Text does not fit. Resize the mark or reduce the font size.");
        lines.forEach((line, i) => p.drawText(line, { x: r.x, y: r.y + r.height - size - i * size * 1.15, size, font, color }));
      } catch (e) {
        if (e instanceof Error && e.message.includes("does not fit")) throw e;
        throw new Error("The export font cannot encode this text. Use standard Latin characters.");
      }
    }
  }
  if (!order.every((p, i) => p === i)) {
    for (let i = pages.length - 1; i >= 0; i--) doc.removePage(i);
    for (const index of order) doc.addPage(pages[index]);
  }
  return doc.save({ updateFieldAppearances: false });
}
