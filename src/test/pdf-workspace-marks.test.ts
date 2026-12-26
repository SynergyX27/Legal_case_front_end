import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName } from "pdf-lib";
import { exportWorkspacePdf, safeLink, type PdfMark } from "@/lib/pdf-workspace-marks";

describe("PDF workspace export", () => {
  it("exports marks and reorders pages while preserving form fields", async () => {
    const doc = await PDFDocument.create();
    const first = doc.addPage([400,600]);
    doc.addPage([500,700]);
    const field = doc.getForm().createTextField("Recipient");
    field.addToPage(first, { x: 20, y: 20, width: 100, height: 25 });
    const bytes = await doc.save();
    const marks: PdfMark[] = [
      { id:"a", page:0, kind:"label", rect:{x:20,y:100,width:180,height:40}, color:"#123456", size:14, value:"Agreement" },
      { id:"b", page:0, kind:"link", rect:{x:20,y:150,width:100,height:25}, color:"#123456", size:12, value:"https://example.com" },
      { id:"c", page:1, kind:"highlight", rect:{x:30,y:30,width:100,height:20}, color:"#ffdd00", size:12, value:"" },
    ];
    const result = await PDFDocument.load(await exportWorkspacePdf(bytes, [], [], marks, [1,0]));
    expect(result.getPage(0).getWidth()).toBe(500);
    expect(result.getPage(1).getWidth()).toBe(400);
    expect(result.getForm().getTextField("Recipient")).toBeTruthy();
    expect(result.getPage(1).node.Annots()?.size()).toBeGreaterThan(0);
  });
  it("rejects unsafe link schemes", () => {
    expect(safeLink("javascript:alert(1)")).toBe("");
    expect(safeLink("https://example.com")).toBe("https://example.com/");
  });
});
