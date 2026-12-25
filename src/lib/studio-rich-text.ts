export type StudioRun = { text: string; bold?: boolean; italic?: boolean; underline?: boolean };
export type StudioParagraph = {
  runs: StudioRun[];
  heading?: 1 | 2;
  bullet?: boolean;
  alignment?: "left" | "center" | "right";
};

export function plainParagraphs(text: string): StudioParagraph[] {
  return text.split("\n").map(line => ({ runs: [{ text: line }] }));
}

// Read only supported formatting. Pasted markup is never stored or exported.
export function readStudioParagraphs(root: HTMLElement): StudioParagraph[] {
  const result: StudioParagraph[] = [];
  let current: StudioParagraph | null = null;
  const ensure = (style: Omit<StudioParagraph, "runs"> = {}) => {
    if (!current) current = { ...style, runs: [] };
    return current;
  };
  const flush = () => {
    if (current) result.push(current);
    current = null;
  };
  const walk = (node: Node, marks: Omit<StudioRun, "text">, style: Omit<StudioParagraph, "runs">) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.textContent) ensure(style).runs.push({ ...marks, text: node.textContent });
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName.toLowerCase();
    if (tag === "script" || tag === "style") return;
    if (tag === "br") {
      // A lone BR in an empty block is the browser's placeholder.
      if (node.parentElement?.childNodes.length === 1) return;
      ensure(style).runs.push({ ...marks, text: "\n" });
      return;
    }
    const block = ["div", "p", "h1", "h2", "h3", "li", "blockquote"].includes(tag);
    if (block) flush();
    const nextMarks = {
      bold: marks.bold || ["b", "strong"].includes(tag) || node.style.fontWeight === "bold" || Number(node.style.fontWeight) >= 600,
      italic: marks.italic || ["i", "em"].includes(tag) || node.style.fontStyle === "italic",
      underline: marks.underline || tag === "u" || node.style.textDecoration.includes("underline"),
    };
    const align = node.style.textAlign || node.getAttribute("align");
    const nextStyle: Omit<StudioParagraph, "runs"> = { ...style };
    if (tag === "h1") nextStyle.heading = 1;
    if (tag === "h2" || tag === "h3") nextStyle.heading = 2;
    if (tag === "li") nextStyle.bullet = true;
    if (align === "left" || align === "center" || align === "right") nextStyle.alignment = align;
    const count = result.length;
    for (const child of node.childNodes) walk(child, nextMarks, nextStyle);
    if (block) {
      if (!current && result.length === count) ensure(nextStyle);
      flush();
    }
  };
  for (const child of root.childNodes) walk(child, {}, {});
  flush();
  return result.length ? result : [{ runs: [{ text: "" }] }];
}
