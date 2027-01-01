import { act, fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SigningPage } from "../routes/sign-document";
import { signingFetch } from "../lib/signing-client";
import { getDocument } from "pdfjs-dist";
vi.mock("../lib/signing-client",()=>({signingFetch:vi.fn()}));
vi.mock("../components/lf/pdf-signature-dialog",()=>({PdfSignatureDialog:({open,onApply}:{open:boolean;onApply:(s:string)=>void})=>open?<button onClick={()=>onApply("data:image/png;base64,TEST")}>Apply signature</button>:null}));
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url",()=>({default:"mock-worker.js"}));
vi.mock("pdfjs-dist",()=>({getDocument:vi.fn(),GlobalWorkerOptions:{}}));
const info={id:"request",title:"Eleven-page agreement",status:"viewed",canSign:true,canView:true,canDownload:false,pageCount:11,fields:[{name:"Second",page:0,rect:{x:10,y:10,width:20,height:10}}]};
const viewport={width:600,height:800,convertToViewportRectangle:()=>[10,10,30,20]};
let complete:()=>void, fail:(reason:Error)=>void;
let renderPage:ReturnType<typeof vi.fn>,drawImage:ReturnType<typeof vi.fn>;
beforeEach(()=>{
 window.history.replaceState({},"","/sign-document?multi=1#"+"a".repeat(64));
 drawImage=vi.fn();
 vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue({drawImage} as unknown as CanvasRenderingContext2D);
 renderPage=vi.fn().mockImplementation(()=>({cancel:vi.fn(),promise:new Promise<void>((resolve,reject)=>{complete=resolve;fail=reject;})}));
 vi.mocked(getDocument).mockReturnValue({promise:Promise.resolve({numPages:11,getPage:vi.fn().mockResolvedValue({getViewport:()=>viewport,render:renderPage}),destroy:vi.fn().mockResolvedValue(undefined)})} as unknown as ReturnType<typeof getDocument>);
 vi.mocked(signingFetch).mockImplementation(async(_access,suffix)=>suffix==="/pdf"?new Response(new Uint8Array([1,2,3])):new Response(JSON.stringify(info)));
});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
it("does not expose a signature field before the PDF page actually finishes rendering",async()=>{
 render(<SigningPage/>);
 await screen.findByText("Rendering document page…");
 expect(screen.getByRole("button",{name:"Create signature"})).toBeDisabled();
 expect(screen.queryByRole("button",{name:"Sign field Second"})).not.toBeInTheDocument();
 await waitFor(()=>expect(renderPage).toHaveBeenCalledTimes(1));
 await act(async()=>complete());
 await screen.findByRole("button",{name:"Sign field Second"});
 expect(screen.getByRole("button",{name:"Create signature"})).toBeEnabled();
 expect(drawImage).toHaveBeenCalledTimes(1);
 expect(screen.getByRole("button",{name:"Download review PDF"})).toBeInTheDocument();
});
it("shows a clear error and blocks signatures if rendering fails, then allows retry",async()=>{
 render(<SigningPage/>);
 await waitFor(()=>expect(renderPage).toHaveBeenCalledTimes(1));
 await act(async()=>fail(new Error("render failure")));
 expect(await screen.findByText(/This page could not be displayed/)).toBeInTheDocument();
 expect(screen.getByRole("button",{name:"Create signature"})).toBeDisabled();
 fireEvent.click(screen.getByRole("button",{name:"Retry page"}));
 await waitFor(()=>expect(renderPage).toHaveBeenCalledTimes(2));
 await act(async()=>complete());
 expect(await screen.findByRole("button",{name:"Sign field Second"})).toBeEnabled();
});

it("requires initials and submits the signer-entered initials and name with consent",async()=>{
 const fields=[...info.fields,{name:"Initials",page:0,kind:"initials",rect:info.fields[0].rect},{name:"Date",page:0,kind:"date",rect:info.fields[0].rect},{name:"Name",page:0,kind:"name",rect:info.fields[0].rect}];
 vi.mocked(signingFetch).mockImplementation(async(_access,suffix)=>{
   if(suffix==="/complete")throw new Error("Test submission captured");
   return suffix==="/pdf"?new Response(new Uint8Array([1,2,3])):new Response(JSON.stringify({...info,fields}));
 });
 render(<SigningPage/>);await waitFor(()=>expect(renderPage).toHaveBeenCalledTimes(1));await act(async()=>complete());
 fireEvent.click(await screen.findByRole("button",{name:"Create signature"}));fireEvent.click(screen.getByRole("button",{name:"Apply signature"}));
 fireEvent.change(screen.getByLabelText("Full name"),{target:{value:"Jane Doe"}});
 fireEvent.click(screen.getByRole("checkbox",{name:/I have reviewed/}));
 expect(screen.getByRole("button",{name:"Finish signing"})).toBeDisabled();
 fireEvent.change(screen.getByLabelText("Initials",{exact:true}),{target:{value:"JD"}});
 expect(screen.getByRole("button",{name:"Finish signing"})).toBeEnabled();
 fireEvent.click(screen.getByRole("button",{name:"Finish signing"}));
 await waitFor(()=>expect(signingFetch).toHaveBeenCalledWith(expect.anything(),"/complete",{name:"Jane Doe",initials:"JD",consent:true,signature:"data:image/png;base64,TEST"}));
});

it("allows multiple checkbox selections and preserves dropdown and radio choices in completion",async()=>{
 const rect=info.fields[0].rect,fields=[...info.fields,
  {name:"Extras",page:0,kind:"signerCheckbox",rect,rule:{required:true,label:"Select services",options:["Windows","Floors","Walls"]}},
  {name:"Service",page:0,kind:"dropdown",rect,rule:{required:true,label:"Service level",options:["Basic","Premium"]}},
  {name:"Plan",page:0,kind:"radio",rect,rule:{required:true,options:["Monthly","Weekly"]}},
 ];
 vi.mocked(signingFetch).mockImplementation(async(_access,suffix)=>{
  if(suffix==="/complete")throw new Error("Test submission captured");
  return suffix==="/pdf"?new Response(new Uint8Array([1,2,3])):new Response(JSON.stringify({...info,fields}));
 });
 render(<SigningPage/>);await waitFor(()=>expect(renderPage).toHaveBeenCalledTimes(1));await act(async()=>complete());
 fireEvent.click(screen.getByRole("button",{name:"Create signature"}));fireEvent.click(screen.getByRole("button",{name:"Apply signature"}));
 fireEvent.change(screen.getByLabelText("Full name"),{target:{value:"Jane Doe"}});
 fireEvent.change(screen.getByLabelText("Service level"),{target:{value:"Premium"}});
 fireEvent.click(screen.getByRole("radio",{name:"Weekly"}));
 fireEvent.click(screen.getByRole("checkbox",{name:/I have reviewed/}));
 expect(screen.getByRole("button",{name:"Finish signing"})).toBeDisabled();
 fireEvent.click(screen.getByRole("checkbox",{name:"Windows"}));fireEvent.click(screen.getByRole("checkbox",{name:"Floors"}));
 expect(screen.getByRole("checkbox",{name:"Windows"})).toBeChecked();
 expect(screen.getByRole("checkbox",{name:"Floors"})).toBeChecked();
 fireEvent.click(screen.getByRole("button",{name:"Finish signing"}));
 await waitFor(()=>expect(signingFetch).toHaveBeenCalledWith(expect.anything(),"/complete",expect.objectContaining({values:{Extras:["Windows","Floors"],Service:"Premium",Plan:"Weekly"}})));
});

it("uses theme-aware signing panels in dark mode while retaining the PDF canvas",async()=>{
 document.documentElement.classList.add("dark");
 try{
  render(<SigningPage/>);await waitFor(()=>expect(renderPage).toHaveBeenCalledTimes(1));await act(async()=>complete());
  const panel=screen.getByText(/Your assigned signing fields/).parentElement;
  expect(panel).toHaveClass("bg-card","text-card-foreground");
  expect(screen.getByRole("main")).toHaveClass("bg-background","text-foreground");
  expect(screen.getByRole("button",{name:"Sign field Second"})).toHaveStyle({backgroundColor:"#eaf2fa",color:"#173653"});
 }finally{document.documentElement.classList.remove("dark");}
});
