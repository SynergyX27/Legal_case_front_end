import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {CrewOnboardingWeb,ManageOnboarding,OnboardingReviewDialog} from "@/components/taskboard/configurable-onboarding";
import {api} from "@/lib/api";
import type {User} from "@/lib/domain";
vi.mock("@/lib/api",()=>({api:vi.fn()}));
const owner={id:"owner",role:"owner",status:"Active",name:"Owner"} as User;
const question={id:"q1",text:"Application question",section:"General"};
const app={id:"a",code:"APP 1",name:"Application",required:true,kind:"questions",questions:[question],answers:{},decisions:{},status:"Pending"};
const doc={id:"d",code:"ID",name:"Identification",required:true,kind:"document",questions:[],answers:{},decisions:{},status:"Pending"};
let enrollment:any;
beforeEach(()=>{
 enrollment={member:"crew1",mode:"automatic",color:"Green",submission_status:"Draft",submission_revision:0,items:[structuredClone(app),structuredClone(doc)],trainingRequirements:["Confirm training"],training:[],history:[]};
 vi.mocked(api).mockImplementation(async(path,options)=>{
  if(path==="/onboarding/v2/mine"||path==="/onboarding/v2/office/crew1")return structuredClone(enrollment);
  if(path==="/onboarding/v2/requirements")return [];
  if(path==="/onboarding/v2/items/a/answers"){enrollment.items[0].answers=(options?.body as any).answers;return {ok:true};}
  if(path==="/onboarding/v2/items/d/upload"){enrollment.items[1].file_name="id.png";return {ok:true};}
  if(path==="/onboarding/v2/submit"){enrollment.submission_status="Submitted";enrollment.submission_revision++;enrollment.items.forEach((i:any)=>i.status="Submitted");return {ok:true};}
  if(path==="/onboarding/v2/office/crew1/review"){return {ok:true};}
  throw Error("Unexpected API path "+path);
 });
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("saves questions and documents separately but enables only one final submission",async()=>{
 render(<CrewOnboardingWeb/>);
 expect(await screen.findByRole("button",{name:"Submit for review"})).toBeDisabled();
 fireEvent.click(screen.getByRole("button",{name:/APP 1/}));
 fireEvent.change(screen.getByRole("textbox"),{target:{value:"My answer"}});
 fireEvent.click(screen.getByRole("button",{name:"Save section & return"}));
 await waitFor(()=>expect(screen.getByRole("button",{name:"Submit for review"})).toBeDisabled());
 expect(api).toHaveBeenCalledWith("/onboarding/v2/items/a/answers",{method:"PUT",body:{answers:{q1:"My answer"},submit:false}});
 fireEvent.click(screen.getByRole("button",{name:/ID.*Identification/}));
 const file=document.querySelector("input[type=file]")!;
 fireEvent.change(file,{target:{files:[new File(["image"],"id.png",{type:"image/png"})]}});
 await waitFor(()=>expect(screen.getByRole("button",{name:"Submit for review"})).toBeEnabled());
 expect(api).not.toHaveBeenCalledWith("/onboarding/v2/submit",expect.anything());
 fireEvent.click(screen.getByRole("button",{name:"Submit for review"}));
 expect(await screen.findByText("Awaiting management review")).toBeInTheDocument();
 expect(api).toHaveBeenCalledWith("/onboarding/v2/submit",{method:"POST",body:{}});
});
function prepare(){enrollment.submission_status="Submitted";enrollment.submission_revision=2;enrollment.items[0].answers={q1:"My answer"};enrollment.items[1].file_name="id.png";enrollment.items.forEach((i:any)=>i.status="Submitted");}
it("requires one reason to reject the entire submission, with no training requirement for rejection",async()=>{
 prepare();const onClose=vi.fn(),onReviewed=vi.fn();
 render(<OnboardingReviewDialog member="crew1" name="Crew One" me={owner} onClose={onClose} onReviewed={onReviewed}/>);
 expect(await screen.findByText("Onboarding submitted")).toBeInTheDocument();
 expect(screen.getByRole("button",{name:"Approve onboarding"})).toBeDisabled();
 fireEvent.click(screen.getByRole("button",{name:"Reject submission"}));
 expect(screen.getByRole("button",{name:"Reject submission"})).toBeDisabled();
 fireEvent.change(screen.getByLabelText("Rejection reason"),{target:{value:"Please clarify the application."}});
 fireEvent.click(screen.getByRole("button",{name:"Reject submission"}));
 await waitFor(()=>expect(onClose).toHaveBeenCalled());
 expect(api).toHaveBeenCalledWith("/onboarding/v2/office/crew1/review",{method:"POST",body:{approve:false,reason:"Please clarify the application.",revision:2}});
 expect(onReviewed).toHaveBeenCalled();
});
it("approves once with the existing supervisor checklist and no separate submission page",async()=>{
 prepare(); const onClose=vi.fn();
 render(<OnboardingReviewDialog member="crew1" name="Crew One" me={owner} onClose={onClose} onReviewed={()=>{}}/>);
 fireEvent.click(await screen.findByLabelText("Confirm training"));
 fireEvent.click(screen.getByRole("button",{name:"Approve onboarding"}));
 await waitFor(()=>expect(onClose).toHaveBeenCalled());
 expect(api).toHaveBeenCalledWith("/onboarding/v2/office/crew1/review",{method:"POST",body:{approve:true,training:["Confirm training"],revision:2}});
 cleanup();render(<ManageOnboarding me={owner}/>);
 expect(await screen.findByRole("button",{name:"Add requirement"})).toBeInTheDocument();
 expect(screen.queryByRole("button",{name:/Crew submissions/})).not.toBeInTheDocument();
});
