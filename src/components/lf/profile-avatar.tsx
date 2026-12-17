import {useEffect,useState} from "react";
import {cn} from "@/lib/utils";
import {api} from "@/lib/api";
import {Button} from "@/components/ui/button";
import {toast} from "sonner";
import {useMe,useStore} from "@/lib/store";

export function ProfileAvatar({id,name,version,className}:{id:string;name:string;version?:string|null;className?:string}){
 const [url,setUrl]=useState("");
 useEffect(()=>{
  let active=true,objectUrl="";
  setUrl("");
  if(version)void fetch("/api/profile/avatar/"+encodeURIComponent(id),{credentials:"same-origin"})
   .then(r=>{if(!r.ok)throw Error();return r.blob()}).then(blob=>{if(active){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl)}}).catch(()=>{});
  return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl)};
 },[id,version]);
 return <span className={cn("inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 text-sm font-semibold text-primary",className)}>
  {url?<img src={url} alt={name} className="size-full object-cover"/>:name.trim().split(/\s+/).map(x=>x[0]).slice(0,2).join("").toUpperCase()}
 </span>;
}
export function ProfilePhotoEditor(){
 const me=useMe(),store=useStore(),[busy,setBusy]=useState(false);
 if(!me)return null;
 async function change(file?:File){
  if(file&&(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>5*1024*1024)){toast.error("Choose a PNG, JPEG or WebP up to 5 MB.");return;}
  setBusy(true);
  try{
   if(file){const form=new FormData();form.append("file",file);await api("/profile/avatar",{method:"POST",body:form});}
   else await api("/profile/avatar",{method:"DELETE"});
   await store.refresh();toast.success("Profile photo updated");
  }catch(e){toast.error((e as Error).message)}finally{setBusy(false)}
 }
 return <div className="flex flex-wrap items-center gap-4 rounded-2xl border bg-muted/20 p-4">
  <ProfileAvatar id={me.id} name={me.name} version={me.avatarVersion} className="size-16 text-xl"/>
  <div className="space-y-2"><p className="text-sm font-semibold">Profile photo</p><p className="text-xs text-muted-foreground">PNG, JPEG or WebP · up to 5 MB</p>
   <label className="inline-flex cursor-pointer rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">
    {busy?"Saving…":"Upload photo"}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void change(f)}}/>
   </label>
   {me.avatarVersion&&<Button type="button" variant="ghost" disabled={busy} onClick={()=>void change()}>Remove</Button>}
  </div>
 </div>;
}
