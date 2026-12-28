// Durable pending uploads are explicitly authorized offline work. No session credentials are stored.
import { apiUpload } from "./api";
export type PendingUpload = {
  id: string;
  userId: string;
  caseId: string;
  collectionId: string;
  companyFolderId?: string;
  name: string;
  file: File;
  state: "queued" | "uploading" | "retry" | "blocked";
  error?: string;
  nextAttempt: number;
  createdAt: number;
};
let running = false;
const needsRefresh = new Set<string>();
export const uploadsRunning = () => running;
const batchListeners = new Set<() => void>();
export function subscribeUploadBatch(fn: () => void) {
  batchListeners.add(fn);
  return () => {
    batchListeners.delete(fn);
  };
}
export type UploadDisplay = {
  id: string;
  userId: string;
  caseId: string;
  collectionId: string;
  companyFolderId?: string;
  name: string;
  bytes: number;
  state: PendingUpload["state"] | "complete" | "removed";
  percent: number;
  error?: string;
};
const completed = new Map<string, UploadDisplay>();
const progress = new Map<string, number>();
const progressListeners = new Set<(id: string, percent: number) => void>();
export function subscribeUploadProgress(fn: (id: string, percent: number) => void) {
  progressListeners.add(fn);
  return () => {
    progressListeners.delete(fn);
  };
}
export async function uploadDisplay(userId: string) {
  const pending = await pendingUploads(userId);
  const rows = pending.map((r) => ({
    id: r.id,
    userId: r.userId,
    caseId: r.caseId,
    collectionId: r.collectionId,
    companyFolderId: r.companyFolderId,
    name: r.name,
    bytes: r.file.size || 0,
    state: r.state,
    percent: progress.get(r.id) || 0,
    error: r.error,
  }));
  return [...completed.values()].filter((r) => r.userId === userId).concat(rows);
}

const listeners = new Set<() => void>();
export const subscribeUploads = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const changed = () => listeners.forEach((fn) => fn());
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("legalflow-pending-files", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("uploads", { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function save(row: PendingUpload) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction("uploads", "readwrite");
    t.objectStore("uploads").put(row);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
  db.close();
  changed();
}
export async function pendingUploads(userId: string): Promise<PendingUpload[]> {
  const db = await database();
  const rows = await new Promise<PendingUpload[]>((resolve, reject) => {
    const r = db.transaction("uploads").objectStore("uploads").getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  db.close();
  return rows.filter((r) => r.userId === userId).sort((a, b) => a.createdAt - b.createdAt);
}
export async function enqueueFiles(
  userId: string,
  caseId: string,
  collectionId: string,
  files: File[],
) {
  return enqueueRows(
    files.map((file) => ({
      id: crypto.randomUUID(),
      userId,
      caseId,
      collectionId,
      name: file.name,
      file,
      state: "queued" as const,
      nextAttempt: 0,
      createdAt: Date.now(),
    })),
  );
}
export async function enqueueCompanyFiles(userId: string, companyFolderId: string, files: File[]) {
  return enqueueRows(
    files.map((file) => ({
      id: crypto.randomUUID(),
      userId,
      caseId: "",
      collectionId: "",
      companyFolderId,
      name: file.name,
      file,
      state: "queued" as const,
      nextAttempt: 0,
      createdAt: Date.now(),
    })),
  );
}
async function enqueueRows(rows: PendingUpload[]) {
  if (!rows.length) return;
  // Persist the whole selection atomically, then start the worker once.
  const clearHistory = (await pendingUploads(rows[0].userId)).length === 0;
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("uploads", "readwrite");
      for (const row of rows) tx.objectStore("uploads").put(row);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Device storage is full"));
    });
  } finally {
    db.close();
  }
  const userId = rows[0].userId;
  if (clearHistory)
    for (const [id, row] of completed) if (row.userId === userId) completed.delete(id);
  changed();
}
export async function discardUpload(id: string, userId: string) {
  const row = (await pendingUploads(userId)).find((r) => r.id === id);
  if (!row || row.state === "uploading") return;
  completed.set(row.id, {
    id: row.id,
    userId: row.userId,
    caseId: row.caseId,
    collectionId: row.collectionId,
    companyFolderId: row.companyFolderId,
    name: row.name,
    bytes: row.file.size || 0,
    state: "removed",
    percent: 0,
  });
  await remove(id);
}
async function remove(id: string) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const t = db.transaction("uploads", "readwrite");
    t.objectStore("uploads").delete(id);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
  db.close();
  changed();
}
export async function retryUploads(userId: string) {
  for (const row of (await pendingUploads(userId)).filter((r) => r.state !== "uploading"))
    await save({ ...row, state: "queued", nextAttempt: 0, error: undefined });
}
export async function processUploads(userId: string, isCurrent: () => boolean, onDone: () => void) {
  if (running || !navigator.onLine) return;
  running = true;

  let lastStarted = 0;
  const work = async () => {
    while (true) {
      const row = (await pendingUploads(userId)).find(
        (r) => r.state !== "blocked" && r.nextAttempt <= Date.now(),
      );
      if (!row) break;
      if (!isCurrent() || !navigator.onLine || document.visibilityState === "hidden") break;
      if (row.state === "blocked" || row.nextAttempt > Date.now()) continue;
      progress.set(row.id, 0);
      await save({ ...row, state: "uploading", nextAttempt: Date.now() + 120000 });
      try {
        if (!isCurrent()) {
          await save({ ...row, state: "queued", nextAttempt: 0 });
          break;
        }
        const form = new FormData();
        if (row.companyFolderId !== undefined) {
          if (row.companyFolderId) form.append("companyFolderId", row.companyFolderId);
        } else {
          form.append("caseId", row.caseId);
          form.append("collectionId", row.collectionId);
        }
        form.append("file", row.file, row.name);
        const gap = 550 - (Date.now() - lastStarted);
        if (gap > 0) await new Promise((resolve) => setTimeout(resolve, gap));
        if (!isCurrent()) {
          await save({ ...row, state: "queued", nextAttempt: 0 });
          break;
        }
        lastStarted = Date.now();
        await apiUpload(
          row.companyFolderId !== undefined ? "/company-files" : "/documents",
          {
            body: form,
            headers: { "X-Upload-Id": row.id, "X-Upload-User": userId },
          },
          (percent) => {
            progress.set(row.id, percent);
            progressListeners.forEach((fn) => fn(row.id, percent));
          },
        );
        completed.set(row.id, {
          id: row.id,
          userId: row.userId,
          caseId: row.caseId,
          collectionId: row.collectionId,
          companyFolderId: row.companyFolderId,
          name: row.name,
          bytes: row.file.size || 0,
          state: "complete",
          percent: 100,
        });
        while (completed.size > 2000) completed.delete(completed.keys().next().value!);
        progress.delete(row.id);
        needsRefresh.add(userId);
        await remove(row.id);
      } catch (e) {
        completed.delete(row.id);
        const error = e as Error & { status?: number };
        await save({
          ...row,
          state: [403, 404, 413, 422, 428].includes(error.status || 0) ? "blocked" : "retry",
          error: error.message,
          nextAttempt: Date.now() + (error.status === 429 ? 65000 : 30000),
        });
        if (!error.status || error.status === 401 || !isCurrent()) break;
      }
    }
  };
  try {
    if (navigator.locks)
      await navigator.locks.request(
        "legalflow-file-uploads",
        { ifAvailable: true },
        async (lock) => {
          if (lock) await work();
        },
      );
    else await work();
  } finally {
    running = false;
    const remaining = await pendingUploads(userId);
    if (
      needsRefresh.has(userId) &&
      !remaining.some((row) => row.state === "queued" || row.state === "uploading")
    ) {
      needsRefresh.delete(userId);
      onDone();
      batchListeners.forEach((fn) => fn());
    }
  }
}
