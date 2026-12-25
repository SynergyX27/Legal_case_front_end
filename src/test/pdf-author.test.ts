// @vitest-environment node
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument, PDFSignature } from "pdf-lib";
import { authorMeasure, layoutDraft, makeAuthorPdf, makeBlock, makeDraft, PAGE_H, wrapText } from "../lib/pdf-author";
import { inspectPdf } from "../lib/pdf-studio";

async function fonts() {
  const dir = resolve(process.cwd(), "src/assets/author-fonts");
  return { regular: new Uint8Array(await readFile(resolve(dir, "DejaVuSans.ttf"))),
    bold: new Uint8Array(await readFile(resolve(dir, "DejaVuSans-Bold.ttf"))) };
}
describe("PDF author", () => {
  it("wraps long words and preserves paragraph breaks", () => {
    const lines = wrapText("hello world\nabcdefghijk", 5, 1, false, s => s.length);
    expect(lines).toEqual(["hello", "world", "abcde", "fghij", "k"]);
  });
  it("paginates long content and keeps fields on a page", async () => {
    const measure = await authorMeasure(await fonts());
    const draft = makeDraft("blank");
    draft.blocks = [{ ...makeBlock("paragraph"), body: "Long paragraph text. ".repeat(500) }, makeBlock("signature")];
    const layout = layoutDraft(draft, measure);
    expect(layout.pages.length).toBeGreaterThan(2);
    expect(layout.fields).toHaveLength(1);
    expect(layout.fields[0].y).toBeGreaterThan(0);
    expect(layout.fields[0].y + layout.fields[0].height).toBeLessThan(PAGE_H);
  });
  it("exports a proposal with working form fields", async () => {
    const bytes = await fonts();
    const draft = makeDraft("proposal");
    draft.blocks.push(makeBlock("textfield"), makeBlock("checkbox"));
    const pdf = await makeAuthorPdf(draft, bytes);
    const doc = await PDFDocument.load(pdf);
    const form = doc.getForm();
    expect(form.getSignature("Signature_1")).toBeInstanceOf(PDFSignature);
    expect(form.getTextField("Text_1")).toBeTruthy();
    expect(form.getCheckBox("Checkbox_1")).toBeTruthy();
    expect((await inspectPdf(pdf)).fields).toHaveLength(3);
    if (process.env['SAMPLE_PDF_PATH']) await writeFile(process.env['SAMPLE_PDF_PATH'], await makeAuthorPdf(makeDraft("proposal"), bytes));
  }, 30000);
});
