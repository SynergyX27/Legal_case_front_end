import {afterEach,expect,it,vi} from "vitest";
import {cleanup,render,screen,fireEvent,within,waitFor} from "@testing-library/react";
import {CrewProfileKpi} from "../components/taskboard/crew-standing";
const mocks=vi.hoisted(()=>({api:vi.fn(),me:{role:"manager",status:"Active",permissions:{"kpi.manage":false}}}));
vi.mock("@/lib/api",()=>({api:mocks.api}));
vi.mock("@/lib/store",()=>({useMe:()=>mocks.me}));
vi.mock("sonner",()=>({toast:{success:vi.fn(),error:vi.fn()}}));
afterEach(()=>{cleanup();vi.clearAllMocks();mocks.me.permissions["kpi.manage"]=false;});
it("shows recorded KPI increases and history in the profile summary",async()=>{
 mocks.api.mockResolvedValue({score:95,baseScore:75,adjustment:20,status:"Active",color:"#16834a",
  metrics:{quality:100},history:[
   {id:"a",kind:"adjustment",amount:"20",reason:"Excellent work",created_at:"2026-12-23T12:00:00Z"},
   {id:"b",kind:"settings",amount:"0",reason:"Settings updated",created_at:"2026-12-22T12:00:00Z"}
  ]});
 render(<CrewProfileKpi member="crew-1"/>);
 expect(await screen.findByText("+20 / 20 max per adjustment")).toBeInTheDocument();
 expect(mocks.api).toHaveBeenCalledWith("/taskboard/standing/crew-1");
 const history=screen.getByRole("heading",{name:"KPI history"}).closest("section")!;
 expect(within(history).getByText("Excellent work")).toBeInTheDocument();
 expect(within(history).getByText("Settings updated",{selector:"strong"})).toBeInTheDocument();
 fireEvent.click(screen.getByText("KPI metrics"));
 expect(screen.getByText("Work quality approval")).toBeInTheDocument();
});
it("shows an empty state without inventing an increase",async()=>{
 mocks.api.mockResolvedValue({score:75,adjustment:0,status:"Active",color:"#b77900",metrics:{},history:[]});
 render(<CrewProfileKpi member="crew-2"/>);
 expect(await screen.findByText("No manual increase recorded.")).toBeInTheDocument();
 expect(screen.getByText("No standing events recorded.")).toBeInTheDocument();
});
it("allows an authorized manager to adjust KPI with a reason and refreshes history",async()=>{
 mocks.me.permissions["kpi.manage"]=true;
 let saved=false;
 mocks.api.mockImplementation((path:string,options?:{body:{amount:number;reason:string}})=>{
  if(path.endsWith("/adjust")){saved=true;return Promise.resolve({ok:true});}
  return Promise.resolve({score:saved?70:75,adjustment:saved?-5:0,status:"Active",color:"#b77900",metrics:{},
   history:saved?[{id:"new",kind:"adjustment",amount:"-5",reason:"Review correction",created_at:"2026-12-23T12:00:00Z"}]:[]});
 });
 render(<CrewProfileKpi member="crew-3"/>);
 fireEvent.click(await screen.findByRole("button",{name:"Adjust KPI"}));
 fireEvent.change(screen.getByLabelText("Adjust KPI (−20 to +20)"),{target:{value:"-5"}});
 fireEvent.change(screen.getByLabelText("Reason"),{target:{value:"Review correction"}});
 fireEvent.click(screen.getByRole("button",{name:"Apply adjustment"}));
 await waitFor(()=>expect(mocks.api).toHaveBeenCalledWith("/taskboard/standing/crew-3/adjust",{method:"POST",body:{amount:-5,reason:"Review correction"}}));
 expect(await screen.findByText("Review correction")).toBeInTheDocument();
 expect(screen.queryByRole("button",{name:"Apply adjustment"})).not.toBeInTheDocument();
});
it("hides adjustment controls without KPI permission",async()=>{
 mocks.api.mockResolvedValue({score:75,adjustment:0,status:"Active",color:"#b77900",metrics:{},history:[]});
 render(<CrewProfileKpi member="crew-4"/>);
 await screen.findByText("No manual increase recorded.");
 expect(screen.queryByRole("button",{name:"Adjust KPI"})).not.toBeInTheDocument();
});
