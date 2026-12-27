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

it("preserves field configuration after PDF save, reopen, and edit of an existing widget",async()=>{
 const source=await PDFDocument.create();source.addPage([600,800]);
 const bytes=await source.save();
 const specs=[
  field({name:"Service",kind:"dropdown",value:"",rule:{label:"Service selection",required:true,options:[" Lawn ","Repairs"]}}),
  field({name:"Level",kind:"radio",value:"",rule:{required:false,options:["Basic","Premium"]}}),
  field({name:"Extras",kind:"signerCheckbox",value:"",rule:{label:"Choose extras",required:true,options:["A","B","C"]}}),
  field({name:"Accept",kind:"signerCheckbox",value:"",rule:{label:"Accept terms",required:false}}),
  field({name:"Company",kind:"company",value:"",rule:{required:true,source:"client.company"}}),
  field({name:"Job",kind:"jobTitle",value:"",rule:{required:true,source:"signer.title"}}),
  field({name:"Notes",kind:"signerText",value:"",rule:{required:false}}),
 ];
 const exported=await exportEditedPdf(bytes,specs,[]);
 const first=await inspectPdf(exported);
 expect(first.fields.find(f=>f.name==="Service")?.rule).toEqual({required:true,label:"Service selection",options:["Lawn","Repairs"]});
 expect(first.fields.find(f=>f.name==="Extras")?.rule?.options).toEqual(["A","B","C"]);
 expect(first.fields.find(f=>f.name==="Accept")?.rule).toEqual({required:false,label:"Accept terms"});
 expect(first.fields.find(f=>f.name==="Company")?.rule?.source).toBe("client.company");
 expect(first.fields.find(f=>f.name==="Job")?.rule?.source).toBe("signer.title");
 expect(first.fields.find(f=>f.name==="Notes")?.rule?.required).toBe(false);
 const revised=first.fields.map(f=>f.name==="Service"?{...f,rule:{required:false,options:["New","Other"]}}:f);
 const reopened=await inspectPdf(await exportEditedPdf(exported,revised,first.names));
 expect(reopened.fields.find(f=>f.name==="Service")?.rule).toEqual({required:false,options:["New","Other"]});
 expect(reopened.fields.find(f=>f.name==="Level")?.rule?.options).toEqual(["Basic","Premium"]);
});
it("retains incomplete choice fields as drafts but rejects duplicate options",async()=>{
 const pdf=await PDFDocument.create();pdf.addPage([600,800]);const bytes=await pdf.save();
 const values=[field({name:"Choice",kind:"radio",value:"",rule:{required:true,options:["",""]}})];
 expect((await inspectPdf(await exportEditedPdf(bytes,values,[]))).fields[0].rule?.required).toBe(true);
 await expect(exportEditedPdf(bytes,[{...values[0],rule:{required:true,options:["Same","Same"]}}],[])).rejects.toThrow("different");
});
it("replaces an existing unsigned signature widget with a local visible signature without leaving dangling annotations",async()=>{
 const doc=await PDFDocument.create();doc.addPage([600,800]);
 const initial=await exportEditedPdf(await doc.save(),[field({name:"Signature",kind:"signature",value:""})],[]);
 const info=await inspectPdf(initial);
 const signed=await exportEditedPdf(initial,info.fields.map(f=>({...f,value:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN4gAAAAASUVORK5CYII="})),info.names);
 const result=await PDFDocument.load(signed);
 expect(result.getForm().getFields()).toHaveLength(0);
 expect(result.getPages().every(p=>(p.node.Annots()?.asArray()||[]).every(a=>result.context.lookup(a)))).toBe(true);
});
