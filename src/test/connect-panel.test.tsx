import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ConnectPanel } from "@/components/lf/connect-panel";
import { api } from "@/lib/api";
vi.mock("@/lib/store", () => ({ useMe: () => ({id:"owner",role:"owner"}) }));
vi.mock("@/lib/api", () => ({api:vi.fn()}));
const boardList = [
  {id:"ga",name:"COX - GA",kind:"crew",direction:"two_way",member_count:2},
  {id:"fl",name:"COX - FL",kind:"crew",direction:"two_way",member_count:2},
];
beforeEach(()=>{
 vi.mocked(api).mockImplementation(async (path)=>{
   if(path==="/connect/admin/boards")return boardList;
   if(path.startsWith("/connect/threads?"))return {items:[
     {id:"ga-thread",kind:"board",board_name:"COX - GA",participant_name:"Georgia crew"},
     {id:"fl-thread",kind:"board",board_name:"COX - FL",participant_name:"Florida crew"},
   ],hasMore:false,nextOffset:2};
   if(path.endsWith("/messages"))return {messages:[],canSend:true,hasOlder:false};
   if(path.endsWith("/members")||path.startsWith("/connect/admin/users"))return [];
   throw Error("Unexpected API path: "+path);
 });
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("selects a board before listing conversations, clears chat on switch, and preserves attachment controls",async()=>{
 render(<ConnectPanel/>);
 const chooser=await screen.findByLabelText("Choose a board or channel");
 await waitFor(()=>expect(chooser).not.toBeDisabled());
 expect(screen.queryByText("Georgia crew")).not.toBeInTheDocument();
 fireEvent.change(chooser,{target:{value:"board:COX - GA"}});
 fireEvent.click(await screen.findByRole("button",{name:/Georgia crew/}));
 expect(await screen.findByRole("button",{name:"Capture photo"})).toBeInTheDocument();
 expect(screen.getByLabelText("Attach files")).toBeInTheDocument();
 expect(screen.queryByText("Florida crew")).not.toBeInTheDocument();
 fireEvent.change(chooser,{target:{value:"board:COX - FL"}});
 expect(await screen.findByText("Florida crew")).toBeInTheDocument();
 expect(screen.queryByText("Georgia crew")).not.toBeInTheDocument();
 expect(screen.queryByRole("button",{name:"Capture photo"})).not.toBeInTheDocument();
});
it("opens a board's conversations directly from the board management form",async()=>{
 render(<ConnectPanel/>);
 fireEvent.click(screen.getByRole("button",{name:"Communication boards"}));
 fireEvent.click(await screen.findByRole("button",{name:/COX - GA/}));
 await waitFor(()=>expect(screen.getByRole("button",{name:"View conversations"})).not.toBeDisabled());
 fireEvent.click(screen.getByRole("button",{name:"View conversations"}));
 expect(await screen.findByText("Georgia crew")).toBeInTheDocument();
 expect(screen.queryByText("Florida crew")).not.toBeInTheDocument();
});

it("loads previously sent announcements and refreshes history after sending", async()=>{
 const previous={id:"old",body:"Previous PSA",sentAt:"2026-12-30T12:00:00Z",senderName:"Owner",recipientCount:4,hiddenCount:0};
 const sent={id:"new",body:"New PSA",sentAt:"2026-12-31T12:00:00Z",senderName:"Owner",recipientCount:2,hiddenCount:0};
 let items=[previous];
 vi.mocked(api).mockImplementation(async(path,options)=>{
  if(path==="/connect/admin/announcements"&&options?.method==="POST"){
    items=[sent,previous];return {recipientCount:2};
  }
  if(path.startsWith("/connect/admin/announcements?"))return {items,nextOffset:items.length,hasMore:false};
  if(path.startsWith("/connect/admin/users"))return [];
  if(path==="/connect/admin/boards")return boardList;
  if(path.startsWith("/connect/threads?"))return {items:[],nextOffset:0,hasMore:false};
  throw Error("Unexpected API path: "+path);
 });
 render(<ConnectPanel/>);
 fireEvent.click(screen.getByRole("button",{name:"Announcements"}));
 expect(await screen.findByText("Previous PSA")).toBeInTheDocument();
 expect(screen.getByText("4 recipients")).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText("Announcement"),{target:{value:"New PSA"}});
 fireEvent.click(screen.getByRole("button",{name:"Send announcement"}));
 expect(await screen.findByText("2 recipients")).toBeInTheDocument();
 expect(screen.getByText("New PSA")).toBeInTheDocument();
 expect(screen.getByText("Previous PSA")).toBeInTheDocument();
});
it("shows assignment cards independently of board conversations and opens their shared thread",async()=>{
 vi.mocked(api).mockImplementation(async(path)=>{
  if(path==="/connect/admin/boards")return boardList;
  if(path.startsWith("/connect/threads?"))return {items:[{id:"board",kind:"board",board_name:"COX - GA",participant_name:"Georgia crew"}],nextOffset:1,hasMore:false};
  if(path.startsWith("/connect/site-groups?"))return {items:[{id:"a1",title:"Assignment Alpha",status:"Scheduled",crewCount:2},{id:"a2",title:"Assignment Beta",status:"Completed",crewCount:1}],nextOffset:2,hasMore:false};
  if(path==="/connect/assignments/a1/channels")return {id:"a1",title:"Assignment Alpha",status:"Scheduled",closed:false,group:{id:"shared-alpha",kind:"site",assignment_id:"a1",assignment_title:"Assignment Alpha"},walkies:[]};
  if(path==="/connect/threads/shared-alpha/messages")return {messages:[],canSend:true,hasOlder:false};
  throw Error("Unexpected API path: "+path);
 });
 render(<ConnectPanel/>);
 fireEvent.click(screen.getByRole("button",{name:"Site Groups"}));
 expect(await screen.findByRole("button",{name:/Assignment Alpha/})).toBeInTheDocument();
 expect(screen.getByRole("button",{name:/Assignment Beta/})).toBeInTheDocument();
 expect(screen.queryByText("Georgia crew")).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole("button",{name:/Assignment Alpha/}));
 expect(await screen.findByRole("button",{name:"Capture photo"})).toBeInTheDocument();
 expect(screen.getByRole("button",{name:"Private conversations"})).toBeInTheDocument();
 expect(screen.queryByRole("button",{name:"Walkie Talkie"})).not.toBeInTheDocument();
 expect(screen.queryByRole("button",{name:/Assignment Beta/})).not.toBeInTheDocument();
});
