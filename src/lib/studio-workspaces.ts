import { api } from "./api";
import type {StudioDeliveryMethod,StudioDeliveryAvailability} from "./studio-delivery";

export type Workspace = {id:string;name:string;createdAt:string;updatedAt:string;fileCount:number;pendingCount:number};
export type StudioFile={id:string;name:string;mime:string;createdAt:string;bytes:number};
import type { SigningFieldKind } from "./pdf-studio";
import type {StudioFieldRule,StudioFieldRules} from "./studio-field-rules";
export type {StudioFieldRule,StudioFieldRules} from "./studio-field-rules";
export {customField} from "./studio-field-rules";
export type StudioField={name:string;page:number;kind?:SigningFieldKind;rule?:StudioFieldRule};
export type StudioSettings={ordered:boolean;expirationDays:number;reminderDays:number;notifyNext:boolean;notifyComplete:boolean;emailSubject:string;emailMessage:string;expirationWarningDays?:number;attachCompletedPdf?:boolean;fieldRules?:StudioFieldRules};
export const defaultStudioSettings:StudioSettings={ordered:true,expirationDays:7,reminderDays:0,notifyNext:true,notifyComplete:true,emailSubject:"",emailMessage:"",expirationWarningDays:0,attachCompletedPdf:false};
export type StudioTemplate={id:string;name:string;title:string;roles:{name:string;fields:string[]}[];settings:StudioSettings;createdAt?:string};
export type StudioTemplateDetail=StudioTemplate&{fields:StudioField[];fieldRules?:StudioFieldRules};
export type StudioEvent={kind:string;label:string;at:string;signer?:string;signerId?:string;detail?:string};
export type StudioSigner={id:string;name:string;email:string;phone?:string|null;userId?:string|null;deliveryMethod?:StudioDeliveryMethod;emailDelivery?:string|null;smsDelivery?:string|null;position:number;status:string;delivery:string;fields:string[];signedAt?:string;viewedAt?:string;consentAt?:string;signerName?:string;signedHash?:string;initials?:string;authenticationMethod?:string;nextReminderAt?:string;signedIp?:string;signedAgent?:string};
export type Envelope={id:string;title:string;caseId:string|null;caseNumber:string|null;caseLinked:boolean;status:string;ordered:boolean;expiresAt:string;createdAt:string;completedAt?:string;sourceHash:string;completedHash?:string;signers:StudioSigner[];events?:StudioEvent[];reminderDays?:number;notifyNext?:boolean;notifyComplete?:boolean;scheduledAt?:string;archivedAt?:string;terminalReason?:string};
export type StudioDetail={workspace:Workspace;files:StudioFile[];envelopes:Envelope[]};
export type StudioOptions={clients:{id:string;name:string;email?:string|null;phone?:string|null}[];cases:{id:string;number:string;clientId:string}[];users:{id:string;name:string;email:string;phone?:string|null;role:string;roleProfile?:string}[];delivery?:StudioDeliveryAvailability};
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

export async function downloadTemplate(template:StudioTemplate){
  const response=await fetch("/api"+studioBase+"/templates/"+encodeURIComponent(template.id)+"/pdf",{credentials:"same-origin",cache:"no-store"});
  if(!response.ok)throw new Error("Unable to open signing template.");
  return new File([await response.blob()],template.title.replace(/\.pdf$/i,"")+".pdf",{type:"application/pdf"});
}
