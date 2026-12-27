/** Rules belong to the editable PDF field, and are copied into the signing
 * request. The backend remains the authority on recipient validation. */
export type StudioFieldRule = {required:boolean; label?:string; options?:string[]; source?:string};
export type StudioFieldRules = Record<string,StudioFieldRule>;
export type StudioFieldValue = string|boolean|string[];
export const fieldSources = [
 ["client.name","Client name"],["client.email","Client email"],["client.phone","Client phone"],["client.address","Client address"],["client.company","Client company"],["case.number","Case number"],["signer.name","Signer name"],["signer.email","Signer email"],["signer.role","Signer role"],["signer.phone","Signer phone"],["signer.title","Signer job title"],
] as const;
export const customField=(kind?:string):boolean=>!!kind&&["signerText","signerCheckbox","dropdown","radio","company","jobTitle"].includes(kind);
export const choiceField=(kind?:string)=>kind==="dropdown"||kind==="radio";
export const multiCheckbox=(kind?:string,rule?:StudioFieldRule)=>kind==="signerCheckbox"&&!!rule?.options?.length;
export const defaultFieldRule=(kind?:string):StudioFieldRule=>({required:true,...(choiceField(kind)?{options:["",""]}:{})});
export function cleanFieldRule(kind:string|undefined,rule?:StudioFieldRule):StudioFieldRule {
 const r=rule||defaultFieldRule(kind);
 const label=r.label?.trim();
 const options=(choiceField(kind)||kind==="signerCheckbox")?r.options?.map(v=>v.trim()).filter(Boolean):undefined;
 return {required:r.required!==false,...(label?{label}:{}),...(options?.length?{options}:{}),...(!choiceField(kind)&&kind!=="signerCheckbox"&&r.source?{source:r.source}:{})};
}
/** Incomplete choices can be saved as a draft PDF, but never sent. */
export function fieldRuleError(kind:string|undefined,rule?:StudioFieldRule,requireChoices=true):string {
 const r=cleanFieldRule(kind,rule),opts=r.options||[];
 if((r.label?.length||0)>150||/[\x00-\x1f\x7f]/.test(r.label||""))return "Enter a label of at most 150 characters.";
 if(opts.length>30||opts.some(v=>v.length>100||/[\x00-\x1f\x7f]/.test(v)))return "Use up to 30 options, each at most 100 characters.";
 if(new Set(opts).size!==opts.length)return "Options must be different.";
 if(requireChoices&&choiceField(kind)&&opts.length<2)return "Add at least two distinct options.";
 if(requireChoices&&kind==="signerCheckbox"&&rule?.options?.length&&!opts.length)return "Add at least one checkbox option.";
 if(r.source&&!fieldSources.some(([v])=>v===r.source))return "Choose a supported automatic value.";
 return "";
}
export function ruleFromJson(kind:string,raw:unknown):StudioFieldRule|undefined {
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return;
 const r=raw as Partial<StudioFieldRule>;
 if(typeof r.required!=="boolean"||(r.label!==undefined&&typeof r.label!=="string")||(r.source!==undefined&&typeof r.source!=="string")||(r.options!==undefined&&(!Array.isArray(r.options)||r.options.length>30||r.options.some(v=>typeof v!=="string"))))return;
 const clean=cleanFieldRule(kind,r as StudioFieldRule);
 if(fieldRuleError(kind,clean,false))return;
 return clean;
}
export const fieldDisplayName=(f:{name:string;rule?:StudioFieldRule})=>f.rule?.label?.trim()||f.name;
export function hasFieldValue(kind:string|undefined,rule:StudioFieldRule|undefined,value:StudioFieldValue|undefined):boolean {
 if(multiCheckbox(kind,rule))return Array.isArray(value)&&value.length>0;
 if(kind==="signerCheckbox")return value===true;
 return typeof value==="string"&&!!value.trim();
}
