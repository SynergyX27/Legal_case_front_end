import { render,screen,fireEvent,waitFor } from "@testing-library/react";
import { vi,it,expect,beforeEach } from "vitest";
import { StudioWorkspaces } from "../components/lf/studio-workspaces";
import { api } from "../lib/api";
vi.mock("../lib/store",()=>({useMe:()=>({role:"owner",status:"Active"})}));
vi.mock("../components/lf/document-studio",()=>({DocumentStudio:()=>null}));
vi.mock("../lib/api",()=>({api:vi.fn()}));
const w={id:"work",name:"Agreement",clientId:"client",caseId:"case",clientName:"Customer",caseNumber:"CASE-001",createdAt:"2026-12-27T00:00:00Z",updatedAt:"2026-12-27T00:00:00Z",fileCount:0,pendingCount:0};
beforeEach(()=>{vi.mocked(api).mockReset().mockImplementation(async(path,options)=>{
 if(path.endsWith("/options"))return {clients:[{id:"client",name:"Customer"}],cases:[{id:"case",clientId:"client",number:"CASE-001"}],users:[]};
 if(path.endsWith("/workspaces")&&options?.method==="POST")return {id:w.id};
 if(path.endsWith("/workspaces"))return {workspaces:[]};
 if(path.endsWith("/workspaces/work"))return {workspace:w,files:[],envelopes:[]};
 throw new Error("Unexpected API path");
});});
it("creates a workspace with optional case and inferred client and opens its saved-work list",async()=>{
 render(<StudioWorkspaces/>);
 await screen.findByText("Create your first workspace");
 fireEvent.click(screen.getAllByRole("button",{name:"New workspace"})[0]);
 fireEvent.change(screen.getByPlaceholderText("e.g. Customer service agreement"),{target:{value:"Agreement"}});
 await screen.findByRole("option",{name:"CASE-001"});
 fireEvent.change(screen.getByLabelText("Related case (optional)",{selector:"select"}),{target:{value:"case"}});
 fireEvent.click(screen.getByRole("button",{name:"Create workspace"}));
 await waitFor(()=>expect(api).toHaveBeenCalledWith("/document-studio/workspaces",{method:"POST",body:{name:"Agreement",clientId:"client",caseId:"case"}}));
 expect(await screen.findByRole("heading",{name:"Agreement"})).toBeInTheDocument();
 expect(screen.getByText("Customer · Case CASE-001")).toBeInTheDocument();
 expect(screen.getByRole("button",{name:"New document"})).toBeEnabled();
});
