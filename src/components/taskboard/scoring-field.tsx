import {useId,useState,cloneElement,isValidElement,type ReactNode,type ReactElement} from "react";
import {CircleAlert} from "lucide-react";

export function ScoringField({label,help,children}:{label:string;help:string;children:ReactNode}){
 const id=useId();
 const [open,setOpen]=useState(false);
 return <div className="min-w-0">
  <div className="flex items-center gap-2 text-sm font-medium">
   <label htmlFor={id+"-field"}>{label}</label>
   <span className="relative inline-flex" onMouseEnter={()=>setOpen(true)} onMouseLeave={()=>setOpen(false)}>
    <button type="button" aria-label={"Explain "+label} aria-describedby={open?id:undefined}
     className="rounded-full text-muted-foreground hover:text-primary focus-visible:outline-primary"
     onFocus={()=>setOpen(true)} onBlur={()=>setOpen(false)}
     onClick={()=>setOpen(true)} onKeyDown={e=>{if(e.key==="Escape")setOpen(false);}}>
     <CircleAlert size={15} aria-hidden="true"/>
    </button>
    {open&&<span id={id} role="tooltip" className="absolute left-1/2 top-full z-50 mt-2 w-56 -translate-x-1/2 rounded-lg border bg-popover p-3 text-left text-xs font-normal leading-relaxed text-popover-foreground shadow-lg">{help}</span>}
   </span>
  </div>
  {isValidElement(children)?cloneElement(children as ReactElement<{id?:string}>,{id:id+"-field"}):children}
 </div>;
}
