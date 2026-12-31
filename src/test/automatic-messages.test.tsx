import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {afterEach,expect,it,vi} from "vitest";
import {AutomaticMessages} from "@/components/lf/automatic-messages";
import {api} from "@/lib/api";
vi.mock("@/lib/api",()=>({api:vi.fn()}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("loads templates, previews variable values, saves recipient and push settings, and displays delivery history",async()=>{
 const rule={event:"kpi_recovery",category:"KPI",label:"Daily KPI recovery",title:"Daily recovery",template:"Your KPI increased by {points} points.",variables:["points"],tone:"success",enabled:true,crew:true,office:false,push:false};
 vi.mocked(api).mockImplementation(async(path,options)=>{
  if(path==="/connect/admin/automatic")return [rule];
  if(path==="/connect/admin/automatic/kpi_recovery"&&options?.method==="PUT")return {ok:true};
  if(path.startsWith("/connect/admin/automatic/history?"))return {items:[{id:"1",event:rule.event,subject_name:"Crew",recipient_name:"Crew",channel:"status",title:"Daily recovery",body:"Your KPI increased by 0.5 points.",status:"sent",push_status:"queued",created_at:"2026-12-31T00:00:00Z"}],hasMore:false};
  throw Error("Unexpected API path: "+path);
 });
 render(<AutomaticMessages/>);
 expect(await screen.findByText("Your KPI increased by 0.5 points.")).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText("Message title"),{target:{value:"Great work!"}});
 fireEvent.click(screen.getByLabelText("Assigned manager copy"));
 fireEvent.click(screen.getByLabelText("Mobile push notification"));
 fireEvent.click(screen.getByRole("button",{name:"Save settings"}));
 await waitFor(()=>expect(api).toHaveBeenCalledWith("/connect/admin/automatic/kpi_recovery",{method:"PUT",body:{enabled:true,title:"Great work!",template:rule.template,crew:true,office:true,push:true}}));
 expect(await screen.findByText("Message settings saved.")).toBeInTheDocument();
 fireEvent.click(screen.getByRole("button",{name:"Delivery history"}));
 expect(await screen.findByText("Your KPI increased by 0.5 points.")).toBeInTheDocument();
 expect(screen.getByText("Queued")).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText("Filter delivery status"),{target:{value:"sent"}});
 await waitFor(()=>expect(vi.mocked(api).mock.calls.some(([path])=>path.includes("status=sent"))).toBe(true));
},30000);
