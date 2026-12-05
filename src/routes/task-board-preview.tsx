import {createFileRoute,redirect} from "@tanstack/react-router";
export const Route=createFileRoute("/task-board-preview")({beforeLoad:()=>{throw redirect({to:"/task-board",replace:true});}});
