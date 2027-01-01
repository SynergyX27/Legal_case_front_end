import { userErrorMessage } from "./user-error";
let csrf: string | null = null;
export function resetCsrf() {
  csrf = null;
}
export async function api<T = any>(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<T> {
  const bridge = window as unknown as {
    ReactNativeWebView?: unknown;
    __LF_NATIVE_AUTH_READY?: boolean;
  };
  if (bridge.ReactNativeWebView && !bridge.__LF_NATIVE_AUTH_READY)
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        window.removeEventListener("legalflow-native-ready", done);
        resolve();
      };
      const timer = setTimeout(done, 5000);
      window.addEventListener("legalflow-native-ready", done);
    });
  const method = options.method ?? "GET";
  if (method !== "GET" && !csrf) await api("/auth/session");
  const form = options.body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: {
        ...(options.body && !form ? { "Content-Type": "application/json" } : {}),
        ...(method !== "GET" ? { "X-CSRF-Token": csrf ?? "" } : {}),
        ...options.headers,
      },
      body:
        options.body === undefined
          ? undefined
          : form
            ? (options.body as FormData)
            : JSON.stringify(options.body),
      signal: AbortSignal.timeout(
        form || path.startsWith("/document-automation/jobs") ||
          ["/cases/import/commit", "/cases/bulk", "/cases/team", "/reports/cases/export"].includes(
            path,
          )
          ? 120000
          : 30000,
      ),
    });
  } catch {
    throw new Error(
      "relmm could not connect. Check your internet connection, then reopen the item and check whether your earlier change was saved before trying again.",
    );
  }
  const data = await response.json().catch(() => {
    if (response.status === 401) csrf = null;
    throw new Error(
      userErrorMessage("The server returned an unreadable response", response.status),
    );
  });
  if (!response.ok) {
    if(response.status===428) window.dispatchEvent(new Event("relmm-terms-required"));
    const error = Object.assign(new Error(userErrorMessage(data.error, response.status)), {
      status: response.status,
      code: data.code,
      title: data.title,
      guidance: data.guidance,
      requestId: data.requestId,
      fieldErrors: data.fieldErrors,
    });
    if (response.status === 401) csrf = null;
    throw error;
  }
  if (data.csrfToken) csrf = data.csrfToken;
  return data;
}

export async function apiBlob(path: string, body: unknown): Promise<Blob> {
  if (!csrf) await api("/auth/session");
  let r: Response;
  try {
    r = await fetch(`/api${path}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf ?? "" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120000),
    });
  } catch {
    throw new Error(
      "The report connection was interrupted. Check your internet connection, then try a smaller selection of cases. If it continues, contact your administrator.",
    );
  }
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(
      userErrorMessage(
        e.error ||
          "The report could not be prepared. Try a smaller selection of cases and generate it again.",
        r.status,
      ),
    );
  }
  return r.blob();
}

// XHR exposes transport progress. 100% means sent to the server; the response
// still needs to confirm that Dropbox storage and the database write finished.
export async function apiUpload(
  path: string,
  options: { body: FormData; headers: Record<string, string> },
  progress: (percent: number) => void,
) {
  if (!csrf) await api("/auth/session");
  return new Promise<unknown>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api${path}`);
    xhr.withCredentials = true;
    xhr.timeout = 120000;
    xhr.setRequestHeader("X-CSRF-Token", csrf || "");
    for (const [key, value] of Object.entries(options.headers)) xhr.setRequestHeader(key, value);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progress(Math.round((e.loaded / e.total) * 100));
    };
    const network = () =>
      reject(
        new Error(
          "Upload connection interrupted. Your file remains in the queue and will retry with the same upload reference. Keep relmm open and check your connection.",
        ),
      );
    xhr.onerror = network;
    xhr.ontimeout = network;
    xhr.onabort = network;
    xhr.onload = () => {
      if (xhr.status === 401) csrf = null;
      let data: any;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        reject(
          new Error(
            "Could not confirm the upload. It will retry safely using the same upload reference.",
          ),
        );
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        if(xhr.status===428) window.dispatchEvent(new Event("relmm-terms-required"));
        reject(
          Object.assign(new Error(userErrorMessage(data.error, xhr.status)), {
            status: xhr.status,
          }),
        );
        return;
      }
      resolve(data);
    };
    xhr.send(options.body);
  });
}
