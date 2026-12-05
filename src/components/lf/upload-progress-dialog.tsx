import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  uploadDisplay,
  subscribeUploads,
  subscribeUploadProgress,
  retryUploads,
  discardUpload,
  type UploadDisplay,
} from "@/lib/file-upload-queue";
import { toast } from "sonner";
export function UploadProgressDialog({
  userId,
  caseId,
  company = false,
  open,
  onOpenChange,
}: {
  userId: string;
  caseId?: string;
  company?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [rows, setRows] = useState<UploadDisplay[]>([]),
    [limit, setLimit] = useState(100);
  useEffect(() => {
    let active = true,
      version = 0;
    const update = () => {
      const current = ++version;
      void uploadDisplay(userId)
        .then((items) => {
          if (active && current === version)
            setRows(
              items.filter((r) =>
                company ? r.companyFolderId !== undefined : r.caseId === caseId,
              ),
            );
        })
        .catch(() => {});
    };
    update();
    const stop = subscribeUploads(update);
    const progress = subscribeUploadProgress((id, percent) =>
      setRows((items) => items.map((r) => (r.id === id ? { ...r, percent } : r))),
    );
    return () => {
      active = false;
      stop();
      progress();
    };
  }, [userId, caseId, company]);
  const success = rows.filter((r) => r.state === "complete").length;
  const removed = rows.filter((r) => r.state === "removed").length;
  const failed = rows.filter((r) => r.state === "retry" || r.state === "blocked").length;
  const waiting = rows.filter((r) => r.state === "queued" || r.state === "uploading").length;
  const percent = rows.length
    ? Math.round(
        rows.reduce(
          (sum, r) =>
            sum +
            (r.state === "complete" || r.state === "removed"
              ? 100
              : r.state === "uploading"
                ? Math.min(r.percent, 99)
                : 0),
          0,
        ) / rows.length,
      )
    : 0;
  return (
    <>
      {rows.length > 0 && (
        <Button variant="outline" onClick={() => onOpenChange(true)}>
          Uploads · {success}/{rows.length} uploaded
          {failed ? ` · ${failed} need attention` : waiting ? " · In progress" : ""}
        </Button>
      )}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {waiting
                ? "Uploading your files"
                : failed
                  ? "Uploads need attention"
                  : "Upload summary"}
            </DialogTitle>
            <DialogDescription>
              Keep LegalFlow open while files upload. The gallery refreshes after the upload run,
              rather than after each file.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border p-3">
              <strong className="block text-xl">{rows.length}</strong>
              <span className="text-xs text-muted-foreground">Selected</span>
            </div>
            <div className="rounded-xl border p-3">
              <strong className="block text-xl">{success}</strong>
              <span className="text-xs text-muted-foreground">Uploaded</span>
            </div>
            <div className="rounded-xl border p-3">
              <strong className="block text-xl">{waiting}</strong>
              <span className="text-xs text-muted-foreground">Remaining</span>
            </div>
          </div>
          <div>
            <progress
              aria-label="Overall upload progress"
              className="h-2 w-full accent-primary"
              value={percent}
              max={100}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {success} uploaded · {failed} need attention{removed ? ` · ${removed} removed` : ""}.
              Files are complete only after storage is confirmed.
            </p>
          </div>
          <div
            className="min-h-20 flex-1 overflow-y-auto rounded-xl border"
            aria-label="Selected upload files"
          >
            {!rows.length ? (
              <p className="p-4 text-sm">Preparing your selected files…</p>
            ) : (
              rows.slice(0, limit).map((row) => (
                <div key={row.id} className="space-y-2 border-b p-3 last:border-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-all text-sm font-medium">{row.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {(row.bytes / 1024 / 1024).toFixed(1)} MB ·{" "}
                        {row.state === "complete"
                          ? "Uploaded"
                          : row.state === "removed"
                            ? "Removed"
                            : row.state === "uploading"
                              ? row.percent >= 100
                                ? "Saving file to storage…"
                                : `Uploading ${row.percent}%`
                              : row.state === "queued"
                                ? "Waiting"
                                : row.state === "retry"
                                  ? "Waiting to retry"
                                  : "Needs attention"}
                      </p>
                    </div>
                    {!["uploading", "complete", "removed"].includes(row.state) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          void discardUpload(row.id, userId).catch((e) => toast.error(e.message))
                        }
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                  {row.state === "uploading" && (
                    <progress
                      aria-label={`Upload progress for ${row.name}`}
                      className="h-1.5 w-full accent-primary"
                      value={row.percent}
                      max={100}
                    />
                  )}{" "}
                  {row.error && (
                    <p className="whitespace-pre-line text-xs text-destructive">{row.error}</p>
                  )}
                </div>
              ))
            )}
            {rows.length > limit && (
              <Button variant="ghost" className="w-full" onClick={() => setLimit((n) => n + 100)}>
                Show more files ({rows.length - limit} more)
              </Button>
            )}
          </div>
          <div className="flex justify-end gap-2">
            {failed > 0 && (
              <Button
                variant="outline"
                onClick={() => void retryUploads(userId).catch((e) => toast.error(e.message))}
              >
                Retry failed files
              </Button>
            )}
            <Button onClick={() => onOpenChange(false)}>
              {waiting ? "Minimize uploads" : "Close"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
