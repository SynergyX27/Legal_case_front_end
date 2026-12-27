import { api } from "./api";
export type SigningField = { name:string; page:number; kind?:"signature"|"date"|"name"|"initials"; rect:{x:number;y:number;width:number;height:number} };
export type SigningInfo = { id:string;title:string;status:string;recipientEmail:string;expiresAt:string;createdAt:string;
  completedAt?:string;signerName?:string;fields:SigningField[];pageCount:number;requestStatus?:string;canSign?:boolean;canView?:boolean;canDownload?:boolean;canDownloadCertificate?:boolean;position?:number;signerCount?:number;name?:string };
export type SigningAccess = ({token:string} | {id:string}) & {multi?:boolean};
export function signingPath(access:SigningAccess) {
  return "token" in access ? (access.multi?"/public/studio-signing":"/public/signing") : (access.multi?"/signing/inbox-v2/":"/signing/inbox/")+encodeURIComponent(access.id);
}
export async function signingFetch(access:SigningAccess, suffix="", body?:unknown):Promise<Response> {
  const publicAccess="token" in access;
  const path=signingPath(access)+(suffix==="/complete" && publicAccess?"/complete":suffix);
  if (!publicAccess && (suffix==="/complete" || suffix==="/decline")) {
    const data=await api(path,{method:"POST",body});return new Response(JSON.stringify(data),{headers:{"Content-Type":"application/json"}});
  }
  const response=await fetch("/api"+path,{method:body?"POST":"GET",cache:"no-store",credentials:publicAccess?"omit":"same-origin",
    headers:{...(publicAccess?{"X-Signing-Token":access.token}:{}),...(body?{"Content-Type":"application/json"}:{})},
    ...(body?{body:JSON.stringify(body)}:{})});
  if(!response.ok) {
    const data=await response.json().catch(()=>({}));
    throw new Error(data.error || "This signing request could not be opened.");
  }
  return response;
}
