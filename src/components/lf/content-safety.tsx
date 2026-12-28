import { useEffect, useState } from "react";
import { Flag, MoreHorizontal, ShieldCheck, ShieldAlert, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { useMe, useStore } from "@/lib/store";
import { can } from "@/lib/access";
import { toast } from "sonner";

type Source = { kind: "message" | "property_message"; id: string };
type Terms = {
  version: string;
  accepted: boolean;
  acceptedAt?: string;
  sections: { title: string; body: string }[];
};
type Block = { id: string; name: string; createdAt: string };
type Report = {
  id: string;
  kind: "user" | "message" | "property_message";
  reason: string;
  status: string;
  created_at: string;
  reporter_name?: string;
  reported_name?: string;
  reviewer_name?: string;
  details?: string;
  context_id?: string;
  evidence?: {
    body?: string;
    at?: string;
    attachment?: { name: string; mime: string; bytes: number };
  };
  review_note?: string;
  history?: { status: string; action?: string; note?: string; at: string; actor: string }[];
};
const reasons = [
  ["harassment", "Harassment or bullying"],
  ["hate", "Hate or discrimination"],
  ["threat", "Threats or violence"],
  ["sexual", "Sexual or exploitative content"],
  ["spam", "Spam, fraud or impersonation"],
  ["privacy", "Privacy or confidentiality"],
  ["other", "Other"],
];
const statuses = ["pending", "in_review", "resolved", "dismissed", "all"];
const label = (v: string) => v.replace(/_/g, " ");
function changed() {
  window.dispatchEvent(new Event("relmm-moderation-changed"));
  window.dispatchEvent(new Event("office-read"));
  window.dispatchEvent(new Event("legalflow-assignment-chat"));
  void useStore
    .getState()
    .refresh()
    .catch(() => {});
}
function openTerms() {
  window.dispatchEvent(new Event("relmm-show-terms"));
}
export function useOwnBlock(userId?: string) {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    let active = true;
    setBlocked(false);
    if (!userId) return;
    const load = async () => {
      try {
        const rows = await api<Block[]>("/moderation/blocks");
        if (active) setBlocked(rows.some((b) => b.id === userId));
      } catch {
        /* The backend still enforces blocks. */
      }
    };
    void load();
    window.addEventListener("relmm-moderation-changed", load);
    const timer = setInterval(load, 15000);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("relmm-moderation-changed", load);
    };
  }, [userId]);
  return blocked;
}
export function SafetySettingsButton() {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      title="Safety center"
      onClick={() => window.dispatchEvent(new Event("relmm-safety-center"))}
    >
      <ShieldCheck className="size-4" /> <span className="hidden sm:inline">Safety</span>
    </Button>
  );
}
export function TermsHost() {
  const me = useMe();
  const [open, setOpen] = useState(false),
    [center, setCenter] = useState(false),
    [terms, setTerms] = useState<Terms | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    const load = async (force = false) => {
      try {
        const t = await api<Terms>("/moderation/terms");
        if (active) {
          setTerms(t);
          setError("");
          if (force || !t.accepted) setOpen(true);
        }
      } catch (e) {
        if (active && force) {
          setError((e as Error).message);
          setOpen(true);
        }
      }
    };
    const required = () => void load(true),
      showCenter = () => setCenter(true);
    void load();
    window.addEventListener("relmm-terms-required", required);
    window.addEventListener("relmm-show-terms", required);
    window.addEventListener("relmm-safety-center", showCenter);
    return () => {
      active = false;
      window.removeEventListener("relmm-terms-required", required);
      window.removeEventListener("relmm-show-terms", required);
      window.removeEventListener("relmm-safety-center", showCenter);
    };
  }, [me?.id]);
  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !busy && setOpen(v)}>
        <DialogContent className="max-w-2xl max-h-[88dvh] overflow-y-auto">
          <DialogTitle>RELMM Terms of Use</DialogTitle>
          <DialogDescription>
            {terms?.accepted
              ? "You have accepted this version."
              : "Read and accept before sending messages or uploading shared content."}{" "}
            {terms && "Version " + terms.version}
          </DialogDescription>
          {terms?.sections.map((s) => (
            <section key={s.title}>
              <h3 className="font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </section>
          ))}
          {!!error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
            <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>
              {terms?.accepted ? "Close" : "Not now"}
            </Button>
            {terms && !terms.accepted && (
              <Button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    setTerms(
                      await api<Terms>("/moderation/terms", {
                        method: "POST",
                        body: { version: terms.version, accepted: true },
                      }),
                    );
                    setOpen(false);
                    toast.success("Terms accepted. You can now submit content.");
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                I accept the Terms of Use
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={center} onOpenChange={setCenter}>
        <DialogContent className="max-w-5xl max-h-[90dvh] overflow-y-auto">
          <DialogTitle>Safety center</DialogTitle>
          <DialogDescription>
            Manage your blocked accounts and reports, and review content when authorized.
          </DialogDescription>
          <SafetyCenter
            onTerms={() => {
              setCenter(false);
              openTerms();
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
export function SafetyActions({
  userId,
  name,
  source,
}: {
  userId: string;
  name: string;
  source?: Source;
}) {
  const [open, setOpen] = useState(false),
    [mode, setMode] = useState<"menu" | "report" | "block">("menu"),
    [reportKind, setReportKind] = useState<"user" | "message" | "property_message">("user"),
    [reason, setReason] = useState(""),
    [details, setDetails] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [blocked, setBlocked] = useState(false),
    [loaded, setLoaded] = useState(false);
  const me = useMe();
  if (!userId || userId === me?.id) return null;
  async function show() {
    setMode("menu");
    setError("");
    setReason("");
    setDetails("");
    setLoaded(false);
    setOpen(true);
    try {
      const b = await api<Block[]>("/moderation/blocks");
      setBlocked(b.some((x) => x.id === userId));
      setLoaded(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const begin = (kind: "user" | "message" | "property_message") => {
    setReportKind(kind);
    setMode("report");
    setError("");
  };
  async function submit() {
    setBusy(true);
    setError("");
    try {
      if (mode === "report") {
        await api("/moderation/reports", {
          method: "POST",
          body: {
            kind: reportKind,
            targetId: reportKind === "user" ? userId : source?.id,
            source: reportKind === "user" ? source : undefined,
            reason,
            details,
          },
        });
        toast.success("Report submitted privately for review.");
      }
      if (mode === "block") {
        if (blocked)
          await api("/moderation/blocks/" + encodeURIComponent(userId), { method: "DELETE" });
        else await api("/moderation/blocks", { method: "POST", body: { userId, source } });
        changed();
        toast.success(blocked ? "User unblocked" : "User blocked");
      }
      setOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
        title={"Safety options for " + name}
        aria-label={"Safety options for " + name}
        onClick={() => void show()}
      >
        <MoreHorizontal className="size-4" />
        {source ? "" : "Safety options"}
      </button>
      <Dialog open={open} onOpenChange={(v) => !busy && setOpen(v)}>
        <DialogContent className="max-w-md">
          <DialogTitle>
            {mode === "menu"
              ? "Safety options"
              : mode === "report"
                ? "Report " + (reportKind === "user" ? "user" : "message")
                : blocked
                  ? "Unblock user"
                  : "Block user"}
          </DialogTitle>
          <DialogDescription>
            {name}
            {mode === "report" ? " · Only authorized reviewers can see your report." : ""}
          </DialogDescription>
          {mode === "menu" && (
            <div className="grid gap-2">
              {source && (
                <Button variant="outline" onClick={() => begin(source.kind)}>
                  <Flag className="size-4" /> Report message
                </Button>
              )}
              <Button variant="outline" onClick={() => begin("user")}>
                <Flag className="size-4" /> Report user
              </Button>
              <Button variant="outline" disabled={!loaded} onClick={() => setMode("block")}>
                <Ban className="size-4" /> {blocked ? "Unblock user" : "Block user"}
              </Button>
            </div>
          )}
          {mode === "report" && (
            <>
              <label className="grid gap-1 text-sm font-medium">
                Reason
                <select
                  className="h-10 rounded-lg border bg-background px-3"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                >
                  <option value="">Select a reason</option>
                  {reasons.map(([key, title]) => (
                    <option key={key} value={key}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm font-medium">
                Details {reason === "other" ? "(required)" : "(optional)"}
                <textarea
                  className="min-h-24 rounded-lg border bg-background p-3"
                  maxLength={2000}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                />
              </label>
            </>
          )}
          {mode === "block" && (
            <p className="text-sm leading-relaxed">
              {blocked
                ? "Remove your block? Messaging resumes only if the other person has not blocked you."
                : "Direct messages between you and this user will be prevented and their messages hidden from your view. Assignments, attendance and official workflow notifications are unaffected."}
            </p>
          )}
          {!!error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {mode !== "menu" && (
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={busy} onClick={() => setMode("menu")}>
                Back
              </Button>
              <Button
                disabled={
                  busy ||
                  (mode === "report" && (!reason || (reason === "other" && !details.trim())))
                }
                onClick={() => void submit()}
              >
                {busy
                  ? "Saving…"
                  : mode === "report"
                    ? "Submit report"
                    : blocked
                      ? "Unblock"
                      : "Block user"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
export function SafetyCenter({ onTerms = openTerms }: { onTerms?: () => void }) {
  const me = useMe(),
    review = !!me && ["owner", "manager"].includes(me.role) && can(me, "moderation.manage");
  const [tab, setTab] = useState("blocks"),
    [blocks, setBlocks] = useState<Block[]>([]),
    [mine, setMine] = useState<Report[]>([]),
    [terms, setTerms] = useState<Terms | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = async () => {
    try {
      const [b, r, t] = await Promise.all([
        api<Block[]>("/moderation/blocks"),
        api<Report[]>("/moderation/reports/mine"),
        api<Terms>("/moderation/terms"),
      ]);
      setBlocks(b);
      setMine(r);
      setTerms(t);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 15000);
    window.addEventListener("relmm-moderation-changed", load);
    return () => {
      clearInterval(timer);
      window.removeEventListener("relmm-moderation-changed", load);
    };
  }, [me?.id]);
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="size-6 text-primary" />
          <div>
            <h3 className="font-semibold">Terms of Use</h3>
            <p className="text-xs text-muted-foreground">
              {terms?.accepted
                ? "Accepted · " + terms.version
                : terms
                  ? "Acceptance required for shared content"
                  : "Checking acceptance…"}
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={onTerms}>
          Read terms
        </Button>
      </div>
      <nav className="flex flex-wrap gap-2">
        {[
          ["blocks", "Blocked users"],
          ["mine", "My reports"],
          ...(review ? [["review", "Moderation queue"]] : []),
        ].map(([key, title]) => (
          <Button
            type="button"
            size="sm"
            key={key}
            variant={tab === key ? "default" : "outline"}
            onClick={() => setTab(key)}
          >
            {title}
          </Button>
        ))}
      </nav>
      {!!error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {tab === "blocks" && (
        <div className="space-y-2">
          {!blocks.length && (
            <p className="rounded-xl border p-5 text-sm text-muted-foreground">No blocked users.</p>
          )}
          {blocks.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between gap-3 rounded-xl border p-4"
            >
              <div>
                <strong className="text-sm">{b.name}</strong>
                <p className="text-xs text-muted-foreground">
                  Blocked {new Date(b.createdAt).toLocaleDateString()}
                </p>
              </div>
              <Button
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api("/moderation/blocks/" + encodeURIComponent(b.id), {
                      method: "DELETE",
                    });
                    changed();
                    await load();
                    toast.success("User unblocked");
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Unblock
              </Button>
            </div>
          ))}
        </div>
      )}
      {tab === "mine" && (
        <div className="space-y-2">
          {!mine.length && (
            <p className="rounded-xl border p-5 text-sm text-muted-foreground">
              You have not submitted any reports.
            </p>
          )}
          {mine.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-3 rounded-xl border p-3"
            >
              <div>
                <p className="font-medium capitalize">
                  {label(r.kind)} · {reasons.find((x) => x[0] === r.reason)?.[1] || r.reason}
                </p>
                <p className="text-xs text-muted-foreground">
                  {new Date(r.created_at).toLocaleString()}
                </p>
              </div>
              <span className="rounded-full bg-muted px-3 py-1 text-xs capitalize">
                {label(r.status)}
              </span>
            </div>
          ))}
        </div>
      )}
      {tab === "review" && review && <ModerationQueue />}
    </section>
  );
}
function ModerationQueue() {
  const [filter, setFilter] = useState("pending"),
    [rows, setRows] = useState<Report[]>([]),
    [more, setMore] = useState(false),
    [offset, setOffset] = useState(0),
    [selected, setSelected] = useState<Report | null>(null),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const load = async () => {
    try {
      const r = await api<{ items: Report[]; hasMore: boolean }>(
        "/moderation/reports?" +
          new URLSearchParams({ status: filter, offset: String(offset), limit: "25" }),
      );
      setRows(r.items);
      setMore(r.hasMore);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    setRows([]);
    void load();
  }, [filter, offset]);
  async function update(status: string, action = "none") {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      await api("/moderation/reports/" + selected.id, {
        method: "PATCH",
        body: { status, action, note },
      });
      setSelected(null);
      changed();
      await load();
      toast.success("Report updated");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="size-5 text-primary" /> Content moderation
          </h3>
          <p className="text-xs text-muted-foreground">
            Confidential reports across the company. Review promptly.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            aria-label="Report status"
            value={filter}
            onChange={(e) => {
              setOffset(0);
              setFilter(e.target.value);
            }}
            className="rounded-lg border bg-background px-3 py-2 text-sm"
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            Refresh
          </Button>
        </div>
      </div>
      {!!error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="divide-y rounded-xl border">
        {!rows.length && (
          <p className="p-5 text-sm text-muted-foreground">No reports in this queue.</p>
        )}
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => {
              setSelected(r);
              setNote("");
            }}
            className="flex w-full flex-wrap items-center gap-3 p-4 text-left hover:bg-muted/40"
          >
            <Flag className="size-4 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {r.reported_name} · {reasons.find((x) => x[0] === r.reason)?.[1]}
              </p>
              <p className="text-xs text-muted-foreground">
                {label(r.kind)} · {new Date(r.created_at).toLocaleString()}
              </p>
            </div>
            <span className="rounded-full bg-muted px-3 py-1 text-xs capitalize">
              {label(r.status)}
            </span>
            <span className="text-sm text-primary">Review</span>
          </button>
        ))}
      </div>
      <div className="flex justify-between">
        <Button
          size="sm"
          variant="outline"
          disabled={offset === 0}
          onClick={() => setOffset((o) => Math.max(0, o - 25))}
        >
          Previous
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!more}
          onClick={() => setOffset((o) => o + 25)}
        >
          Next
        </Button>
      </div>
      <Dialog open={!!selected} onOpenChange={(v) => !busy && !v && setSelected(null)}>
        <DialogContent className="max-w-2xl max-h-[88dvh] overflow-y-auto">
          <DialogTitle>Review report</DialogTitle>
          <DialogDescription>
            Confidential information. Do not disclose the reporter to the reported user.
          </DialogDescription>
          {selected && (
            <>
              <dl className="grid grid-cols-2 gap-3 rounded-xl border p-4 text-sm">
                <div>
                  <dt className="text-muted-foreground">Reported user</dt>
                  <dd className="font-medium">{selected.reported_name}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Reported by</dt>
                  <dd>{selected.reporter_name}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Reason</dt>
                  <dd>{reasons.find((x) => x[0] === selected.reason)?.[1]}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Status</dt>
                  <dd className="capitalize">{label(selected.status)}</dd>
                </div>
              </dl>
              {selected.details && (
                <p className="whitespace-pre-wrap break-words text-sm">{selected.details}</p>
              )}
              {selected.evidence?.body && (
                <div className="rounded-xl border bg-muted/30 p-4">
                  <h4 className="text-xs font-semibold">Reported message</h4>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                    {selected.evidence.body}
                  </p>
                  {selected.evidence.attachment && (
                    <a
                      className="mt-2 block text-sm text-primary underline"
                      href={"/api/moderation/reports/" + selected.id + "/attachment"}
                    >
                      Download reported attachment: {selected.evidence.attachment.name}
                    </a>
                  )}
                </div>
              )}
              <div className="space-y-2">
                <h4 className="font-medium text-sm">Review history</h4>
                {selected.history?.map((h, i) => (
                  <div key={i} className="border-l-2 pl-3 text-xs">
                    <p className="font-medium capitalize">
                      {label(h.status)} · {h.actor}
                    </p>
                    <p className="text-muted-foreground">
                      {new Date(h.at).toLocaleString()}{" "}
                      {h.action === "hide_message" ? "· Message hidden" : ""}
                    </p>
                    {h.note && <p className="whitespace-pre-wrap break-words">{h.note}</p>}
                  </div>
                ))}
              </div>
              {!["resolved", "dismissed"].includes(selected.status) && (
                <>
                  <label className="grid gap-2 text-sm font-medium">
                    Review note (required)
                    <textarea
                      className="min-h-24 rounded-lg border bg-background p-3"
                      maxLength={2000}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Record the findings and action taken."
                    />
                  </label>
                  <div className="flex flex-wrap gap-2 justify-end">
                    <Button
                      variant="outline"
                      disabled={busy || note.trim().length < 3}
                      onClick={() => void update("in_review")}
                    >
                      Mark in review
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy || note.trim().length < 3}
                      onClick={() => void update("dismissed")}
                    >
                      Dismiss
                    </Button>
                    <Button
                      disabled={busy || note.trim().length < 3}
                      onClick={() => void update("resolved")}
                    >
                      Resolve
                    </Button>
                    {selected.kind !== "user" && (
                      <Button
                        variant="destructive"
                        disabled={busy || note.trim().length < 3}
                        onClick={() => void update("resolved", "hide_message")}
                      >
                        Hide message & resolve
                      </Button>
                    )}
                  </div>
                </>
              )}
              {!!error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
