import {cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {DocumentAutomation} from "@/components/lf/document-automation";
import {api} from "@/lib/api";
import {recipientsForCases,emailEligible,type AutomationItem} from "@/components/lf/automation-delivery";
vi.mock("@/lib/store",()=>({useMe:()=>({id:"owner",role:"owner",status:"Active"})}));
vi.mock("@/components/lf/word-ribbon-studio",()=>({WordRibbonStudio:()=>null}));
vi.mock("@/lib/studio-workspaces",()=>({downloadFile:vi.fn()}));
vi.mock("@/lib/api",()=>({api:vi.fn()}));
const cases=[
 {id:"c1",number:"CASE-1",name:"Tenant One",title:"Case 1",customerName:"Customer One",customerEmail:"one@example.com",customerPhone:"4045550100"},
 {id:"c2",number:"CASE-2",name:"Tenant Two",title:"Case 2",customerName:"Customer Two",customerEmail:"two@example.com"},
 {id:"c3",number:"CASE-3",name:"Tenant Three",title:"Case 3",customerEmail:null}
];
const options={cases,templates:[{id:"tpl",name:"Notice",blocks:[{type:"paragraph",paragraph:{runs:[{text:"(@tscne)"}]}}],layout:{paper:"letter",landscape:false,margin:"normal"},mappings:{}}],collections:[],jobs:[{id:"job",created_at:"2027-01-02T00:00:00Z",total:3,approved:3}],people:[],signatures:[],fields:{tscne:"number"},sources:["number","manual"],canPersist:true,emailEnabled:true};
const item=(id:string,recipient:string|null,extra:Partial<AutomationItem>={}):AutomationItem=>({id,caseId:id==="i1"?"c1":"c2",name:id+".pdf",status:"approved",recipient,customerEmail:id==="i1"?"one@example.com":"two@example.com",emailStatus:null,error:"",emailError:null,signingStatus:null,pdfBytes:1500,...extra});
let records:AutomationItem[];
beforeEach(()=>{
 records=[item("i1","one@example.com"),item("i2",null),item("i3","large@example.com",{pdfBytes:6*1024*1024})];
 vi.mocked(api).mockImplementation(async(path,opts)=>{
  if(path==="/document-automation/options")return options;
  if(path.endsWith("/preflight"))return {missing:[],total:2};
  if(path==="/document-automation/jobs"&&opts?.method==="POST")return {id:"job",total:2};
  if(path.endsWith("/recipients")&&opts?.method==="PATCH"){
   const body=opts.body as {entries:{itemId:string;recipient:string}[]};
   records=records.map(i=>({...i,recipient:body.entries.find(r=>r.itemId===i.id)?.recipient??i.recipient}));return {ok:true};
  }
  if(path.endsWith("/email")&&opts?.method==="POST"){const body=opts.body as {itemIds:string[]};records=records.map(i=>body.itemIds.includes(i.id)?{...i,emailStatus:"pending"}:i);return {ok:true};}
  if(path.endsWith("/jobs/job"))return {items:records};
  throw Error("Unexpected API: "+path);
 });
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe("Automatic customer recipient and generation workflow",()=>{
 it("keeps case recipients distinct, respects explicit blanks, and blocks undeliverable items",()=>{
  expect(recipientsForCases(cases,{c2:"other@example.com",c1:""})).toEqual({c1:"",c2:"other@example.com",c3:""});
  expect(emailEligible(item("i1","one@example.com"))).toBe(true);
  expect(emailEligible(item("i1",null))).toBe(false);
  expect(emailEligible(item("i1","one@example.com",{emailStatus:"sent"}))).toBe(false);
  expect(emailEligible(item("i1","one@example.com",{pdfBytes:6000000}))).toBe(false);
 });
 it("automatically fills case emails, permits editing, and generates with explicit per-case recipients",async()=>{
  render(<DocumentAutomation/>);
  fireEvent.click(await screen.findByRole("button",{name:"Use template"}));
  fireEvent.click(screen.getByLabelText("Select case CASE-1"));
  fireEvent.click(screen.getByLabelText("Select case CASE-2"));
  fireEvent.click(screen.getByRole("button",{name:"Continue"}));
  const a=screen.getByLabelText("Recipient email · CASE-1"),b=screen.getByLabelText("Recipient email · CASE-2");
  expect(a).toHaveValue("one@example.com");expect(b).toHaveValue("two@example.com");
  fireEvent.change(a,{target:{value:"override@example.com"}});expect(b).toHaveValue("two@example.com");
  fireEvent.click(screen.getByRole("button",{name:"Use customer"}));expect(a).toHaveValue("one@example.com");
  fireEvent.change(a,{target:{value:"override@example.com"}});
  fireEvent.change(b,{target:{value:""}});
  fireEvent.click(screen.getByRole("button",{name:"Generate 2 PDFs"}));
  await waitFor(()=>expect(api).toHaveBeenCalledWith("/document-automation/jobs",expect.objectContaining({method:"POST",body:expect.objectContaining({caseIds:["c1","c2"],recipients:{c1:"override@example.com",c2:""}})})));
 });
 it("fills old missing emails, prevents invalid selection and confirms actual recipient addresses before sending",async()=>{
  render(<DocumentAutomation/>);
  await screen.findByRole("button",{name:"Use template"});
  fireEvent.click(screen.getByRole("button",{name:"Generation history"}));
  await screen.findByText("i2.pdf");
  fireEvent.click(screen.getByLabelText("Select i2.pdf"));
  expect(screen.getByRole("button",{name:"Email selected"})).toBeDisabled();
  fireEvent.click(screen.getByRole("button",{name:"Fill missing emails"}));
  let dialog=await screen.findByRole("dialog");
  expect(within(dialog).getByLabelText("Recipient for i2.pdf")).toHaveValue("two@example.com");
  fireEvent.click(within(dialog).getByRole("button",{name:"Save recipients"}));
  await waitFor(()=>expect(api).toHaveBeenCalledWith("/document-automation/jobs/job/recipients",{method:"PATCH",body:{entries:[{itemId:"i2",recipient:"two@example.com"}]}}));
  await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button",{name:"Select email-ready"}));
  fireEvent.click(screen.getByRole("button",{name:"Email selected"}));
  dialog=await screen.findByRole("dialog");
  expect(within(dialog).getByText("one@example.com")).toBeInTheDocument();expect(within(dialog).getByText("two@example.com")).toBeInTheDocument();
  expect(within(dialog).queryByText("large@example.com")).not.toBeInTheDocument();
  expect(api).not.toHaveBeenCalledWith("/document-automation/jobs/job/email",expect.anything());
  fireEvent.click(within(dialog).getByRole("button",{name:"Send 2 emails"}));
  await waitFor(()=>expect(api).toHaveBeenCalledWith("/document-automation/jobs/job/email",{method:"POST",body:{itemIds:["i1","i2"],expectedRecipients:{i1:"one@example.com",i2:"two@example.com"}}}));
 });
});
