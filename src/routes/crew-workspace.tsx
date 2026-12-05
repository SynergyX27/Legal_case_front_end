import {createFileRoute,redirect} from "@tanstack/react-router";
export const Route=createFileRoute("/crew-workspace")({beforeLoad:()=>{throw redirect({to:"/task-board",replace:true});}});
