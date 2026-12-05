import {createFileRoute,redirect} from "@tanstack/react-router";
export const Route=createFileRoute("/crew-login")({beforeLoad:()=>{throw redirect({to:"/",replace:true});}});
