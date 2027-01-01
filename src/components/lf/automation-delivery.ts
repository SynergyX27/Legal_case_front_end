// Recipient defaults are per case, never shared across unrelated cases.
// An explicit empty override means print/download only.
export type AutomationCase = {
  id: string; number: string; name: string; title: string;
  customerName?: string | null; customerEmail?: string | null; customerPhone?: string | null;
};
export type AutomationItem = {
  id: string; caseId: string | null; caseNumber?: string | null;
  customerName?: string | null; customerEmail?: string | null; customerPhone?: string | null;
  pdfBytes?: number | null; name: string; status: string; error: string;
  recipient: string | null; emailStatus: string | null; emailError: string | null; signingStatus: string | null;
};
export const MAX_EMAIL_PDF_BYTES=5*1024*1024;
export const validEmail=(value:string|null|undefined)=>!!value&&value.trim().length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
export const caseRecipient=(c:AutomationCase,overrides:Record<string,string>)=>Object.hasOwn(overrides,c.id)?overrides[c.id]:(validEmail(c.customerEmail)?c.customerEmail!.trim():"");
export function recipientsForCases(cases:AutomationCase[],overrides:Record<string,string>){
  return Object.fromEntries(cases.map(c=>[c.id,caseRecipient(c,overrides).trim()]));
}
export const emailEligible=(i:AutomationItem)=>i.status==="approved"&&validEmail(i.recipient)&&(i.pdfBytes==null||i.pdfBytes<=MAX_EMAIL_PDF_BYTES)&&(!i.emailStatus||i.emailStatus==="failed");
export const canEditRecipient=(i:AutomationItem)=>!i.emailStatus;
export const hasMissingRecipient=(i:AutomationItem)=>canEditRecipient(i)&&!validEmail(i.recipient)&&["ready","approved"].includes(i.status);
export function deliveryLabel(i:AutomationItem){
  if(i.emailStatus==="sent")return "Sent";
  if(i.emailStatus==="sending")return "Sending";
  if(i.emailStatus==="pending")return "Queued";
  if(i.emailStatus==="failed")return "Delivery failed";
  if(!validEmail(i.recipient))return "Missing recipient";
  if(i.pdfBytes!=null&&i.pdfBytes>MAX_EMAIL_PDF_BYTES)return "PDF over 5 MB";
  if(i.status==="approved")return "Ready to email";
  return "Awaiting approval";
}
export const generationLabel=(status:string)=>(({ready:"Needs review",approved:"Approved",queued:"Generating",pending:"Generating",processing:"Generating",failed:"Generation failed"} as Record<string,string>)[status]||status);

// Signature requests and ordinary PDF email delivery are independent.
export const MAX_SIGNING_PDF_BYTES=12*1024*1024;
export const signatureEligible=(i:AutomationItem)=>i.status==="approved"&&!i.signingStatus&&(i.pdfBytes==null||i.pdfBytes<MAX_SIGNING_PDF_BYTES);
export const suggestedSigner=(i:AutomationItem)=>validEmail(i.recipient)?i.recipient!.trim():validEmail(i.customerEmail)?i.customerEmail!.trim():"";
export function signatureLabel(i:AutomationItem){
 if(i.signingStatus==="completed")return "Signed";
 if(i.signingStatus==="pending")return "Awaiting signature";
 if(i.signingStatus)return i.signingStatus.replace(/^./,c=>c.toUpperCase());
 if(i.status!=="approved")return "Awaiting approval";
 if(i.pdfBytes!=null&&i.pdfBytes>=MAX_SIGNING_PDF_BYTES)return "PDF too large";
 return "Not requested";
}
