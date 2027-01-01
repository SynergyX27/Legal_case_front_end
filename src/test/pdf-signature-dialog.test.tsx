import {render,screen,fireEvent,cleanup,waitFor} from "@testing-library/react";
import {beforeEach,afterEach,it,expect,vi} from "vitest";
import {PdfSignatureDialog} from "@/components/lf/pdf-signature-dialog";
const context={clearRect:vi.fn(),fillText:vi.fn(),measureText:vi.fn(()=>({width:120})),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),stroke:vi.fn(),drawImage:vi.fn(),getImageData:vi.fn(()=>{const data=new Uint8ClampedArray(640*260*4);data[3]=255;return {data};}),font:""};
beforeEach(()=>{
 vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
 vi.spyOn(HTMLCanvasElement.prototype,"toDataURL").mockReturnValue("data:image/png;base64,TEST");
});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
it("types with selectable fonts and exports the displayed mark as PNG",async()=>{
 const apply=vi.fn();
 render(<PdfSignatureDialog open onClose={()=>{}} onApply={apply}/>);
 fireEvent.change(screen.getByLabelText("Signature name"),{target:{value:"Jane Doe"}});
 fireEvent.change(screen.getByLabelText("Signature font"),{target:{value:"elegant"}});
 await waitFor(()=>expect(context.font).toContain("Georgia"));
 expect(context.fillText).toHaveBeenCalledWith("Jane Doe",320,130);
 fireEvent.click(screen.getByRole("button",{name:"Apply signature"}));
 expect(apply).toHaveBeenCalledWith("data:image/png;base64,TEST");
});
it("allows drawing and clears ink without submitting a blank canvas",()=>{
 const apply=vi.fn();
 render(<PdfSignatureDialog open onClose={()=>{}} onApply={apply}/>);
 fireEvent.click(screen.getByRole("button",{name:"Draw"}));
 const canvas=screen.getByLabelText("Signature preview or drawing area");
 expect(canvas).toHaveStyle({backgroundColor:"#ffffff"});expect((canvas as HTMLCanvasElement).style.touchAction).toBe("none");
 expect(screen.getByRole("button",{name:"Apply signature"})).toBeDisabled();
 fireEvent.pointerDown(canvas,{clientX:10,clientY:10,pointerId:1,pointerType:"touch"});
 fireEvent.pointerMove(canvas,{clientX:50,clientY:30,pointerId:1,pointerType:"touch"});
 fireEvent.pointerUp(canvas,{pointerId:1,pointerType:"touch"});
 expect(context.stroke).toHaveBeenCalled();
 expect(screen.getByRole("button",{name:"Apply signature"})).toBeEnabled();
 fireEvent.click(screen.getByRole("button",{name:"Clear drawing"}));
 expect(screen.getByRole("button",{name:"Apply signature"})).toBeDisabled();
});
