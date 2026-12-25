// @vitest-environment node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { blankCanvas, blankPage, canvasMeasure, exportCanvas, fitItem, newItem, pageSizes, readCanvasProject, textOverflows } from "../lib/pdf-canvas";
import { inspectPdf } from "../lib/pdf-studio";

async function fonts() {
  const path = resolve(process.cwd(), "src/assets/author-fonts");
  const pair = async (regular: string, bold: string) => ({
    regular: new Uint8Array(await readFile(resolve(path, regular))),
    bold: new Uint8Array(await readFile(resolve(path, bold))),
  });
  return { sans: await pair("DejaVuSans.ttf", "DejaVuSans-Bold.ttf"),
    serif: await pair("DejaVuSerif.ttf", "DejaVuSerif-Bold.ttf"),
    mono: await pair("DejaVuSansMono.ttf", "DejaVuSansMono-Bold.ttf") };
}
describe("free-form PDF canvas", () => {
  it("starts with a blank page and round-trips editable designs", () => {
    const d = blankCanvas();
    expect(d.pages[0].items).toEqual([]);
    d.pages[0].items.push(newItem("text", 612, 792));
    const restored = readCanvasProject(JSON.stringify({ version: 1, design: d }));
    expect(restored.pages[0].items[0].text).toBe("Type your text here");
    expect(restored.pages[0].items[0].id).not.toBe(d.pages[0].items[0].id);
    expect(() => readCanvasProject('{"version":2}')).toThrow();
  });
  it("keeps objects within page bounds", () => {
    const r = fitItem({ ...newItem("rectangle", 612, 792), x: 900, y: -3, w: 900 }, 612, 792);
    expect(r).toMatchObject({ x: 0, y: 0, w: 612 });
  });
  it("exports multiple pages with fillable fields", async () => {
    const d = blankCanvas(); d.size = "a4";
    d.pages[0].items = ["text", "rectangle", "ellipse", "line", "signature", "field", "checkbox"].map(k =>
      newItem(k as Parameters<typeof newItem>[0], pageSizes.a4.w, pageSizes.a4.h));
    d.pages.push(blankPage());
    const bytes = await exportCanvas(d, await fonts());
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(0).getWidth()).toBeCloseTo(pageSizes.a4.w);
    expect((await inspectPdf(bytes)).fields.map(f => f.kind).sort()).toEqual(["checkbox", "signature", "text"]);
  }, 30000);
  it("prevents exporting clipped text", async () => {
    const f = await fonts(), measure = await canvasMeasure(f);
    const d = blankCanvas(), r = { ...newItem("text", 612, 792), h: 12, text: "A long text box. ".repeat(50) };
    d.pages[0].items = [r];
    expect(textOverflows(r, measure)).toBe(true);
    await expect(exportCanvas(d, f)).rejects.toThrow("overflows");
  });
});
