import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SendSigningDialog } from "../components/lf/send-signing-dialog";
import { api } from "../lib/api";
vi.mock("../lib/api",()=>({api:vi.fn().mockResolvedValue({id:"request"})}));

function Workspace({hasSignature}:{hasSignature:boolean}) {
  const [open,setOpen]=useState(false);
  return <div style={{position:"fixed",inset:0,zIndex:80}}>
    <button onClick={()=>setOpen(true)}>Send for signature</button>
    <SendSigningDialog open={open} onClose={()=>setOpen(false)} title="Agreement"
      hasSignature={hasSignature} prepare={async()=>new File(["pdf"],"Agreement.pdf",{type:"application/pdf"})}/>
  </div>;
}
it("opens the recipient dialog above the workspace and submits the email",async()=>{
  render(<Workspace hasSignature/>);
  fireEvent.click(screen.getByRole("button",{name:"Send for signature"}));
  const dialog=screen.getByRole("dialog");
  expect(dialog.className).toContain("studio-dialog-content");
  expect(document.querySelector(".studio-dialog-overlay")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Recipient email"),{target:{value:"client@example.com"}});
  fireEvent.click(screen.getByRole("button",{name:"Send email"}));
  await waitFor(()=>expect(api).toHaveBeenCalled());
  const [path,options]=vi.mocked(api).mock.calls[0];
  expect(path).toBe("/signing/send");
  expect((options?.body as FormData).get("email")).toBe("client@example.com");
  expect(await screen.findByRole("status")).toHaveTextContent("Signing link sent");
});
it("shows how to add a field before sending",()=>{
  render(<Workspace hasSignature={false}/>);
  fireEvent.click(screen.getByRole("button",{name:"Send for signature"}));
  expect(screen.getByRole("alert")).toHaveTextContent("Place a signature field");
  expect(screen.getByRole("button",{name:"Send email"})).toBeDisabled();
});
