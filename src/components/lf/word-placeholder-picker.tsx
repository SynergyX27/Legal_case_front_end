import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Braces, Plus, Search, X } from "lucide-react";
import { api } from "@/lib/api";

export type PlaceholderCatalog = {fields: Record<string,string>; sources: string[]; sourceLabels?: Record<string,string>; fieldDefinitions?:PlaceholderChoice[]; reservedCodes?:string[]};
export type PlaceholderChoice = {code:string; source:string; label:string; group:string};
const definitions = [
  ["znme","residentName","Tenant / resident name","Property & tenant"],
  ["address","residentAddress","Tenant / property address","Property & tenant"],
  ["city","city","City","Property & tenant"],
  ["state","state","State","Property & tenant"],
  ["zip","zip","ZIP code","Property & tenant"],
  ["tscne","number","Case number","Case details"],
  ["title","title","Case title","Case details"],
  ["plaintiff","plaintiff","Plaintiff","Case details"],
  ["court","court","Court","Case details"],
  ["county","county","County","Case details"],
  ["ref","ref","Reference number","Case details"],
  ["service_date","serviceDate","Service date","Case details"],
  ["client_name","client.name","Client / customer name","Customer"],
  ["client_email","client.email","Client email","Customer"],
  ["dtxc","today","Current date","System"],
  ["recipient_email","manual","Recipient email (manual value)","Manual fields"],
] as const;
export const fallbackCatalog:PlaceholderCatalog = {
  fields:Object.fromEntries(definitions.map(([code,source])=>[code,source])),
  sources:[...new Set(definitions.map(([,source])=>source))],
};
export const placeholderToken=(code:string)=>"(@"+code+")";
export const validPlaceholderCode=(code:string)=>/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(code);
export function placeholderCodes(text:string){return [...new Set(Array.from(text.matchAll(/\(\s*@([a-zA-Z][a-zA-Z0-9_]{0,63})\s*\)/g),m=>m[1]))];}
function humanize(value:string){return value.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/[_.-]+/g," ").replace(/^./,x=>x.toUpperCase());}
export function sourceLabel(source:string,catalog:PlaceholderCatalog){
  return catalog.sourceLabels?.[source]|| (source==="manual"?"Manual input":definitions.find(d=>d[1]===source)?.[2]||humanize(source));
}
export function placeholderChoices(catalog:PlaceholderCatalog,mappings:Record<string,string>,usedCodes:string[]=[]):PlaceholderChoice[]{
  const fields=catalog.fields;
  const allowed=new Set(catalog.sources);
  const reserved=new Set(catalog.reservedCodes||Object.keys(fields));
  const all={...fields,...mappings};
  for(const code of usedCodes)if(!Object.hasOwn(all,code)&&!reserved.has(code))Object.defineProperty(all,code,{value:"manual",enumerable:true,configurable:true,writable:true});
  const choices=Object.entries(all).filter(([code,source])=>validPlaceholderCode(code)&&allowed.has(source)).map(([code,source])=>{
    const server=catalog.fieldDefinitions?.find(item=>item.code===code&&item.source===source);
    if(server)return server;
    const d=definitions.find(item=>item[0]===code&&item[1]===source);
    return {code,source,label:d?.[2]||(source==="manual"?humanize(code):sourceLabel(source,catalog)),group:d?.[3]||(source==="manual"?"Manual fields":"Custom fields")};
  });
  const taken=new Set([...Object.keys(all),...reserved]);
  for(const source of catalog.sources.filter(s=>s.startsWith("custom.")).sort()){
    if(choices.some(c=>c.source===source))continue;
    const label=sourceLabel(source,catalog);
    const base="custom_"+(label.toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"")||"field");
    let code=base.slice(0,64),n=2;
    while(taken.has(code)){const suffix="_"+n++;code=base.slice(0,64-suffix.length)+suffix;}
    taken.add(code);choices.push({code,source,label,group:"Custom fields"});
  }
  return choices;
}
export function WordPlaceholderPicker({open,onOpenChange,onInsert,onClosed,catalog:provided,mappings,usedCodes}:{
  open:boolean;onOpenChange:(open:boolean)=>void;onInsert:(choice:PlaceholderChoice)=>void;onClosed:()=>void;
  catalog?:PlaceholderCatalog;mappings:Record<string,string>;usedCodes:string[];
}){
  const [catalog,setCatalog]=useState<PlaceholderCatalog>(fallbackCatalog);
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState("");
  const [customCode,setCustomCode]=useState("");
  const [customSource,setCustomSource]=useState("manual");
  const [creating,setCreating]=useState(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const search=useRef<HTMLInputElement>(null);
  const current=provided||catalog;
  useEffect(()=>{
    if(!open)return;
    setQuery("");setCategory("");setCustomCode("");setCustomSource("manual");setCreating(false);setError("");
    if(provided)return;
    let live=true;setLoading(true);
    void api<PlaceholderCatalog>("/document-automation/options").then(data=>{if(live)setCatalog(data);}).catch(()=>{if(live)setError("The full case field catalog could not be loaded. Standard placeholders are still available; refresh to load the full list.");}).finally(()=>{if(live)setLoading(false);});
    return ()=>{live=false;};
  },[open,provided]);
  const choices=useMemo(()=>placeholderChoices(current,mappings,usedCodes),[current,mappings,usedCodes]);
  const categories=[...new Set(choices.map(c=>c.group))];
  const filtered=choices.filter(c=>(!category||c.group===category)&&[c.code,placeholderToken(c.code),c.label,c.group,sourceLabel(c.source,current)].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())));
  const groups=[...new Set(filtered.map(c=>c.group))];
  const trimmed=customCode.trim();
  const conflict=choices.some(c=>c.code===trimmed)||Boolean(current.reservedCodes?.includes(trimmed))||Object.hasOwn(mappings,trimmed);
  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-[2px]"/>
      <Dialog.Content className="fixed left-1/2 top-1/2 z-[121] flex max-h-[90dvh] w-[calc(100%-24px)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-2xl border bg-card p-5 text-card-foreground shadow-2xl sm:p-6"
        onOpenAutoFocus={e=>{e.preventDefault();search.current?.focus();}}
        onCloseAutoFocus={e=>{e.preventDefault();onClosed();}}>
        <div className="flex items-start justify-between gap-3">
          <div><Dialog.Title className="flex items-center gap-2 text-lg font-semibold"><Braces size={21}/> Insert placeholder</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted-foreground">Select a field to insert at your cursor. Its value is filled in when generating documents.</Dialog.Description></div>
          <Dialog.Close className="rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label="Close placeholder picker"><X size={20}/></Dialog.Close>
        </div>
        <div className="relative"><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><input ref={search} aria-label="Search placeholders" placeholder="Search by name or code…" value={query} onChange={e=>setQuery(e.target.value)} className="w-full rounded-lg border bg-background py-2.5 pl-10 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring"/></div>
        <div className="flex items-center justify-between gap-2">
          <select aria-label="Filter placeholder category" className="max-w-[70%] rounded-lg border bg-background p-2 text-sm" value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map(group=><option key={group} value={group}>{group}</option>)}</select>
          <span className="text-xs tabular-nums text-muted-foreground">{filtered.length} of {choices.length} fields</span>
        </div>
        {loading&&<p className="text-xs text-muted-foreground" role="status">Loading custom case fields…</p>}
        {error&&<p role="alert" className="text-xs text-muted-foreground">{error}</p>}
        <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border" style={{maxHeight:"42dvh"}}>
          {groups.map(group=><section key={group}><h3 className="sticky top-0 border-b bg-muted px-3 py-2 text-xs font-semibold text-muted-foreground">{group}</h3>
            {filtered.filter(c=>c.group===group).map(c=><button key={c.code} type="button" onClick={()=>onInsert(c)} className="flex w-full items-center justify-between gap-2 border-b px-3 py-2.5 text-left last:border-0 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
              <span className="min-w-0"><span className="block break-words text-sm font-medium">{c.label}</span>{c.group==="Custom fields"&&<span className="block break-words text-xs text-muted-foreground">{sourceLabel(c.source,current)}</span>}</span>
              <code className="max-w-[55%] break-all rounded bg-muted px-2 py-1 text-xs text-muted-foreground">{placeholderToken(c.code)}</code><Plus size={15} className="shrink-0 text-muted-foreground"/>
            </button>)}
          </section>)}
          {!filtered.length&&<p className="p-5 text-center text-sm text-muted-foreground">No matching placeholders.</p>}
        </div>
        <button type="button" onClick={()=>setCreating(v=>!v)} aria-expanded={creating} className="flex items-center gap-2 self-start text-sm font-semibold text-primary"><Plus size={16}/> Create custom placeholder</button>
        {creating&&<div className="grid gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
          <label className="grid gap-1">Field code<input value={customCode} onChange={e=>setCustomCode(e.target.value)} placeholder="e.g. hearing_time" className="rounded-md border bg-background p-2"/></label>
          <label className="grid gap-1">Data source<select value={customSource} onChange={e=>setCustomSource(e.target.value)} className="rounded-md border bg-background p-2">{[...new Set(["manual",...current.sources])].map(source=><option key={source} value={source}>{sourceLabel(source,current)}</option>)}</select></label>
          {trimmed&&!validPlaceholderCode(trimmed)&&<p className="text-xs text-destructive">Use a letter first, then letters, numbers or underscores (up to 64 characters).</p>}
          {conflict&&<p className="text-xs text-destructive">This code already exists. Select it from the list or choose another code.</p>}
          <button disabled={!validPlaceholderCode(trimmed)||conflict||loading} type="button" className="rounded-md bg-primary px-3 py-2 font-medium text-primary-foreground disabled:opacity-50" onClick={()=>onInsert({code:trimmed,source:customSource,label:humanize(trimmed),group:"Custom fields"})}>Insert {validPlaceholderCode(trimmed)?placeholderToken(trimmed):"custom placeholder"}</button>
        </div>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
