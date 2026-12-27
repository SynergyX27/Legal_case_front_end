import { api } from "./api";

export type Workspace = {id:string;name:string;clientId:string|null;caseId:string|null;clientName?:string;caseNumber?:string;createdAt:string;updatedAt:string;fileCount:number;pendingCount:number};
export type StudioFile={id:string;name:string;mime:string;createdAt:string;bytes:number};
export type StudioSigner={id:string;name:string;email:string;position:number;status:string;delivery:string;fields:string[];signedAt?:string;viewedAt?:string;consentAt?:string;signerName?:string;signedHash?:string};
export type Envelope={id:string;title:string;status:string;ordered:boolean;expiresAt:string;createdAt:string;completedAt?:string;sourceHash:string;completedHash?:string;signers:StudioSigner[]};
export type StudioDetail={workspace:Workspace;files:StudioFile[];envelopes:Envelope[]};
export type StudioOptions={clients:{id:string;name:string}[];cases:{id:string;number:string;clientId:string}[];users:{id:string;name:string;email:string;role:string;roleProfile?:string}[]};
export const studioBase="/document-studio";
export const workspacePath=(id:string)=>studioBase+"/workspaces/"+encodeURIComponent(id);
export async function saveStudioFile(id:string,file:File){
  const form=new FormData();form.append("file",file);
  return api<{id:string}>(workspacePath(id)+"/files",{method:"POST",body:form});
}
export async function downloadStudioFile(id:string,file:StudioFile){
  const response=await fetch("/api"+workspacePath(id)+"/files/"+encodeURIComponent(file.id),{credentials:"same-origin"});
  if(!response.ok)throw new Error("Unable to open the saved document.");
  return new File([await response.blob()],file.name,{type:file.mime});
}
export function downloadFile(file:File){
  const url=URL.createObjectURL(file);const a=document.createElement("a");a.href=url;a.download=file.name;a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
