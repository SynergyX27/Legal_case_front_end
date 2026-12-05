import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FileThumbnail, FilePreviewNavigation } from "@/components/lf/file-thumbnail";
import type { Attachment } from "@/lib/domain";
const file = {
  id: "one",
  name: "photo.jpg",
  type: "image",
  url: "/api/documents/one/content",
  updatedAt: "2026-11-29",
} as Attachment;
afterEach(cleanup);
it("browses with a lazy thumbnail and never falls back to fetching the original", () => {
  render(<FileThumbnail file={file} />);
  const img = screen.getByRole("img");
  expect(img).toHaveAttribute("src", "/api/documents/one/thumbnail?v=2026-11-29");
  expect(img).toHaveAttribute("loading", "lazy");
  fireEvent.error(img);
  expect(screen.queryByAltText("photo.jpg")).toBeNull();
});
it("company gallery uses its protected thumbnail endpoint", () => {
  render(<FileThumbnail file={{ ...file, url: "/api/company-files/one/content" }} />);
  expect(screen.getByRole("img")).toHaveAttribute(
    "src",
    "/api/company-files/one/thumbnail?v=2026-11-29",
  );
});
it("preview navigation opens only a selected file from the current batch", () => {
  const second = { ...file, id: "two" };
  const select = vi.fn();
  render(<FilePreviewNavigation files={[file, second]} current={file} onSelect={select} />);
  expect(screen.getByRole("button", { name: "Previous file" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Next file" }));
  expect(select).toHaveBeenCalledWith(second);
});
