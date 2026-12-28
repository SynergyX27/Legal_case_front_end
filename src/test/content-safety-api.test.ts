import {it,expect,vi,afterEach} from "vitest";
afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();});
it("prompts for terms on a rejected content submission without automatically replaying it",async()=>{
 const fetchMock=vi.fn(async (url:string)=>new Response(JSON.stringify(url.endsWith("/auth/session")?{csrfToken:"test"}:{error:"Accept the Terms of Use"}),{status:url.endsWith("/auth/session")?200:428}));
 vi.stubGlobal("fetch",fetchMock);
 const {api}=await import("@/lib/api");
 const prompt=vi.fn();
 window.addEventListener("relmm-terms-required",prompt);
 try{
  await expect(api("/conversations/1/messages",{method:"POST",body:{text:"test"}})).rejects.toMatchObject({status:428});
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledTimes(2);
 }finally{window.removeEventListener("relmm-terms-required",prompt);}
});
