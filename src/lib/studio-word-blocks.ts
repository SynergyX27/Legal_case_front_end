import { readStudioParagraphs, type StudioParagraph } from "./studio-rich-text";

export type WordBlock =
  | { type: "paragraph"; paragraph: StudioParagraph }
  | { type: "table"; rows: StudioParagraph[][][] }
  | { type: "image"; data: string; width: number; height: number }
  | { type: "break" };

export type WordPage = "letter" | "a4";
export type WordLayout = { paper: WordPage; landscape: boolean; margin: "normal" | "narrow" | "wide" };
export const defaultWordLayout: WordLayout = { paper: "letter", landscape: false, margin: "normal" };
export function wordPageSize(layout: WordLayout) {
  const [w, h] = layout.paper === "a4" ? [11906, 16838] : [12240, 15840];
  const margin = layout.margin === "narrow" ? 720 : layout.margin === "wide" ? 2160 : 1440;
  return { width: layout.landscape ? h : w, height: layout.landscape ? w : h, margin };
}
export function readWordBlocks(root: HTMLElement): WordBlock[] {
  const blocks: WordBlock[] = [];
  const read = (node: Node) => {
    if (node instanceof HTMLElement && node.hasAttribute("data-word-page-break")) {
      blocks.push({ type: "break" }); return;
    }
    if (node instanceof HTMLTableElement) {
      blocks.push({ type: "table", rows: Array.from(node.rows, row =>
        Array.from(row.cells, cell => readStudioParagraphs(cell))) }); return;
    }
    if (node instanceof HTMLElement && node.matches("img, [data-word-image]")) {
      const img = node instanceof HTMLImageElement ? node : node.querySelector("img");
      if (img && /^data:image\/(png|jpeg);base64,/i.test(img.src)) {
        const w = img.getAttribute("width") ? img.width : img.naturalWidth || 300;
        const h = img.getAttribute("height") ? img.height : img.naturalHeight || 200;
        const scale = Math.min(1, 600 / w, 800 / h);
        blocks.push({ type: "image", data: img.src, width: Math.max(1, Math.round(w * scale)),
          height: Math.max(1, Math.round(h * scale)) });
      }
      return;
    }
    if (node instanceof HTMLElement && node.querySelector("table,img,[data-word-page-break]")) {
      for (const child of node.childNodes) read(child);
      return;
    }
    const wrapper = document.createElement("div");
    wrapper.appendChild(node.cloneNode(true));
    for (const paragraph of readStudioParagraphs(wrapper)) blocks.push({ type: "paragraph", paragraph });
  };
  for (const node of root.childNodes) read(node);
  return blocks.length ? blocks : [{ type: "paragraph", paragraph: { runs: [{ text: "" }] } }];
}

// Only retain document content and supported formatting from an imported DOCX.
export function sanitizeWordHtml(html: string): DocumentFragment {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const fragment = document.createDocumentFragment();
  const allowed = new Set(["P","DIV","H1","H2","H3","B","STRONG","I","EM","U","S","STRIKE","UL","OL","LI","BR","SPAN","A","TABLE","THEAD","TBODY","TR","TD","TH","IMG","BLOCKQUOTE","SUB","SUP"]);
  const copy = (node: Node, target: Node) => {
    if (node.nodeType === Node.TEXT_NODE) { target.appendChild(document.createTextNode(node.textContent ?? "")); return; }
    if (!(node instanceof HTMLElement) || ["SCRIPT","STYLE","IFRAME","OBJECT"].includes(node.tagName)) return;
    if (!allowed.has(node.tagName)) { for (const child of node.childNodes) copy(child, target); return; }
    const el = document.createElement(node.tagName.toLowerCase());
    if (node.tagName === "A") {
      const href = node.getAttribute("href") ?? "";
      if (/^(https?:|mailto:)/i.test(href)) { el.setAttribute("href", href); el.setAttribute("rel", "noopener noreferrer"); }
    }
    if (node.tagName === "IMG") {
      const src = node.getAttribute("src") ?? "";
      if (!/^data:image\/(png|jpeg);base64,/i.test(src)) return;
      el.setAttribute("src", src); el.setAttribute("alt", node.getAttribute("alt") ?? "Document image");
      el.setAttribute("data-word-image", ""); 
    }
    for (const prop of ["color","backgroundColor","fontFamily","fontSize","fontWeight","fontStyle","textDecoration","textAlign"] as const) {
      if (node.style[prop]) el.style[prop] = node.style[prop];
    }
    for (const child of node.childNodes) copy(child, el);
    target.appendChild(el);
  };
  for (const node of parsed.body.childNodes) copy(node, fragment);
  return fragment;
}
