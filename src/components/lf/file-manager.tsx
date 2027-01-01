import { Switch } from "@/components/ui/switch";
import { UploadProgressDialog } from "./upload-progress-dialog";
import { subscribeUploadBatch, uploadsRunning } from "@/lib/file-upload-queue";
import { FileThumbnail } from "./file-thumbnail";
import { FolderPreview, type PreviewScope } from "./folder-preview";
import { FileTypeBadge, fileTypeInfo } from "./file-type-badge";
import "@/styles/file-manager.css";
import { visualTone } from "@/lib/visual-tone";
import { can } from "@/lib/access";
import { CaseCamera } from "./case-camera";
import { useEffect, useState, useRef } from "react";
import {
  Eye,
  Folder,
  FileText,
  ImageIcon,
  Search,
  ChevronRight,
  Upload,
  Camera,
  Download,
  Check,
  LayoutGrid,
  List,
  MoreHorizontal,
  ArrowUpRight,
  FolderOpen,
  MapPin,
  Files,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";
import { useMe, useStore } from "@/lib/store";
import type { Attachment } from "@/lib/domain";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModernSelect } from "@/components/ui/modern-select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { enqueueFiles } from "@/lib/file-upload-queue";
type FolderRow = {
  id: string;
  number: string;
  tenant: string;
  address: string;
  community: string;
  files: number;
};
type Collection = {
  id: string;
  name: string;
  section: "docs" | "visuals";
  code?: string;
  case_id?: string | null;
  studio_agreements?: boolean;
  files: number;
  pending: number;
};
export function FileManager({
  caseId: initialCase,
  initialCollection,
  capture = false,
  initialApproval = "",
}: {
  caseId?: string;
  initialCollection?: string;
  capture?: boolean;
  initialApproval?: string;
}) {
  const me = useMe(),
    refresh = useStore((s) => s.refresh),
    internal = me?.role !== "customer",
    reviewer = me?.roleProfile
      ? can(me, "files.approve")
      : ["owner", "manager"].includes(me?.role || "");
  const [folder, setFolder] = useState(initialCase || ""),
    [collection, setCollection] = useState(initialCollection || ""),
    [folders, setFolders] = useState<FolderRow[]>([]),
    [collections, setCollections] = useState<Collection[]>([]),
    [collectionsLoaded, setCollectionsLoaded] = useState(false),
    [caseInfo, setCaseInfo] = useState<any>(),
    [files, setFiles] = useState<Attachment[]>([]),
    [query, setQuery] = useState(""),
    [offset, setOffset] = useState(0),
    [more, setMore] = useState(false),
    [loading, setLoading] = useState(false),
    [revision, setRevision] = useState(0),
    [selected, setSelected] = useState<string[]>([]),
    [grid, setGrid] = useState(true),
    [approval, setApproval] = useState(initialApproval),
    [previewScope, setPreviewScope] = useState<PreviewScope | null>(null),
    [busy, setBusy] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [dialog, setDialog] = useState<{
      action: string;
      file?: Attachment;
      group?: Collection;
    } | null>(null),
    [name, setName] = useState(""),
    [section, setSection] = useState("docs"),
    [destination, setDestination] = useState("");
  const [camera, setCamera] = useState(false);
  const [uploadDestinationOpen, setUploadDestinationOpen] = useState(false);
  const [uploadDestination, setUploadDestination] = useState("general-docs");
  const previewFolder = (caseId: string, title: string, collectionId?: string) =>
    setPreviewScope({ caseId, title, collectionId });
  const previewFile = (file: Attachment) =>
    setPreviewScope({
      caseId: folder,
      collectionId: collection,
      title: current?.name || "Case files",
      initialId: file.id,
      q: query,
      approval,
    });
  useEffect(() => {
    if (capture && initialCollection && internal) setCamera(true);
  }, [capture, initialCollection, internal]);
  const uploadTarget = useRef<{ caseId: string; collectionId: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null),
    cameraInput = useRef<HTMLInputElement>(null),
    replaceInput = useRef<HTMLInputElement>(null),
    replacement = useRef<Attachment | null>(null);
  useEffect(() => {
    setFolder(initialCase || "");
    setCollection(initialCollection || "");
    setApproval(initialApproval);
  }, [initialCase, initialCollection, initialApproval]);
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      setLoading(true);
      if (folder) setCollectionsLoaded(false);
      try {
        if (!folder) {
          const r = await api(
            `/file-manager/folders?q=${encodeURIComponent(query)}&offset=${offset}&pageSize=40`,
          );
          if (live) {
            setFolders(r.folders);
            setMore(r.hasMore);
          }
        } else {
          const groups = await api(`/file-manager/cases/${folder}/collections`);
          if (!live) return;
          setCollections(groups.collections);
          setCaseInfo(groups.case);
          setCollectionsLoaded(true);
          if (collection) {
            const r = await api(
              `/file-manager/cases/${folder}/files?collectionId=${encodeURIComponent(collection)}&q=${encodeURIComponent(query)}&approval=${approval}&offset=${offset}&pageSize=40`,
            );
            if (live) {
              setFiles(r.files);
              setMore(r.hasMore);
            }
          } else {
            setFiles([]);
            setMore(false);
          }
        }
      } catch (e) {
        if (live) {
          setFiles([]);
          setFolders([]);
          setCollections([]);
          setCollectionsLoaded(false);
          setCaseInfo(undefined);
          toast.error((e as Error).message);
        }
      } finally {
        if (live) setLoading(false);
      }
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [folder, collection, query, approval, offset, revision]);
  useEffect(() => {
    if (!folder) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "hidden" && !uploadsRunning()) setRevision((v) => v + 1);
    }, 15000);
    return () => clearInterval(timer);
  }, [folder]);
  const reload = () => {
    setRevision((v) => v + 1);
    setSelected([]);
    void refresh();
  };
  useEffect(() => subscribeUploadBatch(() => setRevision((v) => v + 1)), []);
  const go = (id: string, group = "") => {
    setFolder(id);
    setCollection(group);
    setQuery("");
    setOffset(0);
    setSelected([]);
    setApproval("");
  };
  function chooseFiles(caseId: string, collectionId: string) {
    if(collections.find(c=>c.id===collectionId)?.studio_agreements){toast.error("Completed agreements are filed automatically.");return;}
    uploadTarget.current = { caseId, collectionId };
    fileInput.current?.click();
  }
  async function upload(chosen: FileList | File[] | null, target = uploadTarget.current || { caseId: folder, collectionId: collection }) {
    uploadTarget.current = null;
    if (!chosen?.length || !me || !target.caseId || !target.collectionId) return;
    if(collections.find(c=>c.id===target.collectionId)?.studio_agreements){toast.error("Completed agreements are filed automatically.");return;}
    setUploadOpen(true);
    try {
      await enqueueFiles(me.id, target.caseId, target.collectionId, Array.from(chosen));
      if (folder !== target.caseId || collection !== target.collectionId) go(target.caseId, target.collectionId);
      toast.success("Files saved to the upload queue");
    } catch {
      toast.error("Could not save all pending files. Check device storage.");
    }
  }
  async function replace(file: File) {
    const old = replacement.current;
    if (!old || !folder) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("caseId", folder);
      form.append("collectionId", old.collectionId || collection);
      form.append("replaceId", old.id);
      form.append("updatedAt", old.updatedAt || "");
      form.append("file", file);
      await api("/documents", {
        method: "POST",
        body: form,
        headers: { "X-Upload-Id": crypto.randomUUID() },
      });
      reload();
      toast.success("Replacement uploaded for review");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      replacement.current = null;
    }
  }
  async function update(
    action: string,
    targets: Attachment[] = files.filter((f) => selected.includes(f.id)),
  ) {
    setBusy(true);
    try {
      await api("/file-manager/files", {
        method: "PATCH",
        body: {
          files: targets.map((f) => ({ id: f.id, updatedAt: f.updatedAt })),
          action,
          ...(action === "rename" ? { name } : {}),
          ...(action === "move" ? { collectionId: destination } : {}),
        },
      });
      setDialog(null);
      reload();
      toast.success("Files updated");
    } catch (e) {
      toast.error((e as Error).message);
      reload();
    } finally {
      setBusy(false);
    }
  }
  async function confirmDialog() {
    if (!dialog) return;
    setBusy(true);
    try {
      if (dialog.action === "delete-selected") {
        for (const f of files.filter((f) => selected.includes(f.id)))
          await api(`/documents/${f.id}`, { method: "DELETE", body: { updatedAt: f.updatedAt } });
      } else if (dialog.action === "delete") {
        await api(`/documents/${dialog.file!.id}`, { method: "DELETE" });
      } else if (["collection", "new-collection"].includes(dialog.action)) {
        await api(`/file-manager/collections/${dialog.group?.id || "new"}`, {
          method: "PUT",
          body: { name, section },
        });
      } else if (dialog.action === "delete-collection") {
        await api(`/file-manager/collections/${dialog.group!.id}`, { method: "DELETE" });
      } else {
        return await update(dialog.action, dialog.file ? [dialog.file] : undefined);
      }
      setDialog(null);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function edit(action: string, file?: Attachment, group?: Collection) {
    setDialog({ action, file, group });
    setName(file?.name || group?.name || "");
    setSection(group?.section || "docs");
    setDestination(collections.find(c=>!c.studio_agreements)?.id || "");
  }
  const current = collections.find((c) => c.id === collection);
  const editableFiles = files.filter(f=>!f.studioAgreement&&!f.automationDocument);
  return (
    <div className={`fm-page space-y-5 ${initialCase ? "is-embedded" : ""}`}>
      <div className="fm-heading flex flex-wrap items-center justify-between gap-3">
        <div className="fm-heading-copy">
          <p className="fm-eyebrow">
            <FolderOpen size={15} />
            {folder ? "CASE FILE LIBRARY" : "YOUR CASE LIBRARY"}
          </p>
          <div className="fm-breadcrumb flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
            {!initialCase && (
              <Button variant="link" onClick={() => go("")}>
                All case folders
              </Button>
            )}
            {folder && (
              <>
                <ChevronRight className="size-4" />
                <Button variant="link" onClick={() => go(folder)}>
                  {caseInfo?.number || "Case folder"}
                </Button>
              </>
            )}
            {current && (
              <>
                <ChevronRight className="size-4" />
                <span>{current.name}</span>
              </>
            )}
          </div>
          <h2 className="text-2xl font-semibold">
            {current?.name || (caseInfo?.number && folder)
              ? current?.name || caseInfo.number
              : "File Manager"}
          </h2>
          {!folder && (
            <p className="fm-description">
              Every case has a place. Find documents, photos and fieldwork in one organized library.
            </p>
          )}
          {folder && (
            <p className="fm-description text-sm text-muted-foreground">
              {caseInfo?.tenant} · {caseInfo?.address}
            </p>
          )}
        </div>
        <div className="fm-heading-actions flex flex-wrap gap-2">
          <div className="fm-heading-art" aria-hidden="true">
            <span />
            <FolderOpen />
            <Files />
          </div>
          {folder && !collection && me?.role === "owner" && (
            <Button variant="outline" onClick={() => edit("new-collection")}>
              Add collection
            </Button>
          )}
          {folder && !collection && internal && (!me?.roleProfile || can(me, "files.upload")) && (
            <Button
              disabled={loading || !collectionsLoaded}
              onClick={() => {
                const available = collections.filter(
                  (item) => !item.studio_agreements&&(item.section === "visuals" || can(me, "files.legal")),
                );
                const preferred = available.find((item) => item.id === "general-docs") || available[0];
                if (!preferred) {
                  toast.error(
                    "Create a Docs or Visuals collection for this case first, then try uploading again.",
                  );
                  return;
                }
                setUploadDestination(preferred.id);
                setUploadDestinationOpen(true);
              }}
            >
              <Upload className="size-4" />
              Upload to this case
            </Button>
          )}
          {folder && collection && !current?.studio_agreements && internal && (!me?.roleProfile || can(me, "files.upload")) && (
            <>
              <Button disabled={busy} onClick={() => chooseFiles(folder, collection)}>
                <Upload className="size-4" />
                Upload files
              </Button>
              <Button disabled={busy} variant="outline" onClick={() => { uploadTarget.current = null; setCamera(true); }}>
                <Camera className="size-4" />
                Take photo
              </Button>
            </>
          )}
        </div>
      </div>
      <div className="fm-toolbar flex flex-wrap gap-2 rounded-xl border bg-card p-3">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input
            aria-label={folder ? "Search files" : "Search case folders"}
            className="pl-9"
            placeholder={
              folder ? "Search filenames…" : "Search case number, reference, tenant or address…"
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOffset(0);
              setSelected([]);
            }}
          />
        </div>
        {collection && internal && (
          <ModernSelect
            aria-label="Approval filter"
            value={approval}
            onChange={(e) => {
              setApproval(e.target.value);
              setOffset(0);
              setSelected([]);
            }}
          >
            <option value="">All review statuses</option>
            <option value="pending">Pending review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </ModernSelect>
        )}
        {(!folder || collection) && (
          <div className="fm-view-switch" role="group" aria-label="Display layout">
            <Button
              variant="ghost"
              aria-label="Grid view"
              aria-pressed={grid}
              onClick={() => setGrid(true)}
            >
              <LayoutGrid className="size-4" />
            </Button>
            <Button
              variant="ghost"
              aria-label="List view"
              aria-pressed={!grid}
              onClick={() => setGrid(false)}
            >
              <List className="size-4" />
            </Button>
          </div>
        )}
        <Button variant="outline" onClick={reload}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading files…
        </p>
      )}
      {!folder && (
        <>
          <div className="fm-section-label">
            <div>
              <h3>Case folders</h3>
              <p>
                {loading
                  ? "Loading your library…"
                  : `${folders.length} folders on this page · ${folders.reduce((n, f) => n + Number(f.files || 0), 0)} files in these folders`}
              </p>
            </div>
            <span className="fm-private-note">
              <ShieldCheck size={14} /> Permission-based access
            </span>
          </div>
          <div className={`fm-folder-layout ${grid ? "" : "is-list"}`}>
            {folders.map((f) => (
              <article key={f.id} className="fm-folder-shell">
                <button onClick={() => go(f.id)} className="fm-folder" data-tone={visualTone(f.id)}>
                  <div className="fm-folder-top">
                    <span className="fm-folder-art" aria-hidden="true">
                      <FolderOpen />
                    </span>
                    <span className="fm-count">
                      {f.files} {f.files === 1 ? "file" : "files"}
                    </span>
                  </div>
                  <div className="fm-folder-copy">
                    <h3 title={f.number}>{f.number}</h3>
                    <p className="fm-tenant">{f.tenant || f.community || "Case folder"}</p>
                    <p className="fm-address" title={f.address}>
                      <MapPin size={12} />
                      <span>{f.address || "No address"}</span>
                    </p>
                  </div>
                  <div className="fm-folder-footer">
                    <span>{f.files ? "Explore files" : "Ready for files"}</span>
                    <ArrowUpRight size={16} />
                  </div>
                </button>
                <Button
                  className="fm-folder-preview"
                  variant="outline"
                  size="icon"
                  aria-label={`Preview files in ${f.number}`}
                  onClick={() => previewFolder(f.id, f.number)}
                >
                  <Eye size={16} />
                </Button>
              </article>
            ))}
          </div>
        </>
      )}
      {folder && !collection && (
        <div className="fm-collections">
          {(["docs", "visuals"] as const).map((group) => {
            const groups = collections.filter((c) => c.section === group),
              shown = groups.filter((c) => c.name.toLowerCase().includes(query.toLowerCase()));
            const GroupIcon = group === "docs" ? FileText : Camera;
            return (
              <section key={group} className="fm-collection-section" data-section={group}>
                <header>
                  <div className="fm-section-symbol">
                    <GroupIcon size={24} />
                  </div>
                  <div>
                    <h3>{group === "docs" ? "DOCS" : "VISUALS"}</h3>
                    <p>
                      {group === "docs"
                        ? "Legal paperwork & supporting records"
                        : "On-site photos & field evidence"}
                    </p>
                  </div>
                  <span className="fm-count">
                    {groups.reduce((n, c) => n + Number(c.files || 0), 0)} files
                  </span>
                </header>
                <div className="fm-collection-grid">
                  {shown.map((c) => (
                    <div key={c.id} className="fm-collection-tile" data-tone={visualTone(c.id)}>
                      <button className="fm-collection-open" onClick={() => go(folder, c.id)}>
                        <span className="fm-collection-icon">
                          {group === "docs" ? <FileText size={22} /> : <ImageIcon size={22} />}
                        </span>
                        <span className="fm-collection-title">{c.name}</span>
                        <span className="fm-collection-meta">
                          {c.files ? `${c.files} files` : c.studio_agreements?"Awaiting completed agreements":"No files yet"}
                          {!!c.pending && <span className="fm-pending">{c.pending} pending</span>}
                        </span>
                        <ChevronRight className="fm-collection-arrow" size={16} />
                      </button>
                      {!c.studio_agreements && internal && (!me?.roleProfile || can(me, "files.upload")) && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="mx-3 mb-3"
                          disabled={busy}
                          onClick={() => chooseFiles(folder, c.id)}
                          aria-label={`Upload files to ${c.name}`}
                        >
                          <Upload className="size-4" /> Upload files
                        </Button>
                      )}
                      <Button
                        className="fm-collection-preview"
                        variant="ghost"
                        size="icon"
                        aria-label={`Preview ${c.name}`}
                        onClick={() => previewFolder(folder, c.name, c.id)}
                      >
                        <Eye size={16} />
                      </Button>
                      {me?.role === "owner" && !c.case_id && (
                        <Button
                          className="fm-collection-menu"
                          variant="ghost"
                          size="icon"
                          aria-label={`Manage ${c.name}`}
                          onClick={() => edit("collection", undefined, c)}
                        >
                          <MoreHorizontal size={16} />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                {!shown.length && <p className="fm-no-collections">No matching collections.</p>}
              </section>
            );
          })}
        </div>
      )}
      {me && internal && (
        <UploadProgressDialog
          userId={me.id}
          caseId={folder}
          open={uploadOpen}
          onOpenChange={setUploadOpen}
        />
      )}
      <Dialog open={uploadDestinationOpen} onOpenChange={setUploadDestinationOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Choose where to save the files</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Choose a case collection. Your files will appear there after the upload is confirmed.
          </p>
          <ModernSelect
            aria-label="Upload collection"
            value={uploadDestination}
            onChange={(event) => setUploadDestination(event.target.value)}
          >
            {collections
              .filter((item) => !item.studio_agreements&&(item.section === "visuals" || can(me, "files.legal")))
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.section === "visuals" ? "VISUALS" : "DOCS"} · {item.name}
                </option>
              ))}
          </ModernSelect>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setUploadDestinationOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setUploadDestinationOpen(false);
                chooseFiles(folder, uploadDestination);
              }}
            >
              Choose files
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {folder && collection && current && !current.studio_agreements && internal && (!me?.roleProfile || can(me, "files.upload")) && (
        <section
          className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${dragging ? "border-primary bg-primary/10" : "border-border bg-card"}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void upload(e.dataTransfer.files, { caseId: folder, collectionId: collection });
          }}
          aria-label={`Upload to ${current.name}`}
        >
          <Upload className="mx-auto mb-2 size-5 text-muted-foreground" />
          <p className="font-medium">Upload to {current.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Drag files here or choose multiple files from your device. Uploads follow the case's review permissions.
          </p>
          <Button className="mt-3" variant="outline" disabled={busy} onClick={() => chooseFiles(folder, collection)}>
            Choose files
          </Button>
        </section>
      )}
      {current?.studio_agreements&&<div className="flex items-center gap-2 rounded-xl border bg-muted/30 p-3 text-sm"><ShieldCheck size={18} className="text-primary"/> Final signed agreements are automatically archived here and cannot be changed.</div>}
      {collection && internal && !!editableFiles.length && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
          <label className="flex min-h-8 items-center gap-3 text-sm font-medium">
            <Switch
              disabled={busy}
              aria-label="Select files on this page"
              checked={selected.length === editableFiles.length}
              onCheckedChange={(checked) => setSelected(checked ? editableFiles.map((f) => f.id) : [])}
            />
            Select this page
          </label>
          <span className="text-sm">{selected.length} selected</span>
          {!!selected.length && (
            <>
              <Button disabled={busy} variant="destructive" onClick={() => edit("delete-selected")}>
                Delete selected
              </Button>
              <Button disabled={busy} variant="outline" onClick={() => edit("move")}>
                Move to collection
              </Button>
              {reviewer && (
                <>
                  <Button disabled={busy} onClick={() => void update("approve")}>
                    <Check className="size-4" />
                    Approve selected
                  </Button>
                  <Button disabled={busy} variant="outline" onClick={() => void update("reject")}>
                    Reject selected
                  </Button>
                </>
              )}
            </>
          )}
        </div>
      )}
      {collection && (
        <div className={grid ? "fm-compact-grid" : "fm-compact-list"}>
          {files.map((f) => (
            <article
              key={f.id}
              className="fm-compact-file overflow-hidden rounded-xl border bg-card"
            >
              <button
                onClick={() => previewFile(f)}
                aria-label={`Preview ${f.name}`}
                data-file-kind={fileTypeInfo(f).kind}
                className={
                  grid
                    ? "fm-file-cover flex h-20 w-full items-center justify-center"
                    : "fm-file-row flex w-full items-center gap-3 p-4 text-left"
                }
              >
                <FileThumbnail key={`${f.id}:${f.updatedAt}`} file={f} compact />
                {!grid && <span className="truncate">{f.name}</span>}
              </button>
              <div className="fm-compact-details space-y-2 p-3">
                <div className="flex items-start gap-2">
                  {internal && !f.studioAgreement&&!f.automationDocument && (
                    <Switch
                      className="fm-file-select"
                      disabled={busy}
                      aria-label={`Select ${f.name}`}
                      checked={selected.includes(f.id)}
                      onCheckedChange={() =>
                        setSelected((a) =>
                          a.includes(f.id) ? a.filter((id) => id !== f.id) : [...a, f.id],
                        )
                      }
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium" title={f.name}>
                      {f.name}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {f.size} · {f.uploadedBy}
                    </p>
                  </div>
                </div>
                {internal && (
                  <p
                    className={`text-xs ${f.approval === "approved" ? "text-emerald-600" : "text-amber-600"}`}
                  >
                    {f.automationDocument?"Generated document · read-only":f.studioAgreement?"Signed agreement · read-only":f.approval === "pending" ? "Pending office review" : f.approval}
                  </p>
                )}
                <div className="flex flex-wrap gap-1">
                  <Button variant="outline" size="sm" onClick={() => previewFile(f)}>
                    Open
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a href={`${f.url}?download=1`} download={f.name}>
                      <Download className="size-3" />
                      Download
                    </a>
                  </Button>
                  {internal && !f.studioAgreement&&!f.automationDocument && (
                    <Button variant="ghost" size="sm" onClick={() => edit("rename", f)}>
                      Manage
                    </Button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {!loading && ((!folder && !folders.length) || (collection && !files.length)) && (
        <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          {folder ? "No files in this collection." : "No matching case folders."}
        </p>
      )}
      {(!folder || collection) && (
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            disabled={!offset || loading}
            onClick={() => {
              setOffset((v) => Math.max(0, v - (folder ? 40 : 30)));
              setSelected([]);
            }}
          >
            Previous
          </Button>
          <span className="text-xs text-muted-foreground">
            Page {Math.floor(offset / (folder ? 40 : 30)) + 1}
          </span>
          <Button
            variant="outline"
            disabled={!more || loading}
            onClick={() => {
              setOffset((v) => v + (folder ? 40 : 30));
              setSelected([]);
            }}
          >
            Next
          </Button>
        </div>
      )}
      {camera && me && (
        <CaseCamera
          userId={me.id}
          caseId={folder}
          collectionId={collection}
          onClose={() => setCamera(false)}
        />
      )}
      <input
        ref={fileInput}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          void upload(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void upload(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={replaceInput}
        type="file"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.[0]) void replace(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <FolderPreview scope={previewScope} onClose={() => setPreviewScope(null)} />
      <Dialog open={!!dialog} onOpenChange={(o) => !busy && !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog?.action === "rename"
                ? "Manage file"
                : dialog?.action === "move"
                  ? "Move selected files"
                  : dialog?.action.includes("collection")
                    ? "Manage collection"
                    : "Delete file?"}
            </DialogTitle>
          </DialogHeader>
          {["rename", "collection", "new-collection"].includes(dialog?.action || "") && (
            <Input aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} />
          )}{" "}
          {["collection", "new-collection"].includes(dialog?.action || "") && (
            <>
              <p className="text-xs text-muted-foreground">
                {dialog?.group?.case_id ? "This collection belongs to this case only." : "Collection names apply to every case. Files are still stored separately inside each case."}
              </p>
              <ModernSelect value={section} onChange={(e) => setSection(e.target.value)}>
                <option value="docs">DOCS</option>
                <option value="visuals">VISUALS</option>
              </ModernSelect>
            </>
          )}
          {dialog?.action === "move" && (
            <ModernSelect
              aria-label="Destination collection"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            >
              {collections.filter(c=>!c.studio_agreements).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.section.toUpperCase()} · {c.name}
                </option>
              ))}
            </ModernSelect>
          )}
          {["delete", "delete-selected", "delete-collection"].includes(dialog?.action || "") && (
            <p className="text-sm">
              {["delete", "delete-selected"].includes(dialog?.action || "")
                ? `This permanently deletes ${dialog?.action === "delete-selected" ? selected.length : "the"} file(s) from the case and Dropbox.`
                : "This removes the collection for all cases. It must contain no files."}
            </p>
          )}
          {dialog?.action === "rename" && (
            <>
              <p className="text-xs text-muted-foreground">
                Renaming, moving or replacing a file requires fresh approval.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={busy} onClick={() => edit("move", dialog.file)}>
                  Move
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    replacement.current = dialog.file!;
                    setDialog(null);
                    replaceInput.current?.click();
                  }}
                >
                  Replace file
                </Button>
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() => edit("delete", dialog.file)}
                >
                  Delete
                </Button>
                {reviewer && (
                  <>
                    <Button disabled={busy} onClick={() => void update("approve", [dialog.file!])}>
                      Approve
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => void update("reject", [dialog.file!])}
                    >
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </>
          )}
          {dialog?.action === "collection" && (
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => edit("delete-collection", undefined, dialog.group)}
            >
              Delete collection
            </Button>
          )}
          <Button
            disabled={
              busy ||
              (["rename", "collection", "new-collection"].includes(dialog?.action || "") &&
                !name.trim())
            }
            onClick={() => void confirmDialog()}
          >
            {busy
              ? "Saving…"
              : ["delete", "delete-selected", "delete-collection"].includes(dialog?.action || "")
                ? "Confirm deletion"
                : "Save"}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
