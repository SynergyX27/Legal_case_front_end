import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Loader2, FileSearch } from "lucide-react";
import { api } from "@/lib/api";
import type { Attachment } from "@/lib/domain";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { FileThumbnail } from "./file-thumbnail";
import { FileTypeBadge } from "./file-type-badge";

export type PreviewScope = {
  caseId: string;
  collectionId?: string;
  title: string;
  initialId?: string;
  q?: string;
  approval?: string;
};

// Fetch metadata only. Originals are requested only for the selected file.
export async function loadPreviewFiles(scope: PreviewScope, cancelled: () => boolean) {
  const files: Attachment[] = [];
  const seen = new Set<string>();
  for (let offset = 0; offset <= 100000; offset += 40) {
    if (cancelled()) return [];
    const params = new URLSearchParams({
      pageSize: "40",
      offset: String(offset),
      collectionId: scope.collectionId || "",
      q: scope.q || "",
      approval: scope.approval || "",
    });
    const page = await api<{ files: Attachment[]; hasMore: boolean }>(
      `/file-manager/cases/${encodeURIComponent(scope.caseId)}/files?${params}`,
    );
    if (cancelled()) return [];
    for (const file of page.files)
      if (!seen.has(file.id)) {
        seen.add(file.id);
        files.push(file);
      }
    if (!page.hasMore || !page.files.length) return files;
  }
  throw new Error("This folder is too large to preview together. Open a collection instead.");
}

function DocumentPreview({ file }: { file: Attachment }) {
  const [result, setResult] = useState<{ text?: string; rows?: string[][]; error?: string } | null>(
    null,
  );
  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    async function load() {
      try {
        const response = await fetch(file.url!, {
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (!response.ok)
          throw new Error("The file could not be loaded. Try again or download it.");
        if (Number(response.headers.get("content-length")) > 20 * 1024 * 1024)
          throw new Error("Download this large document to open it.");
        const blob = await response.blob();
        if (blob.size > 20 * 1024 * 1024)
          throw new Error("Download this large document to open it.");
        const ext = file.name.split(".").pop()?.toLowerCase();
        let value;
        if (ext === "docx") {
          const { extractRawText } = await import("mammoth/mammoth.browser");
          const doc = await extractRawText({ arrayBuffer: await blob.arrayBuffer() });
          value = { text: doc.value.slice(0, 500000) };
        } else if (ext === "xlsx") {
          const { readSheet } = await import("read-excel-file/browser");
          const rows = await readSheet(blob);
          value = {
            rows: rows
              .slice(0, 1000)
              .map((row) =>
                row
                  .slice(0, 50)
                  .map((cell) =>
                    cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? ""),
                  ),
              ),
          };
        } else value = { text: (await blob.text()).slice(0, 500000) };
        if (live) setResult(value);
      } catch (e) {
        if (live) setResult({ error: (e as Error).message });
      }
    }
    void load();
    return () => {
      live = false;
      controller.abort();
    };
  }, [file.id, file.url, file.name]);
  if (!result)
    return (
      <div role="status" className="p-10 text-center">
        <Loader2 className="mx-auto animate-spin" />
        Loading document…
      </div>
    );
  if (result.error)
    return (
      <p role="alert" className="p-8 text-center">
        {result.error}
      </p>
    );
  if (result.rows)
    return (
      <div className="h-full overflow-auto p-4">
        <p className="mb-3 text-xs text-muted-foreground">
          First worksheet · up to 1,000 rows and 50 columns. Download for the full workbook.
        </p>
        <table className="w-full border-collapse text-sm">
          <tbody>
            {result.rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td className="whitespace-pre-wrap border p-2 align-top" key={j}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  return (
    <div className="h-full overflow-auto p-6">
      <p className="mb-3 text-xs text-muted-foreground">
        Text preview · download for original formatting and full contents.
      </p>
      <pre className="whitespace-pre-wrap break-words font-sans text-sm">
        {result.text || "This document contains no previewable text."}
      </pre>
    </div>
  );
}

export function PreviewBody({ file }: { file: Attachment }) {
  const [failed, setFailed] = useState(false);
  if (!file.url || failed)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-8">
        <FileTypeBadge file={file} />
        <p>Preview unavailable. Download this file to open it.</p>
      </div>
    );
  if (file.type === "image")
    return (
      <img
        src={file.url}
        alt={file.name}
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    );
  if (file.type === "pdf")
    return <iframe title={file.name} src={file.url} className="h-full w-full border-0" />;
  if (file.type === "video")
    return (
      <video
        aria-label={file.name}
        src={file.url}
        controls
        playsInline
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    );
  if (file.type === "audio")
    return (
      <div className="flex h-full flex-col items-center justify-center gap-6 p-6">
        <FileTypeBadge file={file} />
        <audio
          aria-label={file.name}
          src={file.url}
          controls
          preload="metadata"
          onError={() => setFailed(true)}
          className="w-full max-w-xl"
        />
      </div>
    );
  if (/\.(docx|xlsx|txt|csv|log|json|md)$/i.test(file.name)) return <DocumentPreview file={file} />;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
      <FileTypeBadge file={file} />
      <p>This format needs its own application. Use Download file to open it.</p>
      <p className="text-sm text-muted-foreground">
        You can still use Previous and Next to browse the folder.
      </p>
    </div>
  );
}

export function FolderPreview({
  scope,
  onClose,
}: {
  scope: PreviewScope | null;
  onClose: () => void;
}) {
  const [files, setFiles] = useState<Attachment[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!scope) return;
    let live = true;
    setFiles([]);
    setIndex(0);
    setError("");
    setLoading(true);
    loadPreviewFiles(scope, () => !live)
      .then((items) => {
        if (!live) return;
        setFiles(items);
        setIndex(
          Math.max(
            0,
            items.findIndex((f) => f.id === scope.initialId),
          ),
        );
      })
      .catch((e) => {
        if (live) setError((e as Error).message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [scope, retry]);
  const current = files[index];
  const move = (delta: number) =>
    setIndex((i) => Math.max(0, Math.min(files.length - 1, i + delta)));
  return (
    <Dialog
      open={!!scope}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="flex h-[92dvh] max-h-[960px] flex-col gap-3 overflow-hidden p-4 sm:max-w-6xl sm:p-5"
        onKeyDown={(event) => {
          const target = event.target as HTMLElement;
          if (target.closest("input,textarea,select,video,audio,iframe")) return;
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            move(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <DialogHeader className="shrink-0 pr-7">
          <DialogTitle className="truncate">{scope?.title || "Folder preview"}</DialogTitle>
          <DialogDescription>
            Browse files with Previous and Next, the arrow keys, or the thumbnail strip.
          </DialogDescription>
        </DialogHeader>
        <div className="flex shrink-0 items-center justify-between gap-2 border-y py-2">
          <Button
            variant="outline"
            size="sm"
            disabled={loading || index === 0 || !current}
            onClick={() => move(-1)}
          >
            <ChevronLeft />
            Previous
          </Button>
          <span aria-live="polite" className="min-w-0 truncate text-sm">
            {current
              ? `${index + 1} of ${files.length} · ${current.name}`
              : loading
                ? "Loading folder…"
                : "Folder preview"}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={loading || !current || index >= files.length - 1}
            onClick={() => move(1)}
          >
            Next
            <ChevronRight />
          </Button>
        </div>
        <div
          className="min-h-0 flex-1 overflow-hidden rounded-lg border bg-muted/20"
          onTouchStart={(e) => {
            const p = e.touches[0];
            touch.current = { x: p.clientX, y: p.clientY };
          }}
          onTouchEnd={(e) => {
            if ((e.target as HTMLElement).closest("video,audio,iframe,table,pre")) return;
            const start = touch.current;
            touch.current = null;
            if (!start) return;
            const p = e.changedTouches[0],
              dx = p.clientX - start.x,
              dy = p.clientY - start.y;
            if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
          }}
        >
          {loading ? (
            <div role="status" className="flex h-full items-center justify-center gap-2">
              <Loader2 className="animate-spin" />
              Loading files…
            </div>
          ) : error ? (
            <div role="alert" className="p-8 text-center">
              <p>{error}</p>
              <Button className="mt-3" onClick={() => setRetry((n) => n + 1)}>
                Try again
              </Button>
            </div>
          ) : current ? (
            <PreviewBody key={`${current.id}:${current.updatedAt}`} file={current} />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3">
              <FileSearch />
              <p>No files available in this folder.</p>
            </div>
          )}
        </div>
        {!!files.length && (
          <div className="flex shrink-0 gap-2 overflow-x-auto py-1" aria-label="Folder files">
            {files.map((file, i) => (
              <button
                key={file.id}
                title={file.name}
                aria-label={`View file ${i + 1}: ${file.name}`}
                aria-current={i === index ? "true" : undefined}
                className={`flex w-20 shrink-0 flex-col items-center gap-1 rounded-md border p-1.5 ${i === index ? "border-primary bg-primary/10" : "border-transparent"}`}
                onClick={() => setIndex(i)}
              >
                <FileThumbnail file={file} compact />
                <span className="w-full truncate text-[10px]">{file.name}</span>
              </button>
            ))}
          </div>
        )}
        <div className="flex shrink-0 items-center justify-between gap-3">
          <span className="truncate text-xs text-muted-foreground">
            {current ? `${current.size} · ${current.uploadedBy}` : ""}
          </span>
          {current?.url && (
            <Button asChild size="sm">
              <a
                href={`${current.url}${current.url.includes("?") ? "&" : "?"}download=1`}
                download={current.name}
              >
                <Download />
                Download file
              </a>
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
