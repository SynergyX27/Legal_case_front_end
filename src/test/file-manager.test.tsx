import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useStore } from "@/lib/store";
import { api } from "@/lib/api";
vi.mock("@/lib/api", () => ({ api: vi.fn() }));
vi.mock("@/lib/file-upload-queue", () => ({
  pendingUploads: async () => [],
  uploadDisplay: async () => [],
  subscribeUploadBatch: () => () => {},
  subscribeUploadProgress: () => () => {},
  uploadsRunning: () => false,
  subscribeUploads: () => () => {},
  enqueueFiles: vi.fn(),
  retryUploads: vi.fn(),
  discardUpload: vi.fn(),
}));
import { FileManager } from "@/components/lf/file-manager";
const file = {
  id: "file-a",
  name: "Writ.pdf",
  type: "pdf",
  approval: "pending",
  updatedAt: "2026-11-27T00:00:00.000Z",
  url: "/api/documents/file-a/content",
  size: "2 KB",
  collectionId: "writ",
};
function setup(role: string) {
  useStore.setState({
    sessionUserId: "me",
    users: [{ id: "me", name: "Me", role, status: "Active" }] as any,
    refresh: vi.fn(async () => {}),
  });
  vi.mocked(api).mockImplementation(async (path) =>
    path.includes("/folders")
      ? {
          folders: [
            { id: "case-a", number: "LF-001", tenant: "John", address: "100 Main St", files: 1 },
          ],
          hasMore: false,
        }
      : path.includes("/collections")
        ? {
            case: { id: "case-a", number: "LF-001", tenant: "John" },
            collections: [
              { id: "writ", name: "Writ", section: "docs", files: 1, pending: 1 },
              { id: "vis-to", name: "VIS - TO", section: "visuals", files: 0, pending: 0 },
            ],
          }
        : path.includes("/files?")
          ? { files: [file], hasMore: false }
          : { ok: true },
  );
}
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it("opens a searchable case folder, shows DOCS and VISUALS, and approves selected files", async () => {
  setup("manager");
  render(<FileManager />);
  fireEvent.click(await screen.findByRole("button", { name: /1 file.*LF-001/ }));
  expect(await screen.findByText("DOCS")).toBeInTheDocument();
  expect(screen.getByText("VISUALS")).toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: /^Writ/ }));
  fireEvent.click(await screen.findByRole("switch", { name: "Select Writ.pdf" }));
  fireEvent.click(screen.getByRole("button", { name: "Approve selected" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith("/file-manager/files", {
      method: "PATCH",
      body: { files: [{ id: "file-a", updatedAt: file.updatedAt }], action: "approve" },
    }),
  );
});
it("customers have no upload or review controls", async () => {
  setup("customer");
  vi.mocked(api).mockImplementation(async (path) =>
    path.includes("/collections")
      ? {
          case: { number: "LF-001" },
          collections: [{ id: "writ", name: "Writ", section: "docs", files: 1 }],
        }
      : { files: [{ ...file, approval: "approved" }], hasMore: false },
  );
  render(<FileManager caseId="case-a" initialCollection="writ" />);
  await screen.findByText("Writ.pdf");
  expect(screen.queryByRole("button", { name: "Upload files" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Approve selected" })).not.toBeInTheDocument();
  expect(screen.queryByRole("switch")).not.toBeInTheDocument();
});
it("switches case folders to list view and keeps paged counts explicit", async () => {
  setup("owner");
  render(<FileManager />);
  await screen.findByRole("button", { name: /1 file.*LF-001/ });
  expect(screen.getByText(/folders on this page/)).toBeInTheDocument();
  const list = screen.getByRole("button", { name: "List view" });
  fireEvent.click(list);
  expect(list).toHaveAttribute("aria-pressed", "true");
  expect(document.querySelector(".fm-folder-layout")).toHaveClass("is-list");
  fireEvent.click(screen.getByRole("button", { name: /1 file.*LF-001/ }));
  expect(await screen.findByText("DOCS")).toBeInTheDocument();
  expect(await screen.findByText("1 pending")).toBeInTheDocument();
});

it("previews a whole case directly from its view action", async () => {
  setup("owner");
  render(<FileManager />);
  fireEvent.click(await screen.findByRole("button", { name: "Preview files in LF-001" }));
  expect(await screen.findByText("1 of 1 · Writ.pdf")).toBeInTheDocument();
  expect(screen.getAllByTitle("Writ.pdf").find((el) => el.tagName === "IFRAME")).toHaveAttribute(
    "src",
    file.url,
  );
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
});

it("queues files directly to the selected visual collection", async () => {
  setup("manager");
  const { enqueueFiles } = await import("@/lib/file-upload-queue");
  vi.mocked(enqueueFiles).mockResolvedValue(undefined);
  render(<FileManager caseId="case-a" />);
  fireEvent.click(await screen.findByRole("button", { name: "Upload files to VIS - TO" }));
  const input = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
  const image = new File(["image"], "photo.jpg", { type: "image/jpeg" });
  fireEvent.change(input, { target: { files: [image] } });
  await waitFor(() => expect(enqueueFiles).toHaveBeenCalledWith("me", "case-a", "vis-to", [image]));
});

it("opens a completed agreement without upload, selection or modification controls", async () => {
  setup("owner");
  vi.mocked(api).mockImplementation(async path => path.includes("/collections")
    ? {case:{id:"case-a",number:"LF-001"},collections:[{id:"agreements",name:"Agreements",section:"docs",files:1,pending:0,studio_agreements:true}]}
    : {files:[{...file,id:"archive-a",name:"Agreement - signed.pdf",collectionId:"agreements",approval:"approved",studioAgreement:true,url:"/api/documents/archive-a/content"}],hasMore:false});
  render(<FileManager caseId="case-a" initialCollection="agreements"/>);
  expect(await screen.findByText("Signed agreement · read-only")).toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Open"})).toBeInTheDocument();
  expect(screen.getByRole("link",{name:"Download"})).toHaveAttribute("href","/api/documents/archive-a/content?download=1");
  expect(screen.queryByRole("button",{name:"Manage"})).not.toBeInTheDocument();
  expect(screen.queryByRole("switch",{name:"Select Agreement - signed.pdf"})).not.toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"Choose files"})).not.toBeInTheDocument();
});
