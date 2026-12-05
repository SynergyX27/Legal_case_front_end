import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useStore } from "@/lib/store";
import { LayoutPicker } from "@/components/lf/layout-picker";
import { applyLayout, savedLayout, useLayoutPreference } from "@/lib/layout-preference";
vi.mock("@tanstack/react-router", async () => {
  const { forwardRef } = await import("react");
  return {
    Link: forwardRef<HTMLAnchorElement, any>(({ to, children, search, ...props }, ref) => (
      <a href={to} ref={ref} {...props}>
        {children}
      </a>
    )),
    useNavigate: () => vi.fn(),
    useRouterState: ({ select }: any) => select({ location: { pathname: "/dashboard" } }),
  };
});
vi.mock("@/components/lf/file-upload-worker", () => ({ FileUploadWorker: () => null }));
vi.mock("@/components/lf/case-form-dialog", () => ({ CaseFormDialog: () => null }));
vi.mock("@/components/lf/invoice-dialog", () => ({ InvoiceDialog: () => null }));
vi.mock("@/components/lf/client-dialog", () => ({ ClientDialog: () => null }));
vi.mock("@/components/lf/messenger", () => ({ FloatingMessenger: () => null }));
import { AppShell } from "@/components/lf/app-shell";
function Probe() {
  const { layout } = useLayoutPreference();
  return <output aria-label="Active layout">{layout}</output>;
}
beforeEach(() => {
  localStorage.clear();
  useStore.setState({
    sessionUserId: "owner",
    users: [
      { id: "owner", name: "Owner", email: "owner@test.invalid", role: "owner", status: "Active" },
      { id: "customer", name: "Customer", role: "customer", status: "Active", clientId: "client" },
    ] as any,
    cases: [],
    clients: [],
    conversations: [],
    notifications: [],
    chatRead: {},
    logout: vi.fn(async () => {}),
  });
});
afterEach(cleanup);
it("defaults to classic and previews without saving, cancels, applies and restores independently of colors", () => {
  localStorage.setItem("legalflow.palette.owner", "violet");
  render(
    <>
      <Probe />
      <LayoutPicker />
    </>,
  );
  expect(screen.getByLabelText("Active layout")).toHaveTextContent("classic");
  fireEvent.click(screen.getByRole("button", { name: /Compact sidebar/ }));
  expect(screen.getByLabelText("Active layout")).toHaveTextContent("classic");
  fireEvent.click(screen.getByRole("button", { name: "Preview layout" }));
  expect(screen.getByLabelText("Active layout")).toHaveTextContent("compact");
  expect(savedLayout("owner")).toBe("classic");
  fireEvent.click(screen.getByRole("button", { name: "Cancel layout preview" }));
  expect(screen.getByLabelText("Active layout")).toHaveTextContent("classic");
  fireEvent.click(screen.getByRole("button", { name: /Top navigation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Apply layout" }));
  expect(savedLayout("owner")).toBe("top");
  fireEvent.click(screen.getByRole("button", { name: "Restore default layout" }));
  expect(savedLayout("owner")).toBe("classic");
  expect(localStorage.getItem("legalflow.palette.owner")).toBe("violet");
});
it("keeps saved layouts separate between accounts and discards an unsaved preview on leaving settings", () => {
  applyLayout("owner", "compact");
  const view = render(
    <>
      <Probe />
      <LayoutPicker />
    </>,
  );
  expect(screen.getByLabelText("Active layout")).toHaveTextContent("compact");
  fireEvent.click(screen.getByRole("button", { name: /Top navigation/ }));
  fireEvent.click(screen.getByRole("button", { name: "Preview layout" }));
  expect(screen.getByLabelText("Active layout")).toHaveTextContent("top");
  view.unmount();
  render(<Probe />);
  expect(screen.getByLabelText("Active layout")).toHaveTextContent("compact");
  act(() => useStore.setState({ sessionUserId: "customer" }));
  expect(screen.getByLabelText("Active layout")).toHaveTextContent("classic");
  expect(savedLayout("owner")).toBe("compact");
});
it("uses the compact rail, allows temporary expansion and restores the full default sidebar", () => {
  applyLayout("owner", "compact");
  render(
    <AppShell>
      <LayoutPicker />
    </AppShell>,
  );
  expect(document.querySelector(".desktop-sidebar")).toHaveClass("is-collapsed");
  fireEvent.click(screen.getByRole("button", { name: "Toggle sidebar" }));
  expect(document.querySelector(".desktop-sidebar")).not.toHaveClass("is-collapsed");
  fireEvent.click(screen.getByRole("button", { name: "Restore default layout" }));
  expect(document.querySelector(".workspace-app")).toHaveAttribute("data-layout", "classic");
  expect(document.querySelector(".desktop-sidebar")).not.toHaveClass("is-collapsed");
});
it("top navigation provides grouped sections and preserves the mobile menu drawer", () => {
  applyLayout("owner", "top");
  render(
    <AppShell>
      <p>Content</p>
    </AppShell>,
  );
  const nav = screen.getByRole("navigation", { name: "Top navigation" });
  expect(within(nav).getByRole("link", { name: "Case files" })).toHaveAttribute("href", "/cases");
  fireEvent.keyDown(within(nav).getByRole("button", { name: "Management" }), { key: "Enter" });
  expect(screen.getByRole("menuitem", { name: "Settings" })).toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
  expect(screen.getByRole("dialog", { name: "Navigation menu" })).toBeInTheDocument();
});
it("customer top navigation does not expose company administration", () => {
  useStore.setState({ sessionUserId: "customer" });
  applyLayout("customer", "top");
  render(
    <AppShell>
      <p>Customer content</p>
    </AppShell>,
  );
  const nav = screen.getByRole("navigation", { name: "Top navigation" });
  expect(within(nav).queryByRole("link", { name: "File Manager" })).not.toBeInTheDocument();
  fireEvent.keyDown(within(nav).getByRole("button", { name: "Management" }), { key: "Enter" });
  expect(screen.getByRole("menuitem", { name: "Settings" })).toBeInTheDocument();
  expect(screen.queryByRole("menuitem", { name: "People & access" })).not.toBeInTheDocument();
  expect(screen.queryByRole("menuitem", { name: "Company documents" })).not.toBeInTheDocument();
});
