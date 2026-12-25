import type { IPublicClientApplication } from "@azure/msal-browser";

export const microsoftConfigured = Boolean(
  import.meta.env["VITE_MICROSOFT_CLIENT_ID"]?.trim() &&
  import.meta.env["VITE_MICROSOFT_TENANT_ID"]?.trim()
);

let clientPromise: Promise<IPublicClientApplication> | undefined;
async function getClient() {
  if (!microsoftConfigured) throw new Error("Microsoft 365 is not configured.");
  if (!clientPromise) {
    clientPromise = import("@azure/msal-browser").then(async ({ PublicClientApplication }) => {
      const client = new PublicClientApplication({
        auth: {
          clientId: import.meta.env["VITE_MICROSOFT_CLIENT_ID"].trim(),
          authority: "https://login.microsoftonline.com/" + encodeURIComponent(import.meta.env["VITE_MICROSOFT_TENANT_ID"].trim()),
          redirectUri: window.location.origin + "/microsoft-redirect.html",
        },
        cache: { cacheLocation: "memoryStorage" },
      });
      await client.initialize();
      return client;
    }).catch(error => { clientPromise = undefined; throw error; });
  }
  return clientPromise;
}

export async function prepareMicrosoft(): Promise<void> { await getClient(); }

export async function createMicrosoftCopy(makeFile: () => Promise<File>): Promise<{ name: string; url: string }> {
  const client = await getClient();
  const auth = await client.loginPopup({ scopes: ["Files.ReadWrite"] });
  if (!auth.accessToken) throw new Error("Microsoft sign-in did not return file access.");
  const file = await makeFile();
  // Unique name prevents overwriting an existing OneDrive file.
  const name = crypto.randomUUID().slice(0, 8) + "-" + file.name;
  const response = await fetch(
    "https://graph.microsoft.com/v1.0/me/drive/root:/" + encodeURIComponent(name) + ":/content",
    { method: "PUT", headers: { Authorization: "Bearer " + auth.accessToken, "Content-Type": file.type }, body: file }
  );
  if (!response.ok) {
    const detail = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    if (detail?.error?.message?.toLowerCase().includes("does not have a spo license")) {
      throw new Error("This Microsoft organization has no SharePoint Online license for business OneDrive. You can still download or save the file in Document Studio.");
    }
    if (response.status === 403) throw new Error("Microsoft denied access. Check the account's OneDrive access and consent settings.");
    throw new Error("Microsoft could not create the file. Check OneDrive availability and try again.");
  }
  const item = await response.json() as { name?: string; webUrl?: string };
  if (!item.webUrl || new URL(item.webUrl).protocol !== "https:")
    throw new Error("The file may have been created in OneDrive, but Microsoft did not return a valid opening link. Check OneDrive before retrying.");
  return { name: item.name || name, url: item.webUrl };
}
