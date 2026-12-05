import { it, expect, vi, afterEach } from "vitest";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});
it("reports bytes separately from confirmed completion and sends CSRF with the stable upload id", async () => {
  let instance: any;
  class FakeXHR {
    upload: any = {};
    headers: Record<string, string> = {};
    status = 200;
    responseText = '{"ok":true}';
    withCredentials = false;
    timeout = 0;
    constructor() {
      instance = this;
    }
    open = vi.fn();
    setRequestHeader(k: string, v: string) {
      this.headers[k] = v;
    }
    send = vi.fn();
  }
  vi.stubGlobal("XMLHttpRequest", FakeXHR);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ csrfToken: "csrf-test" }), { status: 200 })),
  );
  const { apiUpload } = await import("@/lib/api");
  const progress = vi.fn(),
    done = vi.fn();
  const promise = apiUpload(
    "/documents",
    { body: new FormData(), headers: { "X-Upload-Id": "stable-id" } },
    progress,
  ).then(done);
  await vi.waitFor(() => expect(instance?.send).toHaveBeenCalled());
  instance.upload.onprogress({ lengthComputable: true, loaded: 100, total: 100 });
  expect(progress).toHaveBeenCalledWith(100);
  expect(done).not.toHaveBeenCalled();
  expect(instance.headers["X-CSRF-Token"]).toBe("csrf-test");
  expect(instance.headers["X-Upload-Id"]).toBe("stable-id");
  expect(instance.withCredentials).toBe(true);
  instance.onload();
  await promise;
  expect(done).toHaveBeenCalledWith({ ok: true });
});
