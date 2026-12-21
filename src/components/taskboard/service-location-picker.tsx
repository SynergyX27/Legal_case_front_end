import {useEffect,useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {api} from "@/lib/api";
import {loadGoogleMapsRuntime,googleMapsMapId} from "./assignment-map";
export type ServicePoint={lat:number;lng:number};
type Runtime={Map:new(el:HTMLElement,opts:object)=>{setCenter(p:ServicePoint):void;setZoom(n:number):void;addListener(name:string,fn:(e:{latLng?:{toJSON():ServicePoint}})=>void):void};
 Marker:new(opts:object)=>{setMap(m:unknown):void;setPosition(p:ServicePoint):void;getPosition():{toJSON():ServicePoint}|null;addListener(name:string,fn:()=>void):void}};
export function ServiceLocationPicker({address,point,onChange,readOnly=false}:{address:string;point:ServicePoint|null;onChange?:(p:ServicePoint)=>void;readOnly?:boolean}){
 const canvas=useRef<HTMLDivElement>(null),runtime=useRef<{map:InstanceType<Runtime["Map"]>;marker:InstanceType<Runtime["Marker"]>}|undefined>(undefined);
 const change=useRef(onChange);change.current=onChange;
 const [error,setError]=useState(""),[busy,setBusy]=useState(false),[ready,setReady]=useState(false);
 useEffect(()=>{let live=true;let marker:InstanceType<Runtime["Marker"]>|undefined;
  void loadGoogleMapsRuntime().then(raw=>{if(!live||!canvas.current)return;
   const maps=raw as unknown as Runtime;
   const map=new maps.Map(canvas.current,{center:point||{lat:20,lng:0},zoom:point?16:2,mapId:googleMapsMapId,streetViewControl:false});
   marker=new maps.Marker({map:point?map:null,position:point||undefined,draggable:!readOnly});
   marker.addListener("dragend",()=>{const p=marker?.getPosition()?.toJSON();if(p&&!readOnly)change.current?.(p);});
   map.addListener("click",e=>{const p=e.latLng?.toJSON();if(p&&!readOnly){marker?.setPosition(p);marker?.setMap(map);change.current?.(p);}});
   runtime.current={map,marker};setReady(true);
  }).catch(e=>{if(live)setError(e.message);});
  return()=>{live=false;marker?.setMap(null);runtime.current=undefined;};
 },[readOnly]);
 useEffect(()=>{if(point&&runtime.current){runtime.current.marker.setPosition(point);runtime.current.marker.setMap(runtime.current.map);runtime.current.map.setCenter(point);runtime.current.map.setZoom(16);}},[point,ready]);
 async function locate(){setBusy(true);setError("");try{const p=await api<ServicePoint>("/taskboard/service-location/geocode",{method:"POST",body:{address}});change.current?.({lat:p.lat,lng:p.lng});}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <div className="grid gap-2 rounded-xl border p-3">
  {!readOnly&&<><strong className="text-sm">Service location</strong><p className="text-xs text-muted-foreground">Find the address, then drag the pin or click the map to adjust it.</p>
  <Button type="button" variant="outline" disabled={busy||address.trim().length<4} onClick={()=>void locate()}>{busy?"Finding location…":"Find address on map"}</Button></>}
  <div ref={canvas} className="h-56 w-full rounded-lg bg-muted"/>
  {point&&<p className="text-xs">GPS · {point.lat.toFixed(6)}, {point.lng.toFixed(6)}</p>}
  {!point&&readOnly&&<p className="text-sm text-muted-foreground">Location has not been marked.</p>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
 </div>;
}
