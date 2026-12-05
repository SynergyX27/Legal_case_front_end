import { expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
vi.mock("@/lib/api", () => {
  const mock = vi.fn();
  return { api: mock, apiUpload: mock };
});
import { api } from "@/lib/api";
it("persists files across queue reloads, retries a connection failure, and isolates accounts", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal(
    "FormData",
    class {
      data: any[] = [];
      append(...args: any[]) {
        this.data.push(args);
      }
    },
  );
  let queue = await import("@/lib/file-upload-queue");
  await queue.enqueueFiles("user-a", "case-a", "vis-to", [
    { name: "photo.jpg", bytes: "photo-content" } as any,
  ]);
  await queue.enqueueFiles("user-b", "case-b", "writ", [{ name: "writ.pdf" } as any]);
  expect(await queue.pendingUploads("user-a")).toHaveLength(1);
  vi.mocked(api).mockRejectedValueOnce(new Error("Connection lost"));
  await queue.processUploads(
    "user-a",
    () => true,
    () => {},
  );
  expect((await queue.pendingUploads("user-a"))[0].state).toBe("retry");
  vi.resetModules();
  queue = await import("@/lib/file-upload-queue");
  expect((await queue.pendingUploads("user-a"))[0].name).toBe("photo.jpg");
  const reloadedApi = (await import("@/lib/api")).api;
  vi.mocked(reloadedApi).mockResolvedValue({ ok: true });
  await queue.retryUploads("user-a");
  await queue.processUploads(
    "user-a",
    () => true,
    () => {},
  );
  expect(await queue.pendingUploads("user-a")).toHaveLength(0);
  expect(await queue.pendingUploads("user-b")).toHaveLength(1);
  expect(reloadedApi).toHaveBeenCalledWith(
    "/documents",
    expect.objectContaining({
      headers: expect.objectContaining({ "X-Upload-Id": expect.any(String) }),
    }),
    expect.any(Function),
  );
  vi.unstubAllGlobals();
});

it("refreshes once after a complete batch and preserves per-file results", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal(
    "FormData",
    class {
      data: any[] = [];
      append(...args: any[]) {
        this.data.push(args);
      }
    },
  );
  const queue = await import("@/lib/file-upload-queue");
  const done = vi.fn(),
    batch = vi.fn();
  const stop = queue.subscribeUploadBatch(batch);
  vi.mocked(api).mockReset();
  vi.mocked(api).mockImplementation(async (...args: any[]) => {
    expect(done).not.toHaveBeenCalled();
    args[2]?.(100);
    return { ok: true };
  });
  await queue.enqueueFiles(
    "batch-user",
    "case",
    "vis-to",
    [1, 2, 3].map((n) => ({ name: `photo${n}.jpg`, size: 20 }) as File),
  );
  await queue.processUploads("batch-user", () => true, done);
  expect(done).toHaveBeenCalledTimes(1);
  expect(batch).toHaveBeenCalledTimes(1);
  expect(
    (await queue.uploadDisplay("batch-user")).filter((r) => r.state === "complete"),
  ).toHaveLength(3);
  expect(await queue.pendingUploads("batch-user")).toHaveLength(0);
  stop();
  vi.unstubAllGlobals();
});
it("company uploads retry using the same reference and keep their destination folder", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal(
    "FormData",
    class {
      data: any[] = [];
      append(...args: any[]) {
        this.data.push(args);
      }
    },
  );
  const queue = await import("@/lib/file-upload-queue");
  vi.mocked(api).mockReset();
  vi.mocked(api).mockRejectedValueOnce(Object.assign(new Error("Too large"), { status: 413 }));
  await queue.enqueueCompanyFiles("company-user", "policies", [
    { name: "policy.pdf", size: 20 } as File,
  ]);
  await queue.processUploads(
    "company-user",
    () => true,
    () => {},
  );
  const row = (await queue.pendingUploads("company-user"))[0];
  expect(row.state).toBe("blocked");
  await queue.retryUploads("company-user");
  vi.mocked(api).mockResolvedValue({ ok: true });
  await queue.processUploads(
    "company-user",
    () => true,
    () => {},
  );
  const calls = vi.mocked(api).mock.calls as any[];
  expect(calls[0][0]).toBe("/company-files");
  expect(calls[1][0]).toBe("/company-files");
  expect(calls[0][1].headers["X-Upload-Id"]).toBe(calls[1][1].headers["X-Upload-Id"]);
  expect(calls[1][1].body.data).toContainEqual(["companyFolderId", "policies"]);
  expect(calls[1][1].body.data.some((r: any[]) => r[0] === "caseId")).toBe(false);
  vi.unstubAllGlobals();
});
