import { wordPageSize, defaultWordLayout, type WordBlock, type WordLayout } from "./studio-word-blocks";
import type { StudioParagraph } from "./studio-rich-text";
import { argb, cellStyle, textStyle, type OfficeTextStyle, type SheetStyles, type SlideElement } from "./studio-office-style";
export type StudioKind = "word" | "excel" | "powerpoint";
export type Slide = { title: string; body: string; background?: string; titleStyle?: OfficeTextStyle; bodyStyle?: OfficeTextStyle; elements?: SlideElement[] };
export const slideTitleStyle = () => textStyle({ size: 32, bold: true, color: "#123047" });
export const slideBodyStyle = () => textStyle({ size: 22 });
export const formats = {
  word: { extension: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  excel: { extension: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  powerpoint: { extension: "pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation" },
} as const;

export const sampleWord = "Dear Crew Member,\n\nPlease review this service agreement before your next assignment. Contact the office if you have any questions.\n\nKind regards,\nThe Office Team";
export const sampleRows = [
  ["Service", "Quantity", "Unit price", "Total"],
  ["Property inspection", "2", "75", "=B2*C2"],
  ["Site cleanup", "3", "50", "=B3*C3"],
  ["Total", "", "", "=D2+D3"],
];
export const sampleSlides: Slide[] = [
  { title: "Crew orientation", body: "Welcome to the team\nService procedures and expectations" },
  { title: "Before an assignment", body: "Review the service details\nConfirm your availability\nContact the office with questions" },
];

export function columnName(index: number): string {
  let name = "";
  for (let i = index + 1; i > 0; i = Math.floor((i - 1) / 26))
    name = String.fromCharCode(65 + (i - 1) % 26) + name;
  return name;
}

// A deliberately small set of formulas for the demonstration grid.
export function cellValue(rows: string[][], row: number, col: number, seen = new Set<string>()): string {
  const raw = rows[row]?.[col] ?? "";
  if (!raw.startsWith("=")) return raw;
  const key = row + ":" + col;
  if (seen.has(key)) return "#CYCLE";
  const next = new Set(seen).add(key);
  const ref = (s: string) => {
    const match = /^([A-Z]+)([1-9]\d*)$/i.exec(s);
    if (!match) return NaN;
    const column = [...match[1].toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    const r = Number(match[2]) - 1;
    if (r >= rows.length || column >= (rows[0]?.length ?? 0)) return NaN;
    const value = cellValue(rows, r, column, next);
    return value === "" ? 0 : Number(value);
  };
  const sum = /^=SUM\(([A-Z]+)(\d+):([A-Z]+)(\d+)\)$/i.exec(raw);
  if (sum && sum[1].toUpperCase() === sum[3].toUpperCase()) {
    const first = Number(sum[2]), last = Number(sum[4]);
    if (first < 1 || last < first || last > rows.length) return "#ERROR";
    let total = 0;
    for (let i = first; i <= last; i++) total += ref(sum[1] + i);
    return Number.isFinite(total) ? String(total) : "#ERROR";
  }
  const parts = raw.slice(1).toUpperCase().match(/[A-Z]+[1-9]\d*|\d+(?:\.\d+)?|[+*/-]/g);
  if (!parts || parts.join("") !== raw.slice(1).toUpperCase().replace(/\s/g, "") || parts.length % 2 === 0) return "#ERROR";
  const number = (s: string) => /^[A-Z]/.test(s) ? ref(s) : Number(s);
  let term = number(parts[0]), total = 0;
  for (let i = 1; i < parts.length; i += 2) {
    const n = number(parts[i + 1]);
    if (parts[i] === "*") term *= n;
    else if (parts[i] === "/") term /= n;
    else if (parts[i] === "+") { total += term; term = n; }
    else if (parts[i] === "-") { total += term; term = -n; }
    else return "#ERROR";
  }
  total += term;
  return Number.isFinite(total) ? String(Math.round(total * 1e8) / 1e8) : "#ERROR";
}

export async function makeOfficeFile(input: {
  kind: StudioKind; name: string; word: string; rows: string[][]; slides: Slide[]; paragraphs?: StudioParagraph[]; sheetStyles?: SheetStyles; columnWidths?: Record<number, number>; wordTitleStyle?: OfficeTextStyle; wordBlocks?: WordBlock[]; wordLayout?: WordLayout;
}): Promise<File> {
  const { kind } = input;
  const format = formats[kind];
  let blob: Blob;
  if (kind === "word") {
    const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, LevelFormat,
      ExternalHyperlink, Table, TableRow, TableCell, ImageRun, PageBreak } = await import("docx");
    const paragraph = (p: StudioParagraph) => new Paragraph({
      children: p.runs.map(run => {
        const text = new TextRun({
          text: run.text, bold: run.bold, italics: run.italic, strike: run.strike, subScript: run.subscript, superScript: run.superscript,
          underline: run.underline ? {} : undefined, color: run.color, font: run.font,
          size: run.size ? Math.round(run.size * 2) : undefined,
          shading: run.highlight ? { fill: run.highlight } : undefined,
        });
        return run.href && /^(https?:|mailto:)/i.test(run.href)
          ? new ExternalHyperlink({ link: run.href, children: [text] }) : text;
      }),
      heading: p.heading === 1 ? HeadingLevel.HEADING_1 : p.heading === 2 ? HeadingLevel.HEADING_2 : undefined,
      bullet: p.bullet ? { level: 0 } : undefined,
      numbering: p.numbered ? { reference: "studio-numbered", level: 0 } : undefined,
      alignment: p.alignment === "center" ? AlignmentType.CENTER : p.alignment === "right" ? AlignmentType.RIGHT : p.alignment === "justify" ? AlignmentType.JUSTIFIED : AlignmentType.LEFT,
      indent: p.indent ? { left: p.indent * 720 } : undefined,
      spacing: { after: 120 },
    });
    const layout = input.wordLayout ?? defaultWordLayout;
    const page = wordPageSize(layout);
    const blocks: WordBlock[] = input.wordBlocks ?? (input.paragraphs ?? input.word.split("\n").map(text => ({ runs: [{ text }] }))).map(p => ({ type: "paragraph", paragraph: p }));
    const children = blocks.map(block => {
      if (block.type === "paragraph") return paragraph(block.paragraph);
      if (block.type === "break") return new Paragraph({ children: [new PageBreak()] });
      if (block.type === "table") return new Table({ rows: block.rows.map(row =>
        new TableRow({ children: row.map(cell => new TableCell({ children: cell.map(paragraph) })) })) });
      const data = block.data.split(",")[1];
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      return new Paragraph({ children: [new ImageRun({ type: block.data.startsWith("data:image/png") ? "png" : "jpg",
        data: bytes, transformation: { width: block.width, height: block.height } })] });
    });
    const doc = new Document({ numbering: { config: [{ reference: "studio-numbered", levels: [{
      level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT,
    }] }] }, sections: [{ properties: { page: { size: { width: page.width, height: page.height },
      margin: { top: page.margin, bottom: page.margin, left: page.margin, right: page.margin } } }, children }] });
    blob = await Packer.toBlob(doc);
  } else if (kind === "excel") {
    const { default: ExcelJS } = await import("exceljs");
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Sheet 1");
    input.rows.forEach((row, r) => row.forEach((value, col) => {
      const cell = sheet.getCell(r + 1, col + 1);
      if (value.startsWith("=")) {
        const calculated = cellValue(input.rows, r, col);
        if (calculated.startsWith("#")) throw new Error(`Invalid formula in ${columnName(col)}${r + 1}. Correct it before exporting.`);
        cell.value = { formula: value.slice(1), result: Number(calculated) };
      } else cell.value = value.trim() !== "" && Number.isFinite(Number(value)) ? Number(value) : value;
      const style = cellStyle(input.sheetStyles ?? {}, r, col);
      cell.font = { name: style.font, size: style.size, bold: style.bold, italic: style.italic,
        underline: style.underline ? "single" : undefined, color: { argb: argb(style.color ?? "#243B4C") } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argb(style.fill ?? "#FFFFFF") } };
      cell.alignment = { horizontal: style.align ?? "left" };
      cell.numFmt = style.format ?? "General";
      if (style.border) {
        const side = { style: "thin" as const, color: { argb: "FF94A3B8" } };
        cell.border = { top: side, bottom: side, left: side, right: side };
      }
    }));
    for (let c = 1; c <= (input.rows[0]?.length ?? 0); c++) sheet.getColumn(c).width = input.columnWidths?.[c - 1] ?? 23;
    const bytes = await workbook.xlsx.writeBuffer();
    blob = new Blob([new Uint8Array(bytes)], { type: format.mime });
  } else {
    const { default: PptxGenJS } = await import("pptxgenjs");
    const ppt = new PptxGenJS();
    ppt.layout = "LAYOUT_WIDE";
    ppt.author = "LegalFlow";
    input.slides.forEach(s => {
      const slide = ppt.addSlide();
      slide.background = { color: (s.background ?? "#F2F7F7").replace("#", "") };
      const options = (style: OfficeTextStyle) => ({
        fontFace: style.font, fontSize: style.size, bold: style.bold, italic: style.italic,
        underline: style.underline ? { style: "sng" as const } : undefined, color: style.color.replace("#", ""), align: style.align,
      });
      slide.addText(s.title, { x: .7, y: .6, w: 11.9, h: 1.1, ...options(s.titleStyle ?? slideTitleStyle()) });
      slide.addText(s.body, { x: .7, y: 2, w: 11.9, h: 4.5, ...options(s.bodyStyle ?? slideBodyStyle()) });
      for (const element of s.elements ?? []) {
        const box = { x: element.x, y: element.y, w: element.w, h: element.h };
        if (element.kind === "text") slide.addText(element.text, { ...box, ...options(element.style) });
        else slide.addShape(element.kind === "rectangle" ? ppt.ShapeType.rect : ppt.ShapeType.ellipse, {
          ...box, fill: { color: element.fill.replace("#", "") }, line: { color: element.style.color.replace("#", "") },
        });
      }
    });
    const result = await ppt.write({ outputType: "blob" });
    if (!(result instanceof Blob)) throw new Error("Could not create the presentation.");
    blob = result;
  }
  const safeName = input.name.trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, "_").slice(0, 100) || "Untitled";
  return new File([blob], safeName + "." + format.extension, { type: format.mime });
}
