import {useEffect,useRef,useState} from "react";
import {loadGoogleMapsRuntime,googleMapsMapId} from "./assignment-map";
import type {ServicePoint} from "./service-location-picker";
export function ServiceLocationsMap({locations}:{locations:{id:string;title:string;point:ServicePoint|null}[]}){
 const canvas=useRef<HTMLDivElement>(null),[error,setError]=useState("");
 useEffect(()=>{let live=true;const markers:{map:unknown}[]=[];
 void loadGoogleMapsRuntime().then(m=>{if(!live||!canvas.current)return;
  const points=locations.filter((r):r is typeof r & {point:ServicePoint}=>!!r.point);
  const map=new m.Map(canvas.current,{center:points[0]?.point||{lat:20,lng:0},zoom:points.length?12:2,mapId:googleMapsMapId});
  const bounds=new m.LatLngBounds();
  for(const r of points){markers.push(new m.marker.AdvancedMarkerElement({map,position:r.point,title:r.title}));bounds.extend(r.point);}
  if(points.length>1)map.fitBounds(bounds,48);
 }).catch(e=>{if(live)setError(e.message);});
 return()=>{live=false;markers.forEach(m=>{m.map=null;});};
 },[locations]);
 return <div className="grid gap-2"><div ref={canvas} className="h-72 rounded-xl bg-muted"/>{error&&<p role="alert">{error}</p>}</div>;
}
