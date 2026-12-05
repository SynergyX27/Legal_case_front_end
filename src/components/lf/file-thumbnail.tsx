import { useState } from "react";
import type { Attachment } from "@/lib/domain";
import { FileTypeBadge } from "./file-type-badge";
export function FileThumbnail({ file, compact = false }: { file: Attachment; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  const supported = /^\/api\/(documents|company-files)\/[^/?]+\/content$/.test(file.url || "");
  if (file.type !== "image" || !supported || failed)
    return <FileTypeBadge file={file} compact={compact} />;
  const src =
    (file.url || "").replace(/\/content$/, "/thumbnail") +
    "?v=" +
    encodeURIComponent(file.updatedAt || file.id);
  return (
    <img
      src={src}
      alt={file.name}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={compact ? "size-12 rounded object-cover" : "h-40 w-full object-cover"}
    />
  );
}
export function FilePreviewNavigation({
  files,
  current,
  onSelect,
}: {
  files: Attachment[];
  current: Attachment | null;
  onSelect: (file: Attachment) => void;
}) {
  const index = files.findIndex((f) => f.id === current?.id);
  if (index < 0 || files.length < 2) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-b pb-3 text-sm">
      <button
        className="rounded-lg border px-3 py-2 disabled:opacity-40"
        disabled={index === 0}
        onClick={() => onSelect(files[index - 1])}
      >
        Previous file
      </button>
      <span className="text-muted-foreground">
        {index + 1} of {files.length} on this page
      </span>
      <button
        className="rounded-lg border px-3 py-2 disabled:opacity-40"
        disabled={index === files.length - 1}
        onClick={() => onSelect(files[index + 1])}
      >
        Next file
      </button>
    </div>
  );
}
