import {afterEach,expect,it,vi} from "vitest";
import {cleanup,render,screen,fireEvent,within} from "@testing-library/react";
import {CrewProfileKpi} from "../components/taskboard/crew-standing";
const mocks=vi.hoisted(()=>({api:vi.fn()}));
vi.mock("@/lib/api",()=>({api:mocks.api}));
vi.mock("@/lib/store",()=>({useMe:()=>({role:"manager"})}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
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
