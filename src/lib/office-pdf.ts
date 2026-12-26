import sansRegularUrl from "@/assets/author-fonts/DejaVuSans-Oblique.ttf?url";
import sansBoldUrl from "@/assets/author-fonts/DejaVuSans-BoldOblique.ttf?url";
import serifRegularUrl from "@/assets/author-fonts/DejaVuSerif-Italic.ttf?url";
import serifBoldUrl from "@/assets/author-fonts/DejaVuSerif-BoldItalic.ttf?url";
import monoRegularUrl from "@/assets/author-fonts/DejaVuSansMono-Oblique.ttf?url";
import monoBoldUrl from "@/assets/author-fonts/DejaVuSansMono-BoldOblique.ttf?url";
import { PDFDocument, type PDFPage, type PDFFont } from "pdf-lib";
import { embedCanvasFonts, loadCanvasFonts, type CanvasFonts } from "./pdf-canvas";
import { hexColor } from "./pdf-workspace-marks";
import { cellValue, slideBodyStyle, slideTitleStyle, type Slide } from "./document-studio";
import { cellStyle, formatCellDisplay, type OfficeTextStyle, type SheetStyles } from "./studio-office-style";
import { wordPageSize, type WordBlock, type WordLayout } from "./studio-word-blocks";
import type { StudioRun } from "./studio-rich-text";

type BaseFonts = Awaited<ReturnType<typeof embedCanvasFonts>>;
type Fonts = BaseFonts & { italics?: BaseFonts };
type OfficeFontBytes = CanvasFonts & { italics?: CanvasFonts };
const italicUrls = {sans: {regular: sansRegularUrl, bold: sansBoldUrl},serif: {regular: serifRegularUrl, bold: serifBoldUrl},mono: {regular: monoRegularUrl, bold: monoBoldUrl}};
async function loadItalics(): Promise<CanvasFonts> {
  const pair=async (p:{regular:string;bold:string})=>{
    const read=async (url:string)=>{const response=await fetch(url);if(!response.ok) throw new Error("Could not load PDF fonts.");return new Uint8Array(await response.arrayBuffer());};
    return {regular:await read(p.regular),bold:await read(p.bold)};
  };
  return {sans:await pair(italicUrls.sans),serif:await pair(italicUrls.serif),mono:await pair(italicUrls.mono)};
}
type Style = { size?: number; color?: string; bold?: boolean; font?: string; underline?: boolean; italic?: boolean; highlight?: string };
function fontFor(fonts: Fonts, style: Style): PDFFont {
  const family = /courier|mono/i.test(style.font ?? "") ? "mono" : /georgia|times/i.test(style.font ?? "") ? "serif" : "sans";
  const familyFonts = style.italic && fonts.italics ? fonts.italics[family] : fonts[family];
  return style.bold ? familyFonts.bold : familyFonts.regular;
}
function linesFor(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  for (const para of text.replace(/\r/g,"").split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? line+" "+word : word;
      if (font.widthOfTextAtSize(next,size) <= width) { line=next; continue; }
      if (line) { lines.push(line); line=""; }
      for (const c of word) {
        if (line && font.widthOfTextAtSize(line+c,size)>width) { lines.push(line); line=""; }
        line+=c;
      }
    }
    lines.push(line);
  }
  return lines;
}
function drawLine(page: PDFPage, text: string, x: number, y: number, style: Style, fonts: Fonts) {
  if (!text) return;
  const size = Math.max(6, Math.min(96, style.size ?? 11)), font = fontFor(fonts,style), color = hexColor(style.color ? "#"+style.color.replace(/^#/,"") : "#243b4c");
  if(style.highlight) page.drawRectangle({x,y:y-2,width:font.widthOfTextAtSize(text,size),height:size+3,color:hexColor("#"+style.highlight.replace(/^#/,""))});
  page.drawText(text,{x,y,size,font,color});
  if (style.underline) page.drawLine({start:{x,y:y-2},end:{x:x+font.widthOfTextAtSize(text,size),y:y-2},color,thickness:1});
}
function fileFrom(bytes: Uint8Array, name: string) {
  return new File([new Uint8Array(bytes)],(name.trim().replace(/\.pdf$/i,"").replace(/[\\/:*?"<>|]/g,"_") || "Document")+".pdf",{type:"application/pdf"});
}
export function downloadPdf(file: File) {
  const url=URL.createObjectURL(file), a=document.createElement("a");
  a.href=url; a.download=file.name; document.body.append(a); a.click(); a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function setup(bytes?: OfficeFontBytes) {
  const doc=await PDFDocument.create();
  const fonts:Fonts=await embedCanvasFonts(doc,bytes ?? await loadCanvasFonts());
  const italics=bytes ? bytes.italics : await loadItalics();
  if(italics) fonts.italics=await embedCanvasFonts(doc,italics);
  return {doc,fonts};
}
export async function wordToPdf(name: string, blocks: WordBlock[], layout: WordLayout, bytes?: OfficeFontBytes) {
  const {doc,fonts}=await setup(bytes), dim=wordPageSize(layout), w=dim.width/20,h=dim.height/20, margin=dim.margin/20;
  let page=doc.addPage([w,h]), y=h-margin;
  const next=()=>{page=doc.addPage([w,h]);y=h-margin;};
  const room=(height:number)=>{if(y-height<margin) next();};
  const paragraph=(runs: StudioRun[], heading?: number, prefix="", alignment="left")=>{
    const base=heading===1?24:heading===2?18:11;
    let x=margin, lineHeight=base*1.3, line: {text:string; style:Style; width:number}[]=[];
    const flush=()=>{
      room(lineHeight);
      const lineWidth=line.reduce((n,s)=>n+s.width,0);
      x=margin+(alignment==="center"?(w-2*margin-lineWidth)/2:alignment==="right"?w-2*margin-lineWidth:0);
      for(const seg of line) { drawLine(page,seg.text,x,y-seg.style.size!,seg.style,fonts); x+=seg.width; }
      y-=lineHeight; x=margin; line=[]; lineHeight=base*1.3;
    };
    for(const run of (prefix?[{text:prefix},...runs]:runs)) {
      const style:Style={size:Math.max(6,Math.min(72,run.size ?? base)),bold:run.bold || !!heading,font:run.font,color:run.color,underline:run.underline,italic:run.italic,highlight:run.highlight};
      const font=fontFor(fonts,style), size=style.size!;
      for(const token of run.text.split(/(\n|\s+)/).filter(Boolean)) {
        if(token.includes("\n")) {flush();continue;}
        const text=/^\s+$/.test(token)?" ":token;
        if(text===" " && !line.length) continue;
        const parts=font.widthOfTextAtSize(text,size)>w-2*margin ? Array.from(text) : [text];
        for(const part of parts) {
          const width=font.widthOfTextAtSize(part,size);
          if(x+line.reduce((n,s)=>n+s.width,0)+width>w-margin && line.length) flush();
          if(part===" " && !line.length) continue;
          line.push({text:part,style,width});lineHeight=Math.max(lineHeight,size*1.3);
        }
      }
    }
    if(line.length) flush(); else if(!runs.some(r=>r.text)) {room(base*1.3);y-=base*1.3;}
    y-=5;
  };
  for(const block of blocks) {
    if(block.type==="break") {next();continue;}
    if(block.type==="paragraph") {
      const p=block.paragraph; paragraph(p.runs,p.heading,p.bullet?"• ":p.numbered?"1. ":"",p.alignment);
    } else if(block.type==="table") {
      const columns=Math.max(1,...block.rows.map(row=>row.length)), cw=(w-2*margin)/columns;
      for(const row of block.rows) {
        const cells=Array.from({length:columns},(_,i)=>{
          const paragraphs=row[i]??[], run=paragraphs[0]?.runs[0];
          const style:Style={size:Math.max(8,Math.min(18,run?.size??11)),font:run?.font,bold:run?.bold,
            italic:run?.italic,color:run?.color,underline:run?.underline};
          const text=paragraphs.map(p=>p.runs.map(r=>r.text).join("")).join("\n");
          return {style,lines:linesFor(text,fontFor(fonts,style),style.size!,cw-8)};
        });
        const height=Math.max(22,...cells.map(c=>c.lines.length*c.style.size!*1.25+8));
        if(height>h-2*margin) throw new Error("A table row is too tall for PDF. Split the row first.");
        room(height);
        cells.forEach((c,i)=>{
          const x=margin+i*cw;
          page.drawRectangle({x,y:y-height,width:cw,height,borderColor:hexColor("#aab8c4"),borderWidth:.6});
          c.lines.forEach((line,j)=>drawLine(page,line,x+4,y-4-c.style.size!-j*c.style.size!*1.25,c.style,fonts));
        });
        y-=height;
      }
      y-=8;
    } else {
      const match=/^data:image\/(png|jpeg);base64,/.exec(block.data);
      if(!match) throw new Error("Unsupported image.");
      const image=match[1]==="png"?await doc.embedPng(block.data):await doc.embedJpg(block.data);
      const scale=Math.min((block.width || image.width)*.75/image.width,(w-2*margin)/image.width,(h-2*margin)/image.height);
      const iw=image.width*scale, ih=image.height*scale;room(ih);
      page.drawImage(image,{x:margin,y:y-ih,width:iw,height:ih});y-=ih+8;
    }
  }
  doc.setTitle(name);return fileFrom(await doc.save(),name);
}

export async function excelToPdf(name:string, rows:string[][], styles:SheetStyles, widths:Record<number,number>, bytes?:CanvasFonts) {
  const {doc,fonts}=await setup(bytes), w=792,h=612, margin=28, usable=w-margin*2;
  const lastRow=Math.max(0,...rows.map((r,i)=>r.some(v=>v.trim())?i:0));
  const cols=Math.max(1,...rows.slice(0,lastRow+1).map(r=>r.reduce((n,v,i)=>v.trim()?i+1:n,0)));
  const groups:number[][]=[]; let group:number[]=[], total=0;
  const width=(c:number)=>Math.min(usable,Math.max(48,Math.min(300,(widths[c]??23)*6)));
  for(let c=0;c<cols;c++) {if(group.length && total+width(c)>usable){groups.push(group);group=[];total=0;}group.push(c);total+=width(c);}
  if(group.length) groups.push(group);
  for(const columns of groups) {
    let page=doc.addPage([w,h]), y=h-margin;
    const drawRow=(r:number, repeat=false)=>{
      const cells=columns.map(c=>{
        const style=cellStyle(styles,r,c), size=Math.max(8,Math.min(18,style.size??11)), font=fontFor(fonts,style);
        const text=formatCellDisplay(cellValue(rows,r,c),style.format);
        return {c,style,size,font,lines:linesFor(text,font,size,width(c)-8)};
      });
      const rh=Math.max(22,...cells.map(c=>c.lines.length*c.size*1.25+8));
      if(rh>h-2*margin-30) throw new Error("A spreadsheet row is too tall for PDF. Shorten its text or split the row.");
      if(y-rh<margin && !repeat) {page=doc.addPage([w,h]);y=h-margin;if(r>0) drawRow(0,true);}
      let x=margin;
      for(const cell of cells) {
        const cw=width(cell.c), bottom=y-rh;
        page.drawRectangle({x,y:bottom,width:cw,height:rh,color:hexColor(cell.style.fill??"#ffffff"),borderColor:hexColor("#d4dce3"),borderWidth:.5});
        cell.lines.forEach((line,i)=>{
          const tw=cell.font.widthOfTextAtSize(line,cell.size);
          const offset=cell.style.align==="center"?(cw-8-tw)/2:cell.style.align==="right"?cw-8-tw:0;
          drawLine(page,line,x+4+Math.max(0,offset),y-4-cell.size-i*cell.size*1.25,{...cell.style,size:cell.size},fonts);
        });
        x+=cw;
      }
      y-=rh;
    };
    for(let r=0;r<=lastRow;r++) drawRow(r);
  }
  doc.setTitle(name);return fileFrom(await doc.save(),name);
}

export async function slidesToPdf(name:string, slides:Slide[], bytes?:CanvasFonts) {
  const {doc,fonts}=await setup(bytes), w=960,h=540;
  for(const slide of slides) {
    const page=doc.addPage([w,h]);
    page.drawRectangle({x:0,y:0,width:w,height:h,color:hexColor(slide.background??"#f2f7f7")});
    const box=(text:string,x:number,y:number,bw:number,bh:number,style:OfficeTextStyle)=>{
      const size=Math.max(8,Math.min(72,style.size)), font=fontFor(fonts,style);
      const lines=linesFor(text,font,size,bw);
      if(lines.length*size*1.25>bh+2) throw new Error("Slide text exceeds its box. Resize the box or reduce the font size.");
      lines.forEach((line,i)=>{
        const tw=font.widthOfTextAtSize(line,size), offset=style.align==="center"?(bw-tw)/2:style.align==="right"?bw-tw:0;
        drawLine(page,line,x+offset,h-y-size-i*size*1.25,{...style,size},fonts);
      });
    };
    box(slide.title,50,40,850,80,slide.titleStyle??slideTitleStyle());
    box(slide.body,50,145,850,320,slide.bodyStyle??slideBodyStyle());
    for(const el of slide.elements??[]) {
      const x=el.x*72,y=el.y*72,bw=el.w*72,bh=el.h*72;
      if(el.kind==="text") box(el.text,x,y,bw,bh,el.style);
      else if(el.kind==="rectangle") page.drawRectangle({x,y:h-y-bh,width:bw,height:bh,color:hexColor(el.fill)});
      else page.drawEllipse({x:x+bw/2,y:h-y-bh/2,xScale:bw/2,yScale:bh/2,color:hexColor(el.fill)});
    }
  }
  doc.setTitle(name);return fileFrom(await doc.save(),name);
}
