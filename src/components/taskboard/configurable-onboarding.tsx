import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { can } from "@/lib/access";
import type { User } from "@/lib/domain";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { onboardingInboxChanged } from "@/lib/use-onboarding-inbox";
import { Button } from "@/components/ui/button";
import { Plus, FileText, ClipboardList, CheckCircle2, ArrowLeft } from "lucide-react";
const base = "/onboarding/v2",
  field = "w-full rounded-lg border bg-background p-2 text-sm";
type Q = { id: string; section: string; text: string; example?: string };
type Requirement = {
  id: string;
  code: string;
  name: string;
  kind: "questions" | "document";
  questions: Q[];
  required: boolean;
  active: boolean;
  position: number;
};
type Decision = { approved: boolean; reason: string };
type Item = Requirement & {
  requirement_id: string;
  status: string;
  answers: Record<string, string>;
  decisions: Record<string, Decision>;
  note: string;
  file_name?: string;
};
type Enrollment = {
  member: string;
  name: string;
  email: string;
  mode: "automatic" | "manual";
  color: string;
  stage: number;
  approved: number;
  total: number;
  submitted: number;
  submission_status: "Draft" | "Submitted" | "Changes requested" | "Approved";
  submission_note: string;
  submission_revision: number;
  submitted_at?: string;
  completed_at?: string;
  items: Item[];
  trainingRequirements: string[];
  training: string[];
  history: { stage: number; kpi: number; ppi: number; created_at: string }[];
};
type Policy = { days: number[]; kpi: number[]; ppi: number[] };
const colors: Record<string, string> = {
  Green: "bg-emerald-500/15 text-emerald-700",
  Yellow: "bg-amber-500/15 text-amber-700",
  Red: "bg-red-500/15 text-red-700",
};
export function OnboardingPolicyEditor() {
  const [data, set] = useState<Policy>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    void api<Policy>(base + "/policy")
      .then(set)
      .catch((e) => setError(e.message));
  }, []);
  async function save() {
    if (!data) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api(base + "/policy", { method: "PUT", body: data });
      setMessage("Onboarding policy saved.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="grid gap-3 rounded-xl border p-5">
      <h3 className="font-semibold">Onboarding reminder policy</h3>
      <p className="text-sm text-muted-foreground">
        New crew begin Green in automatic mode. Reminder days are cumulative from account approval;
        late processing preserves the spacing between reminders. First reminder has no deduction.
      </p>
      {data && (
        <>
          <div className="grid grid-cols-4 gap-2 text-sm font-medium">
            <span>Reminder</span>
            <span>Day</span>
            <span>KPI points</span>
            <span>PPI points</span>
          </div>
          {data.days.map((_, i) => (
            <div key={i} className="grid grid-cols-4 items-center gap-2">
              <span
                className={
                  "rounded px-2 py-1 text-xs " +
                  colors[i === 0 ? "Green" : i === 3 ? "Red" : "Yellow"]
                }
              >
                {i + 1} · {i === 0 ? "Green" : i === 3 ? "Red" : "Yellow"}
              </span>
              {(["days", "kpi", "ppi"] as const).map((k) => (
                <input
                  key={k}
                  aria-label={k + " reminder " + (i + 1)}
                  type="number"
                  min={k === "days" ? 1 : 0}
                  max={k === "days" ? 365 : 100}
                  step={k === "days" ? 1 : 0.1}
                  disabled={i === 0 && k !== "days"}
                  className={field}
                  value={data[k][i]}
                  onChange={(e) =>
                    set({
                      ...data,
                      [k]: data[k].map((x, j) => (i === j ? Number(e.target.value) : x)),
                    })
                  }
                />
              ))}
            </div>
          ))}
          <Button disabled={busy} onClick={() => void save()}>
            Save onboarding policy
          </Button>
        </>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
export function ManageOnboarding({ me }: { me: User | null | undefined }) {
  const templates = can(me, "onboarding.templates");
  const [requirements, setRequirements] = useState<Requirement[]>([]),
    [draft, setDraft] = useState<Requirement>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    try {
      if (templates) setRequirements(await api<Requirement[]>(base + "/requirements"));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
  }, [me?.id, templates]);
  async function mutate(fn: () => Promise<unknown>, after?: () => Promise<unknown> | void) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await after?.();
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function updateQ(index: number, patch: Partial<Q>) {
    if (draft)
      setDraft({
        ...draft,
        questions: draft.questions.map((q, i) => (i === index ? { ...q, ...patch } : q)),
      });
  }
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Review crew submissions from the onboarding badge on their Crew directory card.
      </p>
      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-destructive">
          {error}
        </p>
      )}
      {templates && (
        <Button className="w-fit" variant="outline" disabled={busy} onClick={() => void load()}>
          Refresh requirements
        </Button>
      )}
      {templates && (
        <div className="grid gap-4 lg:grid-cols-[minmax(220px,300px)_1fr]">
          <section className="grid content-start gap-2 rounded-xl border bg-card p-3">
            <Button
              onClick={() =>
                setDraft({
                  id: "",
                  code: "",
                  name: "",
                  kind: "questions",
                  questions: [],
                  required: true,
                  active: true,
                  position: requirements.length + 1,
                })
              }
            >
              <Plus size={16} /> Add requirement
            </Button>
            {requirements.map((r) => (
              <button
                key={r.id}
                className={
                  "flex items-center gap-3 rounded-lg border p-3 text-left " +
                  (draft?.id === r.id ? "bg-primary/10 border-primary" : "hover:bg-muted")
                }
                onClick={() => setDraft(structuredClone(r))}
              >
                {r.kind === "questions" ? <ClipboardList size={20} /> : <FileText size={20} />}
                <span className="min-w-0 flex-1">
                  <strong className="block">
                    {r.code} | {r.name}
                  </strong>
                  <small className="text-muted-foreground">
                    {r.kind === "questions" ? r.questions.length + " questions" : "Document upload"}{" "}
                    · {r.active ? "Active" : "Inactive"}
                  </small>
                </span>
              </button>
            ))}
          </section>
          <section className="grid content-start gap-4 rounded-xl border bg-card p-5">
            {draft ? (
              <>
                <h2 className="text-lg font-semibold">
                  {draft.id ? "Edit requirement" : "New requirement"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Published changes apply to future enrollments. Previously assigned forms retain
                  their snapshots.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                    Code
                    <input
                      className={field}
                      value={draft.code}
                      onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                    />
                  </label>
                  <label>
                    Name
                    <input
                      className={field}
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    />
                  </label>
                  <label>
                    Type
                    <select
                      className={field}
                      value={draft.kind}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          kind: e.target.value as Requirement["kind"],
                          questions: e.target.value === "document" ? [] : draft.questions,
                        })
                      }
                    >
                      <option value="questions">Questionnaire</option>
                      <option value="document">PDF or image upload</option>
                    </select>
                  </label>
                  <label>
                    Order
                    <input
                      type="number"
                      min={0}
                      className={field}
                      value={draft.position}
                      onChange={(e) => setDraft({ ...draft, position: Number(e.target.value) })}
                    />
                  </label>
                </div>
                <div className="flex gap-4">
                  <label>
                    <input
                      type="checkbox"
                      checked={draft.required}
                      onChange={(e) => setDraft({ ...draft, required: e.target.checked })}
                    />{" "}
                    Mandatory
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={draft.active}
                      onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                    />{" "}
                    Active
                  </label>
                </div>
                {draft.kind === "questions" && (
                  <>
                    <h3 className="font-semibold">Questions</h3>
                    {draft.questions.map((q, i) => (
                      <div key={q.id} className="grid gap-2 rounded-lg border p-3">
                        <div className="flex items-center justify-between">
                          <strong>Question {i + 1}</strong>
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={i === 0}
                              onClick={() => {
                                const a = [...draft.questions];
                                [a[i - 1], a[i]] = [a[i], a[i - 1]];
                                setDraft({ ...draft, questions: a });
                              }}
                            >
                              ↑
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={i === draft.questions.length - 1}
                              onClick={() => {
                                const a = [...draft.questions];
                                [a[i], a[i + 1]] = [a[i + 1], a[i]];
                                setDraft({ ...draft, questions: a });
                              }}
                            >
                              ↓
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  questions: draft.questions.filter((_, j) => j !== i),
                                })
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        </div>
                        <label>
                          Section
                          <input
                            className={field}
                            value={q.section}
                            onChange={(e) => updateQ(i, { section: e.target.value })}
                          />
                        </label>
                        <label>
                          Question
                          <textarea
                            className={field}
                            value={q.text}
                            onChange={(e) => updateQ(i, { text: e.target.value })}
                          />
                        </label>
                        <label>
                          Example answer (optional)
                          <textarea
                            className={field}
                            value={q.example || ""}
                            onChange={(e) => updateQ(i, { example: e.target.value })}
                          />
                        </label>
                      </div>
                    ))}
                    <Button
                      variant="outline"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          questions: [
                            ...draft.questions,
                            { id: crypto.randomUUID(), section: "General", text: "" },
                          ],
                        })
                      }
                    >
                      <Plus size={16} /> Add question
                    </Button>
                  </>
                )}
                <Button
                  disabled={busy}
                  onClick={() =>
                    void mutate(
                      () =>
                        api(base + "/requirements" + (draft.id ? "/" + draft.id : ""), {
                          method: draft.id ? "PUT" : "POST",
                          body: draft,
                        }),
                      () => setDraft(undefined),
                    )
                  }
                >
                  Save requirement
                </Button>
              </>
            ) : (
              <p className="text-muted-foreground">
                Select a requirement to configure its questions or document settings.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
export function itemReady(i: Item) {
  return (
    i.status === "Approved" ||
    (i.kind === "document"
      ? !!i.file_name
      : i.questions.length > 0 && i.questions.every((q) => !!i.answers[q.id]?.trim()))
  );
}
export function itemIncluded(i: Item) {
  return (
    i.required ||
    i.status === "Approved" ||
    !!i.file_name ||
    Object.values(i.answers || {}).some((a) => !!a.trim())
  );
}
export function OnboardingReviewDialog({
  member,
  name,
  me,
  onClose,
  onReviewed,
}: {
  member: string;
  name: string;
  me: User | null | undefined;
  onClose: () => void;
  onReviewed: () => void;
}) {
  const [data, setData] = useState<Enrollment>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [training, setTraining] = useState<string[]>([]),
    [reject, setReject] = useState(false),
    [reason, setReason] = useState(""),
    [requirements, setRequirements] = useState<Requirement[]>([]);
  const approve = can(me, "onboarding.approve"),
    templates = can(me, "onboarding.templates");
  async function load() {
    try {
      const d = await api<Enrollment>(base + "/office/" + encodeURIComponent(member));
      setData(d);
      setTraining(d.training || []);
      setReject(false);
      setReason("");
      if (templates && approve) setRequirements(await api<Requirement[]>(base + "/requirements"));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
  }, [member]);
  async function action(fn: () => Promise<unknown>, close = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      onReviewed();
      window.dispatchEvent(new Event(onboardingInboxChanged));
      if (close) onClose();
      else await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const submitted = data?.submission_status === "Submitted";
  const allTraining = !!data && data.trainingRequirements.every((t) => training.includes(t));
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-4xl overflow-y-auto p-5">
        <DialogTitle>Onboarding · {name}</DialogTitle>
        <DialogDescription>
          Review the complete submission, including all questionnaires and documents.
        </DialogDescription>
        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {!data ? (
          <p className="text-sm text-muted-foreground">
            {error ? "Unable to open submission." : "Loading onboarding…"}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 items-center">
              <span
                className={
                  "rounded-full px-3 py-1 text-xs font-semibold " +
                  (submitted ? "bg-amber-500/15 text-amber-700 dark:text-amber-300" : "bg-muted")
                }
              >
                {data.submission_status === "Submitted"
                  ? "Onboarding submitted"
                  : data.submission_status}
              </span>
              <span className={"rounded-full px-3 py-1 text-xs " + colors[data.color]}>
                {data.color}
              </span>
              {data.submitted_at && (
                <span className="text-xs text-muted-foreground">
                  {new Date(data.submitted_at).toLocaleString()}
                </span>
              )}
            </div>
            {data.submission_note && (
              <div className="rounded-lg bg-destructive/10 p-3 text-sm">
                <strong>Rejection reason</strong>
                <p className="whitespace-pre-wrap">{data.submission_note}</p>
              </div>
            )}
            {approve && !data.completed_at && (
              <label className="text-sm">
                Onboarding mode
                <select
                  className={field}
                  disabled={busy}
                  value={data.mode}
                  onChange={(e) =>
                    void action(() =>
                      api(base + "/office/" + member + "/mode", {
                        method: "PUT",
                        body: { mode: e.target.value },
                      }),
                    )
                  }
                >
                  <option value="automatic">Automatic</option>
                  <option value="manual">Manual — full app access</option>
                </select>
              </label>
            )}
            <div className="grid gap-3">
              {data.items.map((i) => (
                <details key={i.id} className="rounded-xl border p-3" open={undefined}>
                  <summary className="cursor-pointer font-medium">
                    <span>
                      {i.code} | {i.name}
                    </span>
                    <span className="ml-2 rounded-full bg-muted px-2 py-1 text-xs">
                      {i.status === "Submitted"
                        ? "Submitted"
                        : i.status === "Approved"
                          ? "Approved"
                          : itemReady(i)
                            ? "Ready"
                            : i.required
                              ? "Incomplete"
                              : "Optional"}
                    </span>
                  </summary>
                  <div className="mt-3 grid gap-2">
                    {i.kind === "document" ? (
                      i.file_name ? (
                        <a
                          className="text-primary underline"
                          href={"/api" + base + "/items/" + i.id + "/file"}
                          download={i.file_name}
                        >
                          {i.file_name}
                        </a>
                      ) : (
                        <p className="text-sm text-muted-foreground">No document uploaded.</p>
                      )
                    ) : (
                      i.questions.map((q, index) => (
                        <div key={q.id} className="rounded-lg bg-muted/40 p-3 text-sm">
                          <strong>
                            {index + 1}. {q.text}
                          </strong>
                          <p className="mt-2 whitespace-pre-wrap break-words">
                            {i.answers[q.id] || "Not answered"}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </details>
              ))}
            </div>
            {approve && templates && !data.completed_at && !submitted && (
              <label className="text-sm">
                Assign additional requirement
                <select
                  value=""
                  className={field}
                  disabled={busy}
                  onChange={(e) => {
                    if (e.target.value)
                      void action(() =>
                        api(base + "/office/" + member + "/assign", {
                          method: "POST",
                          body: { requirementId: e.target.value },
                        }),
                      );
                  }}
                >
                  <option value="">Select a requirement</option>
                  {requirements
                    .filter((r) => r.active && !data.items.some((i) => i.requirement_id === r.id))
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} | {r.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {submitted && approve && (
              <div className="grid gap-3 rounded-xl border bg-card p-4">
                <strong>Supervisor training checklist</strong>
                <p className="text-sm text-muted-foreground">
                  Confirm all training requirements before approving the entire submission.
                  Rejecting does not require the checklist.
                </p>
                {data.trainingRequirements.map((t) => (
                  <label key={t} className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={training.includes(t)}
                      disabled={busy}
                      onChange={(e) =>
                        setTraining((x) =>
                          e.target.checked ? [...x, t] : x.filter((v) => v !== t),
                        )
                      }
                    />
                    {t}
                  </label>
                ))}
                {reject ? (
                  <>
                    <label className="grid gap-1 text-sm font-medium">
                      Rejection reason
                      <textarea
                        className={field}
                        rows={4}
                        maxLength={3000}
                        value={reason}
                        disabled={busy}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Explain the corrections the crew member needs to make."
                      />
                    </label>
                    <p className="text-xs text-muted-foreground">
                      All submitted sections will reopen. Saved answers and documents are retained
                      for correction.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" disabled={busy} onClick={() => setReject(false)}>
                        Cancel rejection
                      </Button>
                      <Button
                        variant="destructive"
                        disabled={busy || reason.trim().length < 3}
                        onClick={() =>
                          void action(
                            () =>
                              api(base + "/office/" + member + "/review", {
                                method: "POST",
                                body: {
                                  approve: false,
                                  reason,
                                  revision: data.submission_revision,
                                },
                              }),
                            true,
                          )
                        }
                      >
                        Reject submission
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={busy || !allTraining}
                      onClick={() =>
                        void action(
                          () =>
                            api(base + "/office/" + member + "/review", {
                              method: "POST",
                              body: { approve: true, training, revision: data.submission_revision },
                            }),
                          true,
                        )
                      }
                    >
                      Approve onboarding
                    </Button>
                    <Button variant="outline" disabled={busy} onClick={() => setReject(true)}>
                      Reject submission
                    </Button>
                  </div>
                )}
              </div>
            )}
            {submitted && !approve && (
              <p className="text-muted-foreground text-sm">
                You can view this submission. Approval requires permission.
              </p>
            )}
            {data.completed_at && (
              <p className="text-sm text-emerald-700">
                Onboarding approved. Prior deductions remain recorded.
              </p>
            )}
            {!!data.history.length && (
              <details className="rounded-lg border p-3">
                <summary>Reminder history</summary>
                {data.history.map((h) => (
                  <p key={h.stage} className="text-sm">
                    Reminder {h.stage} · {new Date(h.created_at).toLocaleString()} · KPI −{h.kpi},
                    PPI −{h.ppi}
                  </p>
                ))}
              </details>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
export function CrewOnboardingWeb() {
  const [data, setData] = useState<Enrollment | null>(),
    [selected, setSelected] = useState<string>(),
    [answers, setAnswers] = useState<Record<string, string>>({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const item = data?.items.find((i) => i.id === selected);
  const draft =
    data?.submission_status === "Draft" || data?.submission_status === "Changes requested";
  const editable = draft && !!item && ["Pending", "Changes requested"].includes(item.status);
  const ready = data?.items.filter(itemIncluded).every(itemReady);
  const incomplete = data?.items.filter((i) => itemIncluded(i) && !itemReady(i)) || [];
  async function load() {
    try {
      setData(await api<Enrollment | null>(base + "/mine"));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function action(fn: () => Promise<unknown>, back = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
      await load();
      if (back) setSelected(undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function save() {
    if (item)
      void action(
        () =>
          api(base + "/items/" + item.id + "/answers", {
            method: "PUT",
            body: { answers, submit: false },
          }),
        true,
      );
  }
  function upload(file: File) {
    if (item) {
      const f = new FormData();
      f.append("file", file);
      void action(
        () => api(base + "/items/" + item.id + "/upload", { method: "POST", body: f }),
        true,
      );
    }
  }
  return (
    <div className="grid max-w-4xl gap-3">
      <h1 className="text-2xl font-semibold">
        Onboarding{" "}
        {data && <span className={"rounded px-2 text-sm " + colors[data.color]}>{data.color}</span>}
      </h1>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {data === null ? (
        <p>Use the existing onboarding form or approved documents.</p>
      ) : !data ? (
        <p>Loading…</p>
      ) : (
        <>
          {data.submission_note && (
            <div className="rounded-lg bg-destructive/10 p-3">
              <strong>Changes requested</strong>
              <p>{data.submission_note}</p>
            </div>
          )}
          {item ? (
            <>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  editable && item.kind === "questions" ? save() : setSelected(undefined)
                }
              >
                Back to requirements
              </Button>
              <h2 className="font-semibold">
                {item.code} | {item.name}
              </h2>
              {item.kind === "questions" ? (
                <>
                  {item.questions.map((q) => (
                    <label key={q.id} className="grid gap-2 rounded-lg border p-3">
                      <strong>{q.text}</strong>
                      {q.example && <small>{q.example}</small>}
                      <textarea
                        className={field}
                        maxLength={3000}
                        value={answers[q.id] || ""}
                        readOnly={!editable || item.decisions[q.id]?.approved || busy}
                        onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                      />
                    </label>
                  ))}
                  {editable && (
                    <Button disabled={busy} onClick={save}>
                      Save section & return
                    </Button>
                  )}
                </>
              ) : (
                editable && (
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) upload(f);
                    }}
                  />
                )
              )}
              {item.file_name && (
                <a
                  href={"/api" + base + "/items/" + item.id + "/file"}
                  className="text-primary underline"
                >
                  Download document
                </a>
              )}
            </>
          ) : (
            <>
              <div className="rounded-xl border bg-card p-4">
                <strong>
                  {data.submission_status === "Submitted"
                    ? "Awaiting management review"
                    : data.submission_status === "Approved"
                      ? "Onboarding approved"
                      : "Complete and save every required section"}
                </strong>
                <p className="text-sm text-muted-foreground">
                  {draft
                    ? incomplete.length +
                      " section(s) still need completion. Submit all together when ready."
                    : data.submission_status === "Submitted"
                      ? "Your entire submission is locked while management reviews it."
                      : "Your onboarding has been approved."}
                </p>
              </div>
              {data.items.map((i) => (
                <button
                  key={i.id}
                  className="flex justify-between gap-2 rounded-xl border bg-card p-4 text-left"
                  onClick={() => {
                    setSelected(i.id);
                    setAnswers(i.answers);
                  }}
                >
                  <strong>
                    {i.code} | {i.name}
                  </strong>
                  <span className="rounded-full bg-muted px-2 py-1 text-xs">
                    {["Submitted", "Approved"].includes(i.status)
                      ? i.status
                      : itemReady(i)
                        ? "Ready"
                        : i.required
                          ? "Incomplete"
                          : "Optional"}
                  </span>
                </button>
              ))}
              {draft && (
                <Button
                  disabled={busy || !ready}
                  onClick={() =>
                    void action(() => api(base + "/submit", { method: "POST", body: {} }))
                  }
                >
                  {data.submission_status === "Changes requested"
                    ? "Resubmit onboarding"
                    : "Submit for review"}
                </Button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
