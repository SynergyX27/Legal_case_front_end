import {createFileRoute} from "@tanstack/react-router";
import {AvailabilityReviews} from "@/components/taskboard/security-reviews";
import {useMe} from "@/lib/store";
export const Route=createFileRoute("/_authenticated/availability-requests")({component:Page});
function Page(){const me=useMe();return ["owner","manager"].includes(me?.role||"")?<AvailabilityReviews/>:<p>Office access required.</p>;}
