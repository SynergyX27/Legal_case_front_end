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
