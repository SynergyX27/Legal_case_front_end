export const onsiteGroups = [
  { label:"Site visuals", duties:[
    {kind:"site-group-photo",label:"Group photo",evidence:"photo"},
    {kind:"community-photo",label:"Community photo",evidence:"photo"},
  ]},
  { label:"Onsite communication", duties:[
    {kind:"communication-group-photo",label:"Group picture",evidence:"photo"},
    {kind:"contact-management",label:"Made contact with Management",evidence:null},
    {kind:"contact-maintenance",label:"Made contact with Maintenance",evidence:null},
    {kind:"speak-deputies",label:"Speak to the Deputies",evidence:null},
    {kind:"paperwork-copy",label:"Copy of the paperwork",evidence:"document"},
  ]}
] as const;
export const onsiteDefinitions=onsiteGroups.flatMap(group=>[...group.duties]);
export type OnsiteDuty={member:string|null;auto:boolean;files:string[];completedAt?:string;completedBy?:string;completedByName?:string};
export type OnsiteDuties=Partial<Record<string,OnsiteDuty>>;
export type OnsiteProgress={completed:number;total:number};
export const pendingOnsite=(progress?:OnsiteProgress)=>!!progress&&progress.completed<progress.total;
export const onsiteOverrides=(draft:Record<string,string>,crew:string[])=>Object.fromEntries(Object.entries(draft).map(([kind,member])=>[kind,crew.includes(member)?member:null]));
