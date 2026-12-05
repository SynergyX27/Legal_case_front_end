import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FolderPreview, loadPreviewFiles, PreviewBody } from "@/components/lf/folder-preview";
import type { Attachment } from "@/lib/domain";
import { api } from "@/lib/api";
vi.mock("@/lib/api", () => ({ api: vi.fn() }));
const mockedApi = vi.mocked(api);
const file = (id: number, type: Attachment["type"] = "image") =>
  ({
    id: String(id),
    name: `File ${id}`,
    type,
    url: `/api/documents/${id}/content`,
    size: "10 KB",
    uploadedBy: "Tester",
  }) as Attachment;
afterEach(cleanup);
beforeEach(() => vi.resetAllMocks());
it("loads every metadata page, retains scope and removes overlapping IDs", async () => {
  mockedApi
    .mockResolvedValueOnce({ files: Array.from({ length: 40 }, (_, i) => file(i)), hasMore: true })
    .mockResolvedValueOnce({ files: [file(39), file(40)], hasMore: false });
  const result = await loadPreviewFiles(
    { caseId: "case1", title: "Case", collectionId: "docs", q: "abc", approval: "approved" },
    () => false,
  );
  expect(result).toHaveLength(41);
  expect(mockedApi.mock.calls[1][0]).toContain("offset=40");
  expect(mockedApi.mock.calls[1][0]).toContain("collectionId=docs&q=abc&approval=approved");
});
it("does not load any metadata after cancellation", async () => {
  expect(await loadPreviewFiles({ caseId: "c", title: "Case" }, () => true)).toEqual([]);
  expect(mockedApi).not.toHaveBeenCalled();
});
it("opens the requested file, navigates mixed formats and respects boundaries", async () => {
  mockedApi.mockResolvedValue({
    files: [file(1), file(2, "word"), file(3, "audio")],
    hasMore: false,
  });
  render(
    <FolderPreview scope={{ caseId: "c", title: "Case A", initialId: "2" }} onClose={vi.fn()} />,
  );
  await screen.findByText("2 of 3 · File 2");
  expect(screen.getByText(/This format needs its own application/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByLabelText("File 3")).toHaveAttribute("src", "/api/documents/3/content");
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowLeft" });
  expect(screen.getByText("2 of 3 · File 2")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "View file 1: File 1" }));
  expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
  expect(screen.getByRole("link", { name: "Download file" })).toHaveAttribute(
    "href",
    "/api/documents/1/content?download=1",
  );
});
it("keeps navigation available when an image fails", async () => {
  mockedApi.mockResolvedValue({ files: [file(1), file(2)], hasMore: false });
  render(<FolderPreview scope={{ caseId: "c", title: "Case" }} onClose={vi.fn()} />);
  await screen.findByText("1 of 2 · File 1");
  fireEvent.error(screen.getAllByAltText("File 1")[0]);
  expect(screen.getByText(/Preview unavailable/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("2 of 2 · File 2")).toBeInTheDocument();
});
it("shows errors with a retry and handles empty folders", async () => {
  mockedApi
    .mockRejectedValueOnce(new Error("Access denied"))
    .mockResolvedValueOnce({ files: [], hasMore: false });
  render(<FolderPreview scope={{ caseId: "c", title: "Case" }} onClose={vi.fn()} />);
  await screen.findByText("Access denied");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("No files available in this folder.");
});
it("ignores late responses after closing", async () => {
  let finish!: (value: unknown) => void;
  mockedApi.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { rerender } = render(
    <FolderPreview scope={{ caseId: "old", title: "Old" }} onClose={vi.fn()} />,
  );
  rerender(<FolderPreview scope={null} onClose={vi.fn()} />);
  finish({ files: [file(9)], hasMore: false });
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});
it("renders PDF inline using the protected content URL", () => {
  render(<PreviewBody file={file(1, "pdf")} />);
  expect(screen.getByTitle("File 1")).toHaveAttribute("src", "/api/documents/1/content");
});
