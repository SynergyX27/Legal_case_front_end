import {Download, FileSpreadsheet, FileText, LoaderCircle, Search, X, ChevronDown} from "lucide-react";
import {useRef} from "react";
export function ChatToolbar({value,onChange,onSearch,onClear,search,exporting,onExport}:{
 value:string;onChange:(s:string)=>void;onSearch:()=>void;onClear:()=>void;search:string;exporting:boolean;onExport:(f:"word"|"csv")=>void
}){
 const menu=useRef<HTMLDetailsElement>(null);
 return <div className="flex flex-wrap items-center gap-2 border-b bg-card px-3 py-2.5 sm:px-5">
  <form className="flex min-w-[150px] flex-1 items-center gap-2 rounded-xl border bg-background px-3" onSubmit={e=>{e.preventDefault();onSearch();}}>
   <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden/>
   <input aria-label="Search this conversation" placeholder="Search messages…" value={value} maxLength={200} onChange={e=>onChange(e.target.value)}
    className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"/>
   {(value||search)&&<button type="button" onClick={onClear} aria-label="Clear search" title="Clear search"><X className="size-4"/></button>}
   <button type="submit" className="rounded p-1 text-primary" aria-label="Search messages" title="Search"><Search className="size-4"/></button>
  </form>
  <details ref={menu} className="relative">
   <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl border bg-background px-3 py-2.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
    {exporting?<LoaderCircle className="size-4 animate-spin"/>:<Download className="size-4"/>} Export <ChevronDown className="size-3"/>
   </summary>
   <div className="absolute right-0 z-20 mt-1 min-w-40 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg">
    {([["word","Word",FileText],["csv","Excel CSV",FileSpreadsheet]] as const).map(([format,label,Icon])=><button key={format} type="button" disabled={exporting}
     className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-50"
     onClick={()=>{if(menu.current)menu.current.open=false;onExport(format);}}><Icon className="size-4"/>{label}</button>)}
   </div>
  </details>
 </div>;
}
