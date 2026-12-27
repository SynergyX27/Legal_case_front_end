import { api } from "./api";
import type {SigningFieldKind} from "./pdf-studio";
import type {StudioFieldValue} from "./studio-field-rules";
import type {StudioFieldRule} from "./studio-workspaces";
export type SigningField = { name:string; page:number; kind?:SigningFieldKind;rule?:StudioFieldRule;prefill?:string; rect:{x:number;y:number;width:number;height:number} };
export type SigningInfo = { id:string;title:string;status:string;recipientEmail:string;expiresAt:string;createdAt:string;
  completedAt?:string;signerName?:string;fields:SigningField[];pageCount:number;requestStatus?:string;canSign?:boolean;canView?:boolean;canDownload?:boolean;canDownloadCertificate?:boolean;position?:number;signerCount?:number;name?:string;pdfVersion?:number;terminalReason?:string;draft?:{name?:string;signature?:string;typedSignature?:string;signatureStyle?:"classic"|"modern"|"bold";initials?:string;values?:Record<string,StudioFieldValue>} };
export type SigningAccess = ({token:string} | {id:string}) & {multi?:boolean};
export function signingPath(access:SigningAccess) {
  return "token" in access ? (access.multi?"/public/studio-signing":"/public/signing") : (access.multi?"/signing/inbox-v2/":"/signing/inbox/")+encodeURIComponent(access.id);
}
export async function signingFetch(access:SigningAccess, suffix="", body?:unknown):Promise<Response> {
  const publicAccess="token" in access;
  const path=signingPath(access)+(suffix==="/complete" && publicAccess?"/complete":suffix);
  if (!publicAccess && body!==undefined) {
    const data=await api(path,{method:"POST",body});return new Response(JSON.stringify(data),{headers:{"Content-Type":"application/json"}});
  }
  const response=await fetch("/api"+path,{method:body?"POST":"GET",cache:"no-store",credentials:publicAccess?"omit":"same-origin",
    headers:{...(publicAccess?{"X-Signing-Token":access.token}:{}),...(body?{"Content-Type":"application/json"}:{})},
    ...(body?{body:JSON.stringify(body)}:{})});
  if(!response.ok) {
    const data=await response.json().catch(()=>({}));
    throw Object.assign(new Error(data.error || "This signing request could not be opened."), {status:response.status});
  }
  return response;
}
