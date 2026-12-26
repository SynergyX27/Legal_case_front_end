// @vitest-environment node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { blankCanvas, exportCanvas, newItem, readCanvasProject, type CanvasFonts } from "../lib/pdf-canvas";

async function fonts(): Promise<CanvasFonts> {
  const pair = async (a: string,b: string) => ({
    regular: new Uint8Array(await readFile(resolve("src/assets/author-fonts",a))),
    bold: new Uint8Array(await readFile(resolve("src/assets/author-fonts",b))),
  });
  return {sans:await pair("DejaVuSans.ttf","DejaVuSans-Bold.ttf"),
    serif:await pair("DejaVuSerif.ttf","DejaVuSerif-Bold.ttf"),
    mono:await pair("DejaVuSansMono.ttf","DejaVuSansMono-Bold.ttf")};
}
describe("canvas editing tools", () => {
  it("round trips added tools and exports a clickable link", async () => {
    const d=blankCanvas();
    d.pages[0].items=(["draw","highlight","stamp","link","note","text"] as const).map(k=>newItem(k,612,792));
    const restored=readCanvasProject(JSON.stringify({version:1,design:d}));
    expect(restored.pages[0].items.map(i=>i.kind)).toEqual(["draw","highlight","stamp","link","note","text"]);
    const pdf=await PDFDocument.load(await exportCanvas(restored,await fonts()));
    expect(pdf.getPage(0).node.Annots()?.size()).toBe(1);
  },30000);
  it("rejects unsafe links and malformed drawing projects",()=>{
    const d=blankCanvas();
    d.pages[0].items=[{...newItem("link",612,792),url:"javascript:alert(1)"}];
    expect(()=>readCanvasProject(JSON.stringify({version:1,design:d}))).toThrow("Invalid link");
    d.pages[0].items=[{...newItem("draw",612,792),points:[{x:2,y:0},{x:0,y:0}]}];
    expect(()=>readCanvasProject(JSON.stringify({version:1,design:d}))).toThrow("Invalid drawing");
  });
});
