import { createContext,useContext,type ReactNode } from "react";
import { saveStudioFile } from "@/lib/studio-workspaces";
import { api } from "@/lib/api";

const Context=createContext<string|null>(null);
export function StudioWorkspaceProvider({id,children}:{id:string;children:ReactNode}){
  return <Context.Provider value={id}>{children}</Context.Provider>;
}
export function useStudioWorkspace(){return useContext(Context);}
export function useSaveStudioDocument(){
  const id=useStudioWorkspace();
  return async(file:File)=>{
    if(id){await saveStudioFile(id,file);return "Saved to this workspace.";}
    const form=new FormData();form.append("file",file);await api("/company-files",{method:"POST",body:form});
    return "Saved to Company documents.";
  };
}
