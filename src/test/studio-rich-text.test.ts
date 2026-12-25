// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { plainParagraphs, readStudioParagraphs } from "../lib/studio-rich-text";

describe("studio rich text", () => {
  it("preserves blank lines in plain text", () => {
    expect(plainParagraphs("Hello\n\nWorld").map(p => p.runs[0].text)).toEqual(["Hello", "", "World"]);
  });
  it("reads supported formatting and ignores script markup", () => {
    const root = document.createElement("div");
    root.innerHTML = "<h1>Agreement</h1><p>Hello <b>crew</b></p><ul><li>Review</li></ul><script>bad()</script>";
    const blocks = readStudioParagraphs(root);
    expect(blocks[0].heading).toBe(1);
    expect(blocks[1].runs).toEqual(expect.arrayContaining([expect.objectContaining({ text: "crew", bold: true })]));
    expect(blocks[2].bullet).toBe(true);
    expect(JSON.stringify(blocks)).not.toContain("bad()");
  });
});

it("preserves font, size, colors and ordered lists", () => {
  const root = document.createElement("div");
  root.innerHTML = '<ol><li><span style="font-family: Georgia; font-size: 18pt; color: #123456; background-color: #fff2a8">Terms</span></li></ol>';
  const [p] = readStudioParagraphs(root);
  expect(p.numbered).toBe(true);
  expect(p.runs[0]).toMatchObject({ text: "Terms", font: "Georgia", size: 18, color: "123456", highlight: "FFF2A8" });
});
