// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { defaultWordLayout, readWordBlocks, sanitizeWordHtml, wordPageSize } from "../lib/studio-word-blocks";

describe("Word ribbon document content", () => {
  it("retains headings, links, tables and page breaks", () => {
    const root = document.createElement("div");
    root.innerHTML = '<h1>Agreement</h1><p><a href="https://example.com">Reference</a></p><table><tr><td>Amount</td><td>100</td></tr></table><div data-word-page-break>Page break</div>';
    const blocks = readWordBlocks(root);
    expect(blocks[0]).toMatchObject({ type: "paragraph", paragraph: { heading: 1 } });
    expect(blocks[1]).toMatchObject({ type: "paragraph", paragraph: { runs: [{ text: "Reference", href: "https://example.com" }] } });
    expect(blocks[2]).toMatchObject({ type: "table", rows: [[[{ runs: [{ text: "Amount" }] }], [{ runs: [{ text: "100" }] }]]] });
    expect(blocks[3]).toEqual({ type: "break" });
  });
  it("removes unsafe imported markup and links", () => {
    const root = document.createElement("div");
    root.append(sanitizeWordHtml('<p onclick="bad()">Hello <a href="javascript:bad()">link</a></p><script>bad()</script><img src="https://example.com/a.png">'));
    expect(root.innerHTML).toBe("<p>Hello <a>link</a></p>");
  });
  it("calculates landscape and margin settings", () => {
    expect(wordPageSize({ ...defaultWordLayout, paper: "a4", landscape: true, margin: "narrow" }))
      .toEqual({ width: 16838, height: 11906, margin: 720 });
  });
});
