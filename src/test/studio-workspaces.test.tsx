import { render,screen,fireEvent,waitFor,cleanup } from "@testing-library/react";
import { vi,it,expect,beforeEach,afterEach } from "vitest";
import { StudioWorkspaces } from "../components/lf/studio-workspaces";
import { api } from "../lib/api";
vi.mock("../lib/store",()=>({useMe:()=>({role:"owner",status:"Active"})}));
vi.mock("../components/lf/document-studio",()=>({DocumentStudio:()=>null}));
vi.mock("../lib/api",()=>({api:vi.fn()}));
vi.mock("../components/lf/document-automation",()=>({DocumentAutomation:({onBack}:{onBack:()=>void})=><div><h1>Automation module</h1><button onClick={onBack}>Back to studio</button></div>}));
vi.mock("../components/lf/studio-dashboard",()=>({StudioDashboard:()=> <div>Agreement report module</div>}));
afterEach(cleanup);
const w={id:"work",name:"Agreement",createdAt:"2026-12-27T00:00:00Z",updatedAt:"2026-12-27T00:00:00Z",fileCount:0,pendingCount:0};
beforeEach(()=>{vi.mocked(api).mockReset().mockImplementation(async(path,options)=>{
 if(path.endsWith("/templates"))return {templates:[]};
 if(path.endsWith("/workspaces")&&options?.method==="POST")return {id:w.id};
 if(path.endsWith("/workspaces"))return {workspaces:[]};
 if(path.endsWith("/workspaces/work"))return {workspace:w,files:[],envelopes:[]};
 throw new Error("Unexpected API path");
});});
it("creates a reusable workspace with only its name",async()=>{
 render(<StudioWorkspaces/>);
 fireEvent.click(screen.getByRole("button",{name:"Open workspaces"}));
 await screen.findByText("Create your first workspace");
 fireEvent.click(screen.getAllByRole("button",{name:"New workspace"})[0]);
 fireEvent.change(screen.getByPlaceholderText("e.g. Client agreements"),{target:{value:"Agreement"}});
 expect(screen.queryByLabelText("Client (optional)")).not.toBeInTheDocument();
 expect(screen.queryByLabelText("Related case (optional)")).not.toBeInTheDocument();
 expect(api).not.toHaveBeenCalledWith("/document-studio/options");
 fireEvent.click(screen.getByRole("button",{name:"Create workspace"}));
 await waitFor(()=>expect(api).toHaveBeenCalledWith("/document-studio/workspaces",{method:"POST",body:{name:"Agreement"}}));
 expect(await screen.findByRole("heading",{name:"Agreement"})).toBeInTheDocument();
 expect(screen.getByRole("heading",{name:"Agreements"})).toBeInTheDocument();
 expect(screen.getByRole("button",{name:"New document"})).toBeEnabled();
});

it("shows individual case links on agreements in the same workspace",async()=>{
 vi.mocked(api).mockImplementation(async path=>{
  if(path.endsWith("/templates"))return {templates:[]};
  if(path.endsWith("/workspaces"))return {workspaces:[w]};
  if(path.endsWith("/workspaces/work"))return {workspace:w,files:[],envelopes:[
    {id:"one",title:"First agreement",caseId:"case1",caseNumber:"CASE-001",caseLinked:true,status:"completed",ordered:true,expiresAt:w.createdAt,signers:[],sourceHash:"test"},
    {id:"two",title:"Second agreement",caseId:"case2",caseNumber:"CASE-002",caseLinked:true,status:"pending",ordered:true,expiresAt:w.createdAt,signers:[],sourceHash:"test"},
    {id:"three",title:"Crew agreement",caseId:null,caseNumber:null,caseLinked:false,status:"completed",ordered:true,expiresAt:w.createdAt,signers:[],sourceHash:"test"}
  ]};
  throw new Error("Unexpected API path");
 });
 render(<StudioWorkspaces/>);
 fireEvent.click(screen.getByRole("button",{name:"Open workspaces"}));
 fireEvent.click(await screen.findByRole("button",{name:/Agreement.*0 documents/}));
 expect(await screen.findByText("Case CASE-001")).toBeInTheDocument();
 expect(screen.getByText("Case CASE-002")).toBeInTheDocument();
 expect(screen.getByText("No linked case")).toBeInTheDocument();
});

it("opens the dashboard first and separates automation, workspaces and agreement reporting",async()=>{
 render(<StudioWorkspaces/>);
 expect(screen.getByRole("heading",{name:"Document Studio"})).toBeVisible();
 expect(screen.queryByText("Create your first workspace")).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole("button",{name:"Open document automation"}));
 expect(screen.getByRole("heading",{name:"Automation module"})).toBeVisible();
 expect(screen.queryByRole("button",{name:"Open workspaces"})).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole("button",{name:"Back to studio"}));
 fireEvent.click(screen.getByRole("button",{name:/Agreement dashboard/}));
 expect(screen.getByText("Agreement report module")).toBeVisible();
 fireEvent.click(screen.getByRole("button",{name:"Document Studio"}));
 fireEvent.click(screen.getByRole("button",{name:"Open workspaces"}));
 expect(await screen.findByRole("heading",{name:"All workspaces"})).toBeVisible();
 expect(screen.queryByText("Agreement report module")).not.toBeInTheDocument();
});
