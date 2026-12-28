import {renderHook,waitFor,act} from "@testing-library/react";
import {afterEach,expect,it,vi} from "vitest";
const {request}=vi.hoisted(()=>({request:vi.fn()}));
vi.mock("@/lib/api",()=>({api:request}));
import {useWorkdayGpsEnabled} from "@/lib/use-workday-gps";
afterEach(()=>{vi.resetAllMocks();});

it("starts disabled, follows the backend flag, and fails closed",async()=>{
 request.mockResolvedValueOnce({workdayGpsEnabled:false});
 const {result,unmount}=renderHook(()=>useWorkdayGpsEnabled());
 expect(result.current).toBe(false);
 await waitFor(()=>expect(request).toHaveBeenCalledWith("/taskboard/features"));
 await act(async()=>{});
 request.mockResolvedValueOnce({workdayGpsEnabled:true});
 await act(async()=>{window.dispatchEvent(new Event("focus"));});
 await waitFor(()=>expect(result.current).toBe(true));
 request.mockRejectedValueOnce(new Error("offline"));
 await act(async()=>{window.dispatchEvent(new Event("focus"));});
 await waitFor(()=>expect(result.current).toBe(false));
 request.mockResolvedValueOnce({});
 await act(async()=>{window.dispatchEvent(new Event("focus"));});
 expect(result.current).toBe(false);
 unmount();
});
