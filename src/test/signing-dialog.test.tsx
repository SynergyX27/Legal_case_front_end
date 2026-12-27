import { useState } from "react";
import { fireEvent,render,screen,waitFor } from "@testing-library/react";
import { expect,it,vi,beforeEach } from "vitest";
import { SendSigningDialog } from "../components/lf/send-signing-dialog";
import { api } from "../lib/api";
vi.mock("../lib/api",()=>({api:vi.fn()}));
beforeEach(()=>{
  vi.mocked(api).mockReset().mockImplementation(async path=>path.endsWith("/options")?
    {users:[{id:"owner",name:"Business Owner",email:"owner@example.com",role:"owner"}],clients:[{id:"c",name:"Example Client"}],cases:[{id:"case1",number:"CASE-001",clientId:"c"},{id:"case2",number:"CASE-002",clientId:"c"}]}:
    {id:"request",sent:2,failed:0});
});
function Workspace({hasSignature}:{hasSignature:boolean}){
  const [open,setOpen]=useState(false);
  return <div style={{position:"fixed",inset:0,zIndex:80}}>
    <button onClick={()=>setOpen(true)}>Send for signature</button>
    <SendSigningDialog open={open} onClose={()=>setOpen(false)} title="Agreement" workspaceId="workspace"
      signatureFields={hasSignature?[{name:"Owner signature",page:1},{name:"Client signature",page:2}]:[]}
      hasSignature={hasSignature} prepare={async()=>new File(["pdf"],"Agreement.pdf",{type:"application/pdf"})}/>
  </div>;
}
it("assigns two independently identified recipients to fields and submits ordered signing",async()=>{
  render(<Workspace hasSignature/>);
  fireEvent.click(screen.getByRole("button",{name:"Send for signature"}));
  expect(screen.getByRole("dialog").className).toContain("studio-dialog-content");
  await screen.findByRole("option",{name:/Owner · Business Owner/});
  fireEvent.change(screen.getByLabelText("Find case"),{target:{value:"CASE-002"}});
  expect(screen.queryByRole("option",{name:/CASE-001/})).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Related case (optional)"),{target:{value:"case2"}});
  fireEvent.change(screen.getByLabelText("Select account"),{target:{value:"owner"}});
  fireEvent.click(screen.getByRole("button",{name:"Add signer"}));
  fireEvent.change(screen.getAllByLabelText("Recipient type")[1],{target:{value:"email"}});
  fireEvent.change(screen.getByLabelText("Email address"),{target:{value:"client@example.com"}});
  const fields=[screen.getByLabelText("Assign Owner signature"),screen.getByLabelText("Assign Client signature")];
  const [owner,client]=Array.from(fields[0].querySelectorAll("option")).slice(1).map(o=>o.value);
  fireEvent.change(fields[0],{target:{value:owner}});fireEvent.change(fields[1],{target:{value:client}});
  fireEvent.click(screen.getByRole("button",{name:"Send to 2 signer(s)"}));
  await waitFor(()=>expect(api).toHaveBeenCalledWith("/document-studio/send",expect.anything()));
  const call=vi.mocked(api).mock.calls.find(([path])=>path==="/document-studio/send")!;
  expect(JSON.parse(String((call[1]?.body as FormData).get("request")))).toEqual({workspaceId:"workspace",title:"Agreement",caseId:"case2",ordered:true,expirationDays:7,reminderDays:0,notifyNext:true,notifyComplete:true,emailSubject:"",emailMessage:"",expirationWarningDays:0,attachCompletedPdf:false,fieldRules:{},signers:[{userId:"owner",fields:["Owner signature"]},{email:"client@example.com",fields:["Client signature"]}]});
  expect(await screen.findByRole("status")).toHaveTextContent("2 link(s) sent");
});
it("requires an unsigned signature field",async()=>{
  render(<Workspace hasSignature={false}/>);
  fireEvent.click(screen.getByRole("button",{name:"Send for signature"}));
  expect(screen.getByRole("alert")).toHaveTextContent("Place signature fields");
  expect(screen.getByRole("button",{name:"Send to 1 signer(s)"})).toBeDisabled();
});

it("saves reusable role-based templates without requiring recipient identities or sending invitations",async()=>{
  render(<Workspace hasSignature/>);
  fireEvent.click(screen.getByRole("button",{name:"Send for signature"}));
  await screen.findByRole("option",{name:/Owner · Business Owner/});
  fireEvent.change(screen.getByLabelText("Related case (optional)"),{target:{value:"case1"}});
  fireEvent.change(screen.getByLabelText("Role label (for templates)"),{target:{value:"Client"}});
  fireEvent.change(screen.getByLabelText("Expires after (days)"),{target:{value:"14"}});
  fireEvent.change(screen.getByLabelText("Automatic reminders"),{target:{value:"3"}});
  fireEvent.change(screen.getByLabelText("Email subject"),{target:{value:"Please review"}});
  fireEvent.click(screen.getByLabelText("Save as reusable signing template"));
  fireEvent.change(screen.getByPlaceholderText("Template name"),{target:{value:"Service agreement"}});
  fireEvent.click(screen.getByRole("button",{name:/^Save$/}));
  await waitFor(()=>expect(api).toHaveBeenCalledWith("/document-studio/templates",expect.anything()));
  const call=vi.mocked(api).mock.calls.find(([path])=>path==="/document-studio/templates")!;
  const data=JSON.parse(String((call[1]?.body as FormData).get("request")));
  expect(data).toMatchObject({name:"Service agreement",expirationDays:14,reminderDays:3,emailSubject:"Please review",roles:[{name:"Client",fields:["Owner signature","Client signature"]}]});
  expect(data).not.toHaveProperty("caseId");
  expect(api).not.toHaveBeenCalledWith("/document-studio/send",expect.anything());
  expect(await screen.findByRole("status")).toHaveTextContent("Template saved");
});

it("resets the case for a new send and supports standalone agreements",async()=>{
  render(<Workspace hasSignature/>);
  fireEvent.click(screen.getByRole("button",{name:"Send for signature"}));
  await screen.findByRole("option",{name:/CASE-001/});
  fireEvent.change(screen.getByLabelText("Related case (optional)"),{target:{value:"case1"}});
  fireEvent.click(screen.getByRole("button",{name:/^Close$/}));
  fireEvent.click(screen.getByRole("button",{name:"Send for signature"}));
  await screen.findByRole("option",{name:/CASE-002/});
  expect(screen.getByLabelText("Related case (optional)")).toHaveValue("");
  fireEvent.change(screen.getByLabelText("Select account"),{target:{value:"owner"}});
  fireEvent.click(screen.getByRole("button",{name:"Send to 1 signer(s)"}));
  await waitFor(()=>expect(api).toHaveBeenCalledWith("/document-studio/send",expect.anything()));
  const call=vi.mocked(api).mock.calls.find(([path])=>path==="/document-studio/send")!;
  expect(JSON.parse(String((call[1]?.body as FormData).get("request"))).caseId).toBeNull();
});

it("inherits configured options, required status and field sources from the PDF editor",async()=>{
 const prepare=vi.fn(async()=>new File(["pdf"],"Agreement.pdf",{type:"application/pdf"}));
 render(<SendSigningDialog open onClose={()=>{}} title="Choice agreement" workspaceId="workspace" hasSignature prepare={prepare}
  signatureFields={[
   {name:"Signature",page:1,kind:"signature"},
   {name:"Service",page:1,kind:"dropdown",rule:{required:true,label:"Service type",options:["Lawn","Cleanup"]}},
   {name:"Extras",page:1,kind:"signerCheckbox",rule:{required:false,options:["Windows","Floors"]}},
   {name:"Company",page:1,kind:"company",rule:{required:true,source:"client.company"}}
  ]}/>);
 await screen.findByRole("option",{name:/Owner · Business Owner/});
 expect(screen.getAllByLabelText("Option 1").map(v=>(v as HTMLInputElement).value)).toEqual(["Lawn","Windows"]);
 expect(screen.getByLabelText("Checkbox type")).toHaveValue("multiple");
 expect(screen.getByLabelText("Automatically populate from")).toHaveValue("client.company");
 fireEvent.change(screen.getByLabelText("Select account"),{target:{value:"owner"}});
 fireEvent.click(screen.getByRole("button",{name:"Send to 1 signer(s)"}));
 await waitFor(()=>expect(api).toHaveBeenCalledWith("/document-studio/send",expect.anything()));
 const call=vi.mocked(api).mock.calls.find(([path])=>path==="/document-studio/send")!;
 const data=JSON.parse(String((call[1]?.body as FormData).get("request")));
 expect(data.fieldRules).toEqual({Service:{required:true,label:"Service type",options:["Lawn","Cleanup"]},Extras:{required:false,options:["Windows","Floors"]},Company:{required:true,source:"client.company"}});
 expect(prepare).toHaveBeenCalledWith(data.fieldRules);
});
