export function assignmentLink(id:string,origin=window.location.origin){
 const url=new URL("/task-board",origin);
 url.searchParams.set("assignment",id);
 return url.toString();
}
export function assignmentIdFromLink(value:string):string|null{
 try{
  const url=new URL(value);
  if(!["https://platform.relmm.com",window.location.origin].includes(url.origin)||url.pathname.replace(/\/$/,"")!=="/task-board")return null;
  const id=url.searchParams.get("assignment");
  return id&&/^[A-Za-z0-9_-]{1,200}$/.test(id)?id:null;
 }catch{return null;}
}
export async function copyAssignmentLink(id:string){
 const link=assignmentLink(id);
 if(!navigator.clipboard?.writeText)throw new Error("Clipboard unavailable. Copy the address from the link field.");
 await navigator.clipboard.writeText(link);
}
export function messageLinkParts(body:string){
 return body.split(/(https?:\/\/[^\s<>]+)/g).map(text=>({text,id:assignmentIdFromLink(text)}));
}
