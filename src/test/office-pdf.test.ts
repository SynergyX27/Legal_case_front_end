// @vitest-environment node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { PDFDocument, PDFSignature } from "pdf-lib";
import { wordToPdf, excelToPdf, slidesToPdf } from "../lib/office-pdf";
import { defaultWordLayout } from "../lib/studio-word-blocks";
import { sampleRows, sampleSlides } from "../lib/document-studio";
import { exportEditedPdf, inspectPdf } from "../lib/pdf-studio";
import type { CanvasFonts } from "../lib/pdf-canvas";

async function fonts(): Promise<CanvasFonts & { italics: CanvasFonts }> {
  const read=async (name:string)=>new Uint8Array(await readFile(resolve("src/assets/author-fonts",name+".ttf")));
  const pair=async (a:string,b:string)=>({regular:await read(a),bold:await read(b)});
  return {
    sans:await pair("DejaVuSans","DejaVuSans-Bold"),
    serif:await pair("DejaVuSerif","DejaVuSerif-Bold"),
    mono:await pair("DejaVuSansMono","DejaVuSansMono-Bold"),
    italics:{
      sans:await pair("DejaVuSans-Oblique","DejaVuSans-BoldOblique"),
      serif:await pair("DejaVuSerif-Italic","DejaVuSerif-BoldItalic"),
      mono:await pair("DejaVuSansMono-Oblique","DejaVuSansMono-BoldOblique"),
    },
  };
}
it("exports Word, spreadsheet and slides as PDFs and accepts an unsigned signature field",async()=>{
  const bytes=await fonts();
  const word=await wordToPdf("Agreement",[
    {type:"paragraph",paragraph:{heading:1,runs:[{text:"Agreement"}]}},
    {type:"paragraph",paragraph:{alignment:"center",runs:[{text:"Terms",italic:true,highlight:"FFFF00"}]}},
    {type:"break"},
    {type:"paragraph",paragraph:{runs:[{text:"Second page",bold:true,italic:true}]}},
  ],defaultWordLayout,bytes);
  expect(word.name).toBe("Agreement.pdf");
  expect((await PDFDocument.load(await word.arrayBuffer())).getPageCount()).toBe(2);
  const excel=await excelToPdf("Rates",sampleRows,{}, {},bytes);
  const slides=await slidesToPdf("Slides",sampleSlides,bytes);
  expect((await PDFDocument.load(await excel.arrayBuffer())).getPageCount()).toBeGreaterThan(0);
  expect((await PDFDocument.load(await slides.arrayBuffer())).getPageCount()).toBe(2);
  const source=new Uint8Array(await excel.arrayBuffer());
  const signed=await exportEditedPdf(source,[{id:"sig",name:"ClientSignature",kind:"signature",page:0,
    rect:{x:50,y:50,width:190,height:48},value:"",existing:false}],[]);
  const doc=await PDFDocument.load(signed);
  expect(doc.getForm().getField("ClientSignature")).toBeInstanceOf(PDFSignature);
  expect((await inspectPdf(signed)).fields[0].kind).toBe("signature");
},60000);
it("paginates large spreadsheets",async()=>{
  const file=await excelToPdf("Long",Array.from({length:100},(_,i)=>["Row "+i,String(i)]),{}, {},await fonts());
  expect((await PDFDocument.load(await file.arrayBuffer())).getPageCount()).toBeGreaterThan(1);
},60000);
