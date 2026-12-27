import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { api } from "@/lib/api";
import { ProfileAgreements } from "@/components/lf/profile-agreements";
vi.mock("@/lib/api",()=>({api:vi.fn()}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
it("shows completed agreement links and never shows a previous profile's agreement",async()=>{
  vi.mocked(api).mockImplementation(async path=>({
    agreements:path.endsWith("/a")?[{id:"signed-a",title:"Agreement for A",completedAt:"2026-12-27T12:00:00.000Z",workspaceName:"Contract",caseNumber:"LF-001",bytes:100}]:[]
  }));
  const {rerender}=render(<ProfileAgreements member="a"/>);
  expect(await screen.findByText("Agreement for A")).toBeInTheDocument();
  expect(screen.getByRole("link",{name:"Signed PDF"})).toHaveAttribute("href","/api/profile/agreements/a/signed-a/pdf");
  expect(screen.getByRole("link",{name:"Certificate"})).toHaveAttribute("href","/api/profile/agreements/a/signed-a/certificate");
  rerender(<ProfileAgreements member="b"/>);
  expect(screen.queryByText("Agreement for A")).not.toBeInTheDocument();
  expect(await screen.findByText("No fully signed agreements yet.")).toBeInTheDocument();
});
it("shows a failed authorization without stale data",async()=>{
  vi.mocked(api).mockRejectedValue(new Error("Private agreement access required."));
  render(<ProfileAgreements member="other"/>);
  await waitFor(()=>expect(screen.getByRole("alert")).toHaveTextContent("Private agreement access required."));
  expect(screen.queryByRole("link",{name:"Signed PDF"})).not.toBeInTheDocument();
});
