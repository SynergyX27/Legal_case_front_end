// @vitest-environment node
import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName, PDFSignature } from "pdf-lib";
import { clampRect, exportEditedPdf, inspectPdf, validatePdfFields, type PdfStudioField } from "../lib/pdf-studio";

const field = (patch: Partial<PdfStudioField> = {}): PdfStudioField => ({
  id: "new", name: "ClientName", kind: "text", page: 0, rect: { x: 40, y: 100, width: 180, height: 30 },
  value: "Jane Doe", existing: false, ...patch,
});
describe("PDF studio", () => {
  it("clamps fields to the visible page", () => {
    expect(clampRect({ x: -3, y: 200, width: 40, height: 30 }, { x: 0, y: 0, width: 100, height: 100 }))
      .toEqual({ x: 0, y: 70, width: 40, height: 30 });
  });
  it("rejects duplicate or invalid names", () => {
    expect(() => validatePdfFields([field()], ["ClientName"])).toThrow("unique");
    expect(() => validatePdfFields([field({ name: "Bad.name" })], [])).toThrow("periods");
  });
  it("fills existing fields and creates interactive text, checkbox and unsigned signature fields", async () => {
    const source = await PDFDocument.create();
    const p = source.addPage([600, 800]);
    const original = source.getForm().createTextField("Existing");
    original.setText("Before"); original.addToPage(p, { x: 20, y: 700, width: 150, height: 25 });
    const bytes = await source.save();
    const inspection = await inspectPdf(bytes);
    expect(inspection.fields[0]).toMatchObject({ name: "Existing", page: 0, value: "Before", existing: true });
    const fields = [
      { ...inspection.fields[0], value: "After" },
      field(),
      field({ id: "check", name: "Agreed", kind: "checkbox", value: true }),
      field({ id: "sig", name: "Signature", kind: "signature", value: "" }),
    ];
    const result = await PDFDocument.load(await exportEditedPdf(bytes, fields, inspection.names));
    const form = result.getForm();
    expect(form.getTextField("Existing").getText()).toBe("After");
    expect(form.getTextField("ClientName").getText()).toBe("Jane Doe");
    expect(form.getCheckBox("Agreed").isChecked()).toBe(true);
    expect(form.getSignature("Signature")).toBeInstanceOf(PDFSignature);
    expect(form.getSignature("Signature").acroField.dict.has(PDFName.of("V"))).toBe(false);
  });
  it("persists date, signer name and initials as distinct empty signing fields",async()=>{
    const source=await PDFDocument.create();source.addPage([600,800]);
    const bytes=await source.save();
    const result=await exportEditedPdf(bytes,[
      field({name:"SignerDate",kind:"date",value:""}),
      field({name:"SignerName",kind:"name",value:""}),
      field({name:"Initials",kind:"initials",value:""}),
    ],[]);
    const inspection=await inspectPdf(result);
    expect(inspection.fields.map(f=>[f.name,f.kind,f.value])).toEqual([["SignerDate","date",""],["SignerName","name",""],["Initials","initials",""]]);
  });
  it("refuses to rewrite a certified document", async () => {
    const source = await PDFDocument.create(); source.addPage();
    source.catalog.set(PDFName.of("Perms"), source.context.obj({}));
    const bytes = await source.save();
    expect((await inspectPdf(bytes)).restricted).toBeTruthy();
    await expect(exportEditedPdf(bytes, [], [])).rejects.toThrow("digital signature");
  });
});
