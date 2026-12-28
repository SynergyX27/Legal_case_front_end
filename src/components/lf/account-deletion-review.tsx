import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

type Request = {
  id: string;
  user_id: string;
  name: string;
  email: string;
  role: string;
  account_status: string;
  status: string;
  requested_at: string;
  verified_at: string | null;
  reviewed_at: string | null;
  retention_note: string | null;
  retention_review_on: string | null;
  cleanup_note: string | null;
  close_reason: string | null;
};
const empty = {
  verificationNote: "",
  cleanupNote: "",
  retentionNote: "",
  retentionReviewOn: "",
  externalCleanup: false,
  retainedRecords: false,
  closeReason: "",
  confirmation: "",
};
export function AccountDeletionReview() {
  const [status, setStatus] = useState("pending"),
    [rows, setRows] = useState<Request[]>([]),
    [selected, setSelected] = useState<Request | null>(null),
    [form, setForm] = useState(empty),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [err, setErr] = useState("");
  const [profileFiles, setProfileFiles] = useState<
    { id: string; name: string; dropbox_path: string; state: string }[] | null
  >(null);
  const [fileError, setFileError] = useState("");
  useEffect(() => {
    let active = true;
    setProfileFiles(null);
    setFileError("");
    if (selected?.status === "pending")
      void api<{ files: { id: string; name: string; dropbox_path: string; state: string }[] }>(
        "/account-deletion/admin/" + selected.id + "/profile-files",
      )
        .then((r) => {
          if (active) setProfileFiles(r.files);
        })
        .catch((e) => {
          if (active) setFileError(e.message);
        });
    return () => {
      active = false;
    };
  }, [selected?.id, selected?.status]);
  const [policy, setPolicy] = useState(""),
    [policySaved, setPolicySaved] = useState(false),
    [policyBusy, setPolicyBusy] = useState(false);
  useEffect(() => {
    void api<{ retention: string }>("/account-deletion/admin/policy")
      .then((r) => {
        setPolicy(r.retention);
        setPolicySaved(!!r.retention);
      })
      .catch((e) => setErr(e.message));
  }, []);
  async function savePolicy() {
    setPolicyBusy(true);
    try {
      await api("/account-deletion/admin/policy", { method: "PUT", body: { retention: policy } });
      setPolicySaved(true);
      toast.success("Public retention policy updated");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPolicyBusy(false);
    }
  }
  async function load(s = status) {
    setLoading(true);
    setErr("");
    try {
      const r = await api<{ requests: Request[] }>("/account-deletion/admin?status=" + s);
      setRows(r.requests);
    } catch (e) {
      setErr((e as Error).message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load(status);
  }, [status]);
  async function submit(action: "complete" | "close") {
    if (!selected || busy) return;
    setBusy(true);
    setErr("");
    try {
      await api("/account-deletion/admin/" + selected.id, {
        method: "POST",
        body: {
          ...form,
          profileFileIds: profileFiles?.map((f) => f.id) ?? [],
          retentionReviewOn: form.retentionReviewOn || undefined,
          action,
        },
      });
      toast.success(action === "complete" ? "Account permanently erased" : "Request closed");
      setSelected(null);
      setForm(empty);
      await load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const textArea = (
    key: "verificationNote" | "cleanupNote" | "retentionNote" | "closeReason",
    label: string,
    placeholder: string,
  ) => (
    <div>
      <Label htmlFor={key}>{label}</Label>
      <textarea
        id={key}
        className="mt-1.5 min-h-20 w-full rounded-lg border bg-background p-3 text-sm"
        value={form[key]}
        placeholder={placeholder}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
      />
    </div>
  );
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5">
      <div>
        <h2 className="text-lg font-semibold">Account deletion requests</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Only Super Admins can process permanent erasure. Review requests promptly and communicate
          with the registered user.
        </p>
      </div>
      <details className="rounded-xl border p-4" open={!policySaved ? true : undefined}>
        <summary className="cursor-pointer font-semibold text-sm">
          Public retention policy {policySaved ? "" : "(not configured)"}
        </summary>
        <div className="mt-3 space-y-3">
          <p className="text-sm text-muted-foreground">
            Before using the page in Google Play, enter your approved request-processing time,
            retained data categories, reasons, retention periods and backup expiry. This is
            published on the public deletion page. Do not promise unverified time limits.
          </p>
          <Label htmlFor="policy">Retention and deletion schedule</Label>
          <textarea
            id="policy"
            className="min-h-32 w-full rounded-lg border bg-background p-3 text-sm"
            maxLength={6000}
            value={policy}
            onChange={(e) => {
              setPolicy(e.target.value);
              setPolicySaved(false);
            }}
          />
          <Button
            size="sm"
            disabled={policyBusy || policy.trim().length < 40}
            onClick={() => void savePolicy()}
          >
            {policyBusy ? "Saving…" : "Publish retention policy"}
          </Button>
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        {["pending", "completed", "closed"].map((s) => (
          <Button
            key={s}
            variant={status === s ? "default" : "outline"}
            size="sm"
            disabled={busy}
            onClick={() => {
              setStatus(s);
              setSelected(null);
              setRows([]);
            }}
            className="capitalize"
          >
            {s}
          </Button>
        ))}
        <Button size="sm" variant="outline" disabled={busy || loading} onClick={() => void load()}>
          Refresh
        </Button>
      </div>
      {err && (
        <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {err}
        </p>
      )}
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : !rows.length ? (
        <p className="text-sm text-muted-foreground">No {status} requests.</p>
      ) : (
        <div className="divide-y rounded-xl border">
          {rows.map((r) => (
            <button
              key={r.id}
              disabled={busy}
              onClick={() => {
                setSelected(r);
                setForm(empty);
                setErr("");
              }}
              className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left hover:bg-muted/40"
            >
              <div>
                <p className="font-semibold">
                  {r.name}{" "}
                  <span className="text-xs font-normal text-muted-foreground">· {r.role}</span>
                </p>
                {r.status !== "completed" && (
                  <p className="text-sm text-muted-foreground">{r.email}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {new Date(r.requested_at).toLocaleString()}
                </p>
              </div>
              <span className="rounded-full border px-3 py-1 text-xs">
                {r.status === "pending"
                  ? r.verified_at
                    ? "Password verified"
                    : "Identity verification needed"
                  : r.status}
              </span>
            </button>
          ))}
        </div>
      )}
      {selected && (
        <div className="space-y-4 rounded-xl border p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold">{selected.name}</h3>
              <p className="break-all text-xs text-muted-foreground">Request {selected.id}</p>
            </div>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setSelected(null)}>
              Close details
            </Button>
          </div>
          {selected.status !== "pending" ? (
            <div className="space-y-2 text-sm">
              <p>{selected.close_reason || selected.cleanup_note}</p>
              {selected.retention_note && <p>Retained records: {selected.retention_note}</p>}
              {selected.retention_review_on && (
                <p>Retention review: {selected.retention_review_on}</p>
              )}
            </div>
          ) : (
            <>
              {!selected.verified_at && (
                <>
                  <p className="rounded-lg border p-3 text-sm">
                    Contact the registered email shown above. Independently verify ownership before
                    processing; a request alone is not proof.
                  </p>
                  {textArea(
                    "verificationNote",
                    "Identity verification method",
                    "Describe how account ownership was confirmed. Do not store identity documents or passwords.",
                  )}
                </>
              )}
              <div className="space-y-2 rounded-xl border p-3 text-sm">
                <p className="font-semibold">Before completing deletion</p>
                <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                  <li>
                    Resolve active assignments, drives, attendance and pending agreements. Reassign
                    responsibilities.
                  </li>
                  <li>
                    Review customer records, shared messages, signed PDFs, attachments, onboarding,
                    payroll, logs and free-text data for personal information. Remove unnecessary
                    data and retained copies.
                  </li>
                  <li>
                    Review Dropbox, email, push/FCM, SMS, payment providers and backups. Request
                    provider deletion where applicable, and record any lawful retention and
                    restricted backup expiry.
                  </li>
                  <li>
                    Notify the verified user of the planned deletion and any retained categories and
                    retention periods.
                  </li>
                </ul>
              </div>
              <div className="space-y-2 rounded-lg border p-3 text-sm">
                <h4 className="font-semibold">Private profile files in Dropbox</h4>
                {fileError ? (
                  <p className="text-destructive">{fileError}</p>
                ) : profileFiles === null ? (
                  <p>Loading storage inventory…</p>
                ) : profileFiles.length ? (
                  <>
                    <p className="text-muted-foreground">
                      Remove these copies in Dropbox before confirming. Archive only information
                      subject to a documented retention obligation. Shared case files must be
                      reviewed separately.
                    </p>
                    {profileFiles.map((f) => (
                      <div key={f.id} className="break-all rounded-md bg-muted p-2">
                        <p>{f.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {f.dropbox_path} · {f.state}
                        </p>
                      </div>
                    ))}
                  </>
                ) : (
                  <p className="text-muted-foreground">No private profile-file uploads found.</p>
                )}
              </div>
              {textArea(
                "cleanupNote",
                "Cleanup and provider review",
                "Document the actual deletions, provider actions, backup expiry and user communication (no secrets or personal identifiers).",
              )}
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.externalCleanup}
                  onChange={(e) => setForm((f) => ({ ...f, externalCleanup: e.target.checked }))}
                />
                I completed the manual record and provider review and any necessary external
                cleanup, and informed the verified user.
              </label>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.retainedRecords}
                  onChange={(e) => setForm((f) => ({ ...f, retainedRecords: e.target.checked }))}
                />
                Identifiable personal data must be retained for a documented legitimate reason.
              </label>
              {form.retainedRecords && (
                <>
                  {textArea(
                    "retentionNote",
                    "Retention details",
                    "List each record/category, reason, access restrictions and deletion deadline.",
                  )}
                  <div>
                    <Label htmlFor="retention-review">Next retention review date</Label>
                    <Input
                      type="date"
                      id="retention-review"
                      value={form.retentionReviewOn}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, retentionReviewOn: e.target.value }))
                      }
                    />
                  </div>
                </>
              )}
              <div>
                <Label htmlFor="delete-confirm">Type DELETE to confirm permanent erasure</Label>
                <Input
                  id="delete-confirm"
                  value={form.confirmation}
                  onChange={(e) => setForm((f) => ({ ...f, confirmation: e.target.value }))}
                />
              </div>
              <Button
                variant="destructive"
                disabled={
                  busy ||
                  profileFiles === null ||
                  form.confirmation !== "DELETE" ||
                  !form.externalCleanup ||
                  form.cleanupNote.trim().length < 20 ||
                  (!selected.verified_at && form.verificationNote.trim().length < 15) ||
                  (form.retainedRecords &&
                    (!form.retentionReviewOn || form.retentionNote.trim().length < 20))
                }
                onClick={() => void submit("complete")}
              >
                {busy ? "Processing…" : "Permanently erase account"}
              </Button>
              <div className="space-y-2 border-t pt-4">
                {textArea(
                  "closeReason",
                  "Close without deletion (only if invalid, withdrawn or ownership cannot be confirmed)",
                  "Record the reason and tell the requester how to resolve it.",
                )}
                <Button
                  variant="outline"
                  disabled={busy || form.closeReason.trim().length < 10}
                  onClick={() => void submit("close")}
                >
                  Close without deletion
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
