import {useEffect,useState} from "react";
import {api} from "./api";

// Server is the source of truth; failure or an older API defaults to disabled.
export function useWorkdayGpsEnabled(){
 const [enabled,setEnabled]=useState(false);
 useEffect(()=>{
  let active=true,running=false;
  const refresh=async()=>{
   if(running||document.visibilityState==="hidden")return;
   running=true;
   try{
    const r=await api<{workdayGpsEnabled?:boolean}>("/taskboard/features");
    if(active)setEnabled(r.workdayGpsEnabled===true);
   }catch{if(active)setEnabled(false);}finally{running=false;}
  };
  void refresh();
  const timer=window.setInterval(refresh,15000);
  window.addEventListener("focus",refresh);
  document.addEventListener("visibilitychange",refresh);
  return()=>{active=false;window.clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
 },[]);
 return enabled;
}
