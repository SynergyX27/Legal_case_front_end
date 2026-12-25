// @vitest-environment node
import { expect, it } from "vitest";
import JSZip from "jszip";
import { makeOfficeFile, sampleRows, sampleSlides } from "../lib/document-studio";
import { defaultWordLayout } from "../lib/studio-word-blocks";
it("exports the ribbon's links, tables and page breaks with page settings", async () => {
  const file = await makeOfficeFile({ kind: "word", name: "Agreement", word: "", rows: sampleRows, slides: sampleSlides,
    wordLayout: { ...defaultWordLayout, paper: "a4", margin: "narrow" }, wordBlocks: [
      { type: "paragraph", paragraph: { heading: 1, runs: [{ text: "Terms" }, { text: "Link", href: "https://example.com" }] } },
      { type: "table", rows: [[[{ runs: [{ text: "Amount" }] }]]] }, { type: "break" },
    ] });
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xml = await zip.file("word/document.xml")!.async("string");
  expect(xml).toContain("w:tbl"); expect(xml).toContain("w:hyperlink");
  expect(xml).toContain('w:type="page"'); expect(xml).toContain('w:top="720"');
  expect(xml).toContain("11906");
});
