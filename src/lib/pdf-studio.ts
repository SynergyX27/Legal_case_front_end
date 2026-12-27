import {
  PDFDocument, PDFName, PDFDict, PDFTextField, PDFCheckBox, PDFSignature, PDFHexString, PDFString,
  StandardFonts, rgb, type PDFField,
} from "pdf-lib";

import {customField,cleanFieldRule,fieldRuleError,ruleFromJson,type StudioFieldRule} from "./studio-field-rules";
const RULE_KEY=PDFName.of("RelmmSigningRule");
function readRule(field:PDFField,kind:PdfFieldKind){
 if(!customField(kind))return;
 try {const raw=field.acroField.dict.lookup(RULE_KEY);if(raw instanceof PDFHexString||raw instanceof PDFString)return ruleFromJson(kind,JSON.parse(raw.decodeText()));}catch{}
}

export type SigningFieldKind = "signature" | "date" | "name" | "initials" | "signerText" | "signerCheckbox" | "dropdown" | "radio" | "company" | "jobTitle";
export type PdfFieldKind = "text" | "checkbox" | SigningFieldKind;
export const signingKind=(kind:PdfFieldKind):kind is SigningFieldKind=>!["text","checkbox"].includes(kind);
export const fieldKindLabel=(kind:PdfFieldKind)=>({signature:"Signature",date:"Date signed (UTC)",name:"Signer name",initials:"Initials",text:"Text",checkbox:"Checkbox",signerText:"Signer text",signerCheckbox:"Signer checkbox",dropdown:"Dropdown",radio:"Radio choice",company:"Company name",jobTitle:"Job title"}[kind]);
function extendedKind(field:PDFField):PdfFieldKind|null {
  if(!(field instanceof PDFTextField))return null;
  const tag=field.acroField.dict.get(PDFName.of("RelmmSigningKind"));
  const v=tag instanceof PDFName?tag.asString().slice(1):"";
  return ["date","name","initials","signerText","signerCheckbox","dropdown","radio","company","jobTitle"].includes(v)?v as SigningFieldKind:null;
}
export type PdfRect = { x: number; y: number; width: number; height: number };
export type PdfStudioField = {
  id: string;
  name: string;
  kind: PdfFieldKind;
  page: number;
  rect: PdfRect;
  value: string | boolean;
  existing: boolean;
  readOnly?: boolean;
  rule?: StudioFieldRule;
};
export type PdfInspection = { fields: PdfStudioField[]; names: string[]; restricted?: string };

export async function inspectPdf(bytes: Uint8Array): Promise<PdfInspection> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const acro = doc.catalog.lookup(PDFName.of("AcroForm"));
  if (acro instanceof PDFDict && acro.has(PDFName.of("XFA")))
    return { fields: [], names: [], restricted: "XFA forms are not supported. Use a standard PDF copy." };
  const form = doc.getForm();
  const sourceFields = form.getFields();
  const names = sourceFields.map(f => f.getName());
  const permissions = doc.catalog.lookup(PDFName.of("Perms"));
  const marker = new TextEncoder().encode("/ByteRange");
  const hasByteRange = bytes.some((b, i) => b === marker[0] && marker.every((v, j) => bytes[i + j] === v));
  if (permissions || hasByteRange || sourceFields.some(f => f instanceof PDFSignature && f.acroField.dict.has(PDFName.of("V"))))
    return { fields: [], names, restricted: "This PDF contains a digital signature or certification. Editing could invalidate it. Use an unsigned copy." };
  const fields: PdfStudioField[] = [];
  const pages = doc.getPages();
  for (const field of sourceFields) {
    const kind = field instanceof PDFTextField ? (extendedKind(field)||"text") : field instanceof PDFCheckBox ? "checkbox" :
      field instanceof PDFSignature ? "signature" : null;
    if (!kind) continue;
    const widgets = field.acroField.getWidgets();
    widgets.forEach((widget, index) => {
      const pageRef = widget.P();
      const page = pages.findIndex(p => p.ref === pageRef || p.ref.toString() === pageRef?.toString() ||
        p.node.Annots()?.asArray().some(a => doc.context.lookup(a) === widget.dict));
      if (page < 0) return;
      const rect = widget.getRectangle();
      if (rect.width <= 0 || rect.height <= 0) return;
      fields.push({
        id: "existing:" + field.getName() + ":" + index, name: field.getName(), kind, page, rect,
        value: field instanceof PDFTextField ? field.getText() ?? "" : field instanceof PDFCheckBox ? field.isChecked() : "",
        existing: true, readOnly: field.isReadOnly(), ...(customField(kind)?{rule:readRule(field,kind)}:{}),
      });
    });
  }
  return { fields, names };
}

export function clampRect(rect: PdfRect, box: { x: number; y: number; width: number; height: number }): PdfRect {
  const width = Math.min(Math.max(12, rect.width), box.width);
  const height = Math.min(Math.max(12, rect.height), box.height);
  return {
    width, height,
    x: Math.min(Math.max(box.x, rect.x), box.x + box.width - width),
    y: Math.min(Math.max(box.y, rect.y), box.y + box.height - height),
  };
}

export function validatePdfFields(fields: PdfStudioField[], originalNames: string[]): void {
  const used = new Set(originalNames);
  for (const f of fields.filter(f => !f.existing)) {
    const name = f.name.trim();
    if (!name || name.length>150 || /[.\x00-\x1f]/.test(name)) throw new Error("New field names must be 1–150 characters and cannot contain periods or control characters.");
    if (used.has(name)) throw new Error("Field names must be unique: " + name);
    used.add(name);
  }
}

export async function exportEditedPdf(bytes: Uint8Array, fields: PdfStudioField[], _originalNames: string[]): Promise<Uint8Array> {
  const inspection = await inspectPdf(bytes);
  if (inspection.restricted) throw new Error(inspection.restricted);
  validatePdfFields(fields, inspection.names);
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const form = doc.getForm();
  const pages = doc.getPages();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const handled = new Set<string>();
  for (const f of fields) {
    if (f.readOnly) continue;
    const page = pages[f.page];
    if (!page) throw new Error("A field refers to a missing page.");
    if (f.existing && handled.has(f.name)) continue;
    let field: PDFField | undefined = f.existing ? form.getField(f.name) : undefined;
    if (f.existing) handled.add(f.name);
    const original = f.existing ? inspection.fields.find(x => x.name === f.name) : undefined;
    if (f.existing && (!original || original.readOnly)) continue;
    // Rules are editable even when an existing widget value remains empty.
    if (f.existing && original?.value === f.value && !customField(f.kind)) continue;
    if (signingKind(f.kind)&&f.kind!=="signature") {
      let placeholder=field instanceof PDFTextField?field:undefined;
      if(!f.existing){
        placeholder=form.createTextField(f.name.trim());
        placeholder.addToPage(page,{...f.rect,font,borderColor:rgb(.45,.55,.65),borderWidth:1,backgroundColor:rgb(1,1,1)});
        placeholder.acroField.dict.set(PDFName.of("RelmmSigningKind"),PDFName.of(f.kind));
      }
      if(placeholder&&customField(f.kind)){
        const issue=fieldRuleError(f.kind,f.rule,false);if(issue)throw new Error(f.name+": "+issue);
        placeholder.acroField.dict.set(RULE_KEY,PDFHexString.fromText(JSON.stringify(cleanFieldRule(f.kind,f.rule))));
      }
      continue;
    }
    if (f.kind === "signature") {
      if (typeof f.value === "string" && f.value.startsWith("data:image/png;base64,")) {
        if (field) {
          const dictionaries=new Set([field.acroField.dict,...field.acroField.getWidgets().map(w=>w.dict)]);
          for(const p of pages){const annots=p.node.Annots();if(annots) for(let i=annots.size()-1;i>=0;i--){const ref=annots.get(i);if(ref===field.ref||dictionaries.has(doc.context.lookup(ref) as PDFDict))annots.remove(i);}}
          form.acroForm.removeField(field.acroField);
        }
        const image = await doc.embedPng(f.value);
        // Signatures are visible marks, not certificate-backed digital signatures.
        const widgets = f.existing ? fields.filter(x => x.existing && x.name === f.name) : [f];
        for (const widget of widgets) {
          const r = widget.rect;
          const scale = Math.min(r.width / image.width, r.height / image.height);
          pageFor(pages, widget.page).drawImage(image, {
            x: r.x + (r.width - image.width * scale) / 2, y: r.y + (r.height - image.height * scale) / 2,
            width: image.width * scale, height: image.height * scale,
          });
        }
      } else if (!f.existing) {
        // Create an unsigned PDF signature widget with an empty appearance.
        const signature = form.createTextField(f.name.trim());
        signature.addToPage(page, { ...f.rect, borderColor: rgb(.45, .55, .65), borderWidth: 1, backgroundColor: rgb(1, 1, 1) });
        signature.acroField.dict.set(PDFName.of("FT"), PDFName.of("Sig"));
        signature.acroField.dict.delete(PDFName.of("V"));
      }
      continue;
    }
    if (f.kind === "text") {
      const text = field instanceof PDFTextField ? field : form.createTextField(f.name.trim());
      text.setText(typeof f.value === "string" ? f.value : "");
      if (!f.existing) text.addToPage(page, { ...f.rect, font, borderColor: rgb(.45, .55, .65), borderWidth: 1, backgroundColor: rgb(1, 1, 1) });
      try { text.updateAppearances(font); }
      catch { throw new Error("This text contains characters unsupported by the PDF export font. Use standard Latin characters in text fields."); }
    } else {
      const check = field instanceof PDFCheckBox ? field : form.createCheckBox(f.name.trim());
      if (f.value === true) check.check(); else check.uncheck();
      if (!f.existing) check.addToPage(page, { ...f.rect, borderColor: rgb(.45, .55, .65), borderWidth: 1, backgroundColor: rgb(1, 1, 1) });
      check.updateAppearances();
    }
  }
  return doc.save({ updateFieldAppearances: false });
}
function pageFor(pages: ReturnType<PDFDocument["getPages"]>, index: number) {
  if (!pages[index]) throw new Error("A signature refers to a missing page.");
  return pages[index];
}
