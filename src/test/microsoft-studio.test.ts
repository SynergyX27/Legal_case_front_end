import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  initialize: vi.fn(async () => {}),
  loginPopup: vi.fn(async () => ({ accessToken: "test-token" })),
}));
vi.mock("@azure/msal-browser", () => ({
  PublicClientApplication: class {
    initialize = mocks.initialize;
    loginPopup = mocks.loginPopup;
  },
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.clearAllMocks();
});
it("uploads only after sign-in and returns the Microsoft link", async () => {
  vi.stubEnv("VITE_MICROSOFT_CLIENT_ID", "client-id");
  vi.stubEnv("VITE_MICROSOFT_TENANT_ID", "tenant-id");
  const fetchMock = vi.fn(async () => ({
    ok: true, json: async () => ({ name: "sample.docx", webUrl: "https://example.sharepoint.com/file" }),
  }));
  vi.stubGlobal("fetch", fetchMock);
  const studio = await import("../lib/microsoft-studio");
  await studio.prepareMicrosoft();
  expect(fetchMock).not.toHaveBeenCalled();
  const file = new File(["sample"], "sample.docx", { type: "application/octet-stream" });
  const result = await studio.createMicrosoftCopy(async () => file);
  expect(mocks.loginPopup).toHaveBeenCalledWith({ scopes: ["Files.ReadWrite"] });
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("https://graph.microsoft.com/v1.0/me/drive/root:/"), expect.objectContaining({ method: "PUT", body: file }));
  expect(result.url).toBe("https://example.sharepoint.com/file");
});
it("does not upload when Microsoft is unconfigured", async () => {
  vi.stubEnv("VITE_MICROSOFT_CLIENT_ID", "");
  vi.stubEnv("VITE_MICROSOFT_TENANT_ID", "");
  const studio = await import("../lib/microsoft-studio");
  expect(studio.microsoftConfigured).toBe(false);
  await expect(studio.prepareMicrosoft()).rejects.toThrow("not configured");
  expect(mocks.loginPopup).not.toHaveBeenCalled();
});
