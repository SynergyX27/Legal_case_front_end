export const studioFonts = ["Arial", "Calibri", "Georgia", "Times New Roman", "Courier New"] as const;
export type StudioFont = typeof studioFonts[number];
export type StudioRun = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; subscript?: boolean; superscript?: boolean; href?: string; color?: string; highlight?: string; font?: StudioFont; size?: number };
function readColor(value: string | null): string | undefined {
  if (!value) return;
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.slice(1).toUpperCase();
  const rgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(value);
  if (rgb) return rgb.slice(1).map(v => Math.min(255, Number(v)).toString(16).padStart(2, "0")).join("").toUpperCase();
}
function readFont(value: string | null): StudioFont | undefined {
  const first = value?.split(",")[0].trim().replace(/^["']|["']$/g, "");
  return studioFonts.find(f => f.toLowerCase() === first?.toLowerCase());
}
function readSize(value: string): number | undefined {
  const match = /^(\d+(?:\.\d+)?)(pt|px)$/.exec(value);
  if (!match) return;
  const pt = Number(match[1]) * (match[2] === "px" ? .75 : 1);
  return Math.max(6, Math.min(96, Math.round(pt * 2) / 2));
}
export type StudioParagraph = {
  runs: StudioRun[];
  heading?: 1 | 2;
  bullet?: boolean;
  numbered?: boolean;
  alignment?: "left" | "center" | "right" | "justify";
  indent?: number;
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
      subscript: marks.subscript || tag === "sub" || node.style.verticalAlign === "sub",
      superscript: marks.superscript || tag === "sup" || node.style.verticalAlign === "super",
      strike: marks.strike || ["s", "strike", "del"].includes(tag) || node.style.textDecoration.includes("line-through"),
      href: tag === "a" && /^(https?:|mailto:)/i.test(node.getAttribute("href") ?? "") ? node.getAttribute("href")! : marks.href,
      color: readColor(node.style.color || node.getAttribute("color")) ?? marks.color,
      highlight: readColor(node.style.backgroundColor) ?? marks.highlight,
      font: readFont(node.style.fontFamily || node.getAttribute("face")) ?? marks.font,
      size: readSize(node.style.fontSize) ?? marks.size,
    };
    const align = node.style.textAlign || node.getAttribute("align");
    const nextStyle: Omit<StudioParagraph, "runs"> = { ...style };
    if (tag === "h1") nextStyle.heading = 1;
    if (tag === "h2" || tag === "h3") nextStyle.heading = 2;
    if (tag === "blockquote") nextStyle.indent = Math.min(8, (style.indent ?? 0) + 1);
    if (tag === "li") {
      if (node.parentElement?.tagName.toLowerCase() === "ol") nextStyle.numbered = true;
      else nextStyle.bullet = true;
    }
    if (align === "left" || align === "center" || align === "right" || align === "justify") nextStyle.alignment = align;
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
