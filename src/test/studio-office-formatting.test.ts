// @vitest-environment node
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import ExcelJS from "exceljs";
import { makeOfficeFile, sampleRows, sampleSlides, sampleWord, slideTitleStyle } from "../lib/document-studio";
import { cellStyle } from "../lib/studio-office-style";

const input = { name: "Agreement", word: sampleWord, rows: sampleRows, slides: sampleSlides };
describe("Office formatting exports", () => {
  it("writes Word font colors, sizes, shading, headings and numbered lists", async () => {
    const file = await makeOfficeFile({ ...input, kind: "word", paragraphs: [
      { heading: 1, runs: [{ text: "Terms", font: "Georgia", size: 18, color: "123456", highlight: "FFF2A8" }] },
      { numbered: true, runs: [{ text: "Sign here" }] },
    ] });
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("123456"); expect(xml).toContain("FFF2A8");
    expect(xml).toContain("Georgia"); expect(xml).toContain("w:sz");
    expect(xml).toContain("w:numPr"); expect(xml).toContain("Heading1");
  });
  it("writes cell formatting and column width", async () => {
    const styles = { "1:0": { color: "#123456", fill: "#ABCDEF", bold: true, format: "0.00", border: true } };
    expect(cellStyle(styles, 1, 0).fill).toBe("#ABCDEF");
    const file = await makeOfficeFile({ ...input, kind: "excel", sheetStyles: styles, columnWidths: { 0: 32 } });
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    const sheet = book.getWorksheet(1)!;
    expect(sheet.getCell("A2").font.color?.argb).toBe("FF123456");
    expect(sheet.getCell("A2").numFmt).toBe("0.00");
    expect(sheet.getColumn(1).width).toBe(32);
  });
  it("writes slide styles and added objects", async () => {
    const file = await makeOfficeFile({ ...input, kind: "powerpoint", slides: [{
      title: "Agreement", body: "Terms", background: "#ABCDEF",
      titleStyle: { ...slideTitleStyle(), color: "#123456" },
      elements: [{ id: "box", kind: "rectangle", text: "", x: 1, y: 1, w: 2, h: 1,
        fill: "#ABCDEF", style: slideTitleStyle() }],
    }] });
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const xml = await zip.file("ppt/slides/slide1.xml")!.async("string");
    expect(xml).toContain("123456"); expect(xml).toContain("ABCDEF"); expect(xml).toContain("rect");
  });
});
