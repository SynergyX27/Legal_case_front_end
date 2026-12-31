import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { can } from "@/lib/access";
import type { User } from "@/lib/domain";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { onboardingInboxChanged } from "@/lib/use-onboarding-inbox";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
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
type Decision = {
  approved: boolean;
  reason: string;
  previousAnswer?: string;
  replacementPending?: boolean;
};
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
  question_revision: number;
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
      ? !!i.file_name && !i.decisions?.["__document"]?.replacementPending
      : i.questions.length > 0 && i.questions.every((q) => !!i.answers[q.id]?.trim()))
  );
}
export function itemIncluded(i: Item) {
  return (
    i.required ||
    ["Approved", "Submitted", "Changes requested"].includes(i.status) ||
    !!i.file_name ||
    Object.values(i.answers || {}).some((a) => !!a.trim())
  );
}
type PersonalChange = {
  itemId: string;
  add: { text: string }[];
  remove: string[];
  reject: { id: string; reason: string }[];
  replaceDocument?: string;
};
const emptyChange = (id: string): PersonalChange => ({
  itemId: id,
  add: [],
  remove: [],
  reject: [],
});
const changed = (c: PersonalChange) =>
  !!(c.add.length || c.remove.length || c.reject.length || c.replaceDocument !== undefined);
const validChange = (c: PersonalChange) =>
  c.add.every((q) => q.text.trim().length > 0) &&
  c.reject.every((q) => q.reason.trim().length >= 3) &&
  (c.replaceDocument === undefined || c.replaceDocument.trim().length >= 3);
export function correctionQuestions(i: Item) {
  return i.questions.filter((q) => !i.decisions[q.id]?.approved);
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
    [changes, setChanges] = useState<Record<string, PersonalChange>>({}),
    [openSections, setOpenSections] = useState<Record<string, boolean>>({}),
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
      setChanges({});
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
  const pendingChanges = Object.values(changes).filter(changed);
  const changeValid =
    pendingChanges.length > 0 &&
    pendingChanges.every(
      (c) =>
        validChange(c) &&
        (data?.items.find((i) => i.id === c.itemId)?.kind === "document" ||
          ((data?.items.find((i) => i.id === c.itemId)?.questions.length || 0) -
            c.remove.length +
            c.add.length >
            0 &&
            (data?.items.find((i) => i.id === c.itemId)?.questions.length || 0) -
              c.remove.length +
              c.add.length <=
              200)),
    );
  const editing = approve && !data?.completed_at && (!submitted || reject);
  function patch(id: string, fn: (c: PersonalChange) => PersonalChange) {
    setChanges((old) => ({ ...old, [id]: fn(old[id] || emptyChange(id)) }));
  }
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
          Review all questionnaires and documents. Turn on Select as reject beside any incorrect answer and enter a reason.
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
                  disabled={busy || pendingChanges.length > 0}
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
            {submitted && approve && !reject && (
              <Button
                variant="outline"
                className="w-fit"
                disabled={busy}
                onClick={() => setReject(true)}
              >
                Select corrections / edit questions
              </Button>
            )}
            {editing && (
              <div className="rounded-xl border bg-primary/5 p-3 text-sm">
                <strong>
                  {reject
                    ? "Choose corrections and additional questions"
                    : "Customize this crew member’s questions"}
                </strong>
                <p className="mt-1 text-muted-foreground">
                  {reject
                    ? "Flag only incorrect answers, with a reason. Add follow-up questions or remove unnecessary ones. Everything else stays locked."
                    : "Changes apply only to this member, not to default templates. Save them before leaving."}
                </p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setOpenSections(Object.fromEntries(data.items.map((i) => [i.id, true])))
                }
              >
                Expand all
              </Button>
              <Button size="sm" variant="outline" onClick={() => setOpenSections({})}>
                Collapse all
              </Button>
            </div>
            <div className="grid gap-3">
              {data.items.map((i) => {
                const c = changes[i.id] || emptyChange(i.id);
                return (
                  <details
                    key={i.id}
                    className="rounded-xl border p-3"
                    open={!!openSections[i.id]}
                    onToggle={(e) => {
                      const value = e.currentTarget.open;
                      setOpenSections((old) =>
                        !!old[i.id] === value ? old : { ...old, [i.id]: value },
                      );
                    }}
                  >
                    <summary className="cursor-pointer font-medium">
                      {i.code} | {i.name}
                      <span className="ml-2 rounded-full bg-muted px-2 py-1 text-xs">
                        {i.status === "Submitted"
                          ? "Submitted"
                          : i.status === "Approved"
                            ? "Approved"
                            : itemReady(i)
                              ? "Ready"
                              : "Incomplete"}
                      </span>
                      {changed(c) && (
                        <span className="ml-2 rounded-full bg-amber-500/15 text-amber-700 px-2 py-1 text-xs">
                          Changes selected
                        </span>
                      )}
                    </summary>
                    <div className="mt-3 grid gap-3">
                      {i.kind === "document" ? (
                        <>
                          {i.file_name ? (
                            <a
                              className="text-primary underline"
                              href={"/api" + base + "/items/" + i.id + "/file"}
                              download={i.file_name}
                            >
                              {i.file_name}
                            </a>
                          ) : (
                            <p className="text-sm text-muted-foreground">No document uploaded.</p>
                          )}
                          {i.decisions?.["__document"]?.replacementPending && (
                            <p className="text-sm text-destructive">
                              {i.decisions["__document"].reason}
                            </p>
                          )}
                          {editing && reject && i.file_name && (
                            <>
                              <label className="flex items-center gap-2 text-sm">
                                <input
                                  type="checkbox"
                                  checked={c.replaceDocument !== undefined}
                                  disabled={busy}
                                  onChange={(e) =>
                                    patch(i.id, (x) => ({
                                      ...x,
                                      replaceDocument: e.target.checked ? "" : undefined,
                                    }))
                                  }
                                />{" "}
                                Request replacement document
                              </label>
                              {c.replaceDocument !== undefined && (
                                <textarea
                                  aria-label={"Replacement reason for " + i.code}
                                  className={field}
                                  value={c.replaceDocument}
                                  maxLength={1000}
                                  onChange={(e) =>
                                    patch(i.id, (x) => ({ ...x, replaceDocument: e.target.value }))
                                  }
                                />
                              )}
                            </>
                          )}
                        </>
                      ) : (
                        <>
                          {i.questions.map((q, index) => {
                            const removed = c.remove.includes(q.id),
                              r = c.reject.find((x) => x.id === q.id);
                            return (
                              <div
                                key={q.id}
                                className={
                                  "grid gap-2 rounded-lg p-3 text-sm " +
                                  (removed
                                    ? "bg-muted opacity-60"
                                    : r
                                      ? "border border-destructive/30 bg-destructive/5"
                                      : "bg-muted/40")
                                }
                              >
                                <strong className={removed ? "line-through" : ""}>
                                  {index + 1}. {q.text}
                                </strong>
                                <p className="whitespace-pre-wrap break-words">
                                  {i.answers[q.id] || "Not answered"}
                                </p>
                                {i.decisions[q.id]?.approved && (
                                  <span className="text-xs text-emerald-700 dark:text-emerald-300">
                                    Accepted · locked
                                  </span>
                                )}
                                {i.decisions[q.id]?.reason && !i.decisions[q.id]?.approved && (
                                  <p className="text-xs text-destructive">
                                    {i.decisions[q.id].reason}
                                  </p>
                                )}
                                {submitted && approve && !data.completed_at && !removed && ["Submitted", "Approved"].includes(i.status) && (
                                  <label className="flex items-center justify-between gap-3 rounded-md border bg-background p-2">
                                    <span className={r ? "font-medium text-destructive" : "text-muted-foreground"}>Select as reject</span>
                                    <Switch aria-label={`Select as reject: ${i.code} question ${index + 1}`} checked={!!r} disabled={busy}
                                      className="data-[state=checked]:bg-destructive"
                                      onCheckedChange={(checked) => {
                                        if (checked) setReject(true);
                                        patch(i.id, (x) => ({ ...x, reject: checked ? [...x.reject.filter((y) => y.id !== q.id), { id: q.id, reason: "" }] : x.reject.filter((y) => y.id !== q.id) }));
                                      }} />
                                  </label>
                                )}
                                {editing && (
                                  <div className="flex flex-wrap gap-3 items-center">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={busy}
                                      onClick={() =>
                                        patch(i.id, (x) => ({
                                          ...x,
                                          remove: removed
                                            ? x.remove.filter((id) => id !== q.id)
                                            : [...x.remove, q.id],
                                          reject: x.reject.filter((y) => y.id !== q.id),
                                        }))
                                      }
                                    >
                                      {removed ? "Restore question" : "Remove question"}
                                    </Button>
                                  </div>
                                )}
                                {r && !removed && (
                                  <textarea
                                    className={field}
                                    aria-label={
                                      "Reason for question " + (index + 1) + " in " + i.code
                                    }
                                    value={r.reason}
                                    disabled={busy}
                                    maxLength={1000}
                                    placeholder="Explain what needs correcting"
                                    onChange={(e) =>
                                      patch(i.id, (x) => ({
                                        ...x,
                                        reject: x.reject.map((y) =>
                                          y.id === q.id ? { ...y, reason: e.target.value } : y,
                                        ),
                                      }))
                                    }
                                  />
                                )}
                              </div>
                            );
                          })}
                          {c.add.map((q, index) => (
                            <div
                              key={index}
                              className="grid gap-2 rounded-lg border border-primary/30 p-3"
                            >
                              <label className="text-sm font-medium">
                                New question {index + 1}
                                <textarea
                                  className={field}
                                  value={q.text}
                                  maxLength={500}
                                  disabled={busy}
                                  onChange={(e) =>
                                    patch(i.id, (x) => ({
                                      ...x,
                                      add: x.add.map((y, j) =>
                                        j === index ? { text: e.target.value } : y,
                                      ),
                                    }))
                                  }
                                />
                              </label>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() =>
                                  patch(i.id, (x) => ({
                                    ...x,
                                    add: x.add.filter((_, j) => j !== index),
                                  }))
                                }
                              >
                                Remove new question
                              </Button>
                            </div>
                          ))}
                          {editing && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={
                                busy || i.questions.length - c.remove.length + c.add.length >= 200
                              }
                              onClick={() =>
                                patch(i.id, (x) => ({ ...x, add: [...x.add, { text: "" }] }))
                              }
                            >
                              <Plus size={16} /> Add question
                            </Button>
                          )}
                          {editing && i.questions.length - c.remove.length + c.add.length === 0 && (
                            <p className="text-xs text-destructive">
                              Keep at least one question in this section.
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </details>
                );
              })}
            </div>
            {editing && !submitted && pendingChanges.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy || !changeValid}
                  onClick={() =>
                    void action(() =>
                      api(base + "/office/" + member + "/questions", {
                        method: "PUT",
                        body: {
                          questionRevision: data.question_revision ?? 0,
                          changes: pendingChanges,
                        },
                      }),
                    )
                  }
                >
                  Save member questions
                </Button>
                <Button variant="outline" disabled={busy} onClick={() => setChanges({})}>
                  Discard changes
                </Button>
              </div>
            )}
            {approve && templates && !data.completed_at && !submitted && (
              <label className="text-sm">
                Assign additional requirement
                <select
                  value=""
                  className={field}
                  disabled={busy || pendingChanges.length > 0}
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
                <strong>Supervisor training checklist · {training.filter((t) => data.trainingRequirements.includes(t)).length} / {data.trainingRequirements.length} confirmed</strong>
                <p className="text-sm text-muted-foreground">
                  Confirm all training requirements before approving the entire submission.
                  Rejecting does not require the checklist.
                </p>
                {data.trainingRequirements.map((t) => (
                  <label key={t} className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                    <span>{t}</span>
                    <Switch aria-label={t} checked={training.includes(t)} disabled={busy}
                      className="data-[state=checked]:bg-emerald-600"
                      onCheckedChange={(checked) => setTraining((x) => checked ? [...new Set([...x, t])] : x.filter((v) => v !== t))} />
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
                      Only selected answers, added questions and replacement documents will need
                      action. Unselected answers remain locked.
                    </p>
                    <p className="text-sm font-medium">
                      {pendingChanges.length} section(s) selected for changes.{" "}
                      {!changeValid
                        ? "Select a question, add a question, or request a replacement and complete all reasons."
                        : ""}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          setReject(false);
                          setChanges({});
                        }}
                      >
                        Cancel rejection
                      </Button>
                      <Button
                        variant="destructive"
                        disabled={busy || reason.trim().length < 3 || !changeValid}
                        onClick={() =>
                          void action(
                            () =>
                              api(base + "/office/" + member + "/review", {
                                method: "POST",
                                body: {
                                  approve: false,
                                  reason,
                                  changes: pendingChanges,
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
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        setReject(true);
                      }}
                    >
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
    [busy, setBusy] = useState(false),
    [openedRevision, setOpenedRevision] = useState(0),
    [showAccepted, setShowAccepted] = useState(false);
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
            body: { answers, submit: false, questionRevision: openedRevision },
          }),
        true,
      );
  }
  function upload(file: File) {
    if (item) {
      const f = new FormData();
      f.append("file", file);
      f.append("questionRevision", String(openedRevision));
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
        <div role="alert" className="text-destructive">
          {error}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSelected(undefined);
              void load();
            }}
          >
            Refresh onboarding
          </Button>
        </div>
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
                  {(draft && item.status === "Changes requested"
                    ? correctionQuestions(item)
                    : item.questions
                  ).map((q) => (
                    <label key={q.id} className="grid gap-2 rounded-lg border p-3">
                      <strong>{q.text}</strong>
                      {q.example && <small>{q.example}</small>}
                      {item.decisions[q.id]?.reason && !item.decisions[q.id]?.approved && (
                        <p className="text-sm text-destructive">{item.decisions[q.id].reason}</p>
                      )}
                      {item.decisions[q.id]?.previousAnswer !== undefined && (
                        <p className="text-xs text-muted-foreground">
                          Previous answer: {item.decisions[q.id].previousAnswer}
                        </p>
                      )}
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
              {item.decisions?.["__document"]?.replacementPending && (
                <p className="text-sm text-destructive">{item.decisions["__document"].reason}</p>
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
              {data.submission_status === "Changes requested" && (
                <Button variant="outline" onClick={() => setShowAccepted((v) => !v)}>
                  {showAccepted ? "Hide locked sections" : "Show locked sections"}
                </Button>
              )}
              {data.items
                .filter(
                  (i) =>
                    data.submission_status !== "Changes requested" ||
                    showAccepted ||
                    (["Pending", "Changes requested"].includes(i.status) && itemIncluded(i)),
                )
                .map((i) => (
                  <button
                    key={i.id}
                    className="flex justify-between gap-2 rounded-xl border bg-card p-4 text-left"
                    onClick={() => {
                      setSelected(i.id);
                      setOpenedRevision(data.question_revision ?? 0);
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
                    void action(() =>
                      api(base + "/submit", {
                        method: "POST",
                        body: { questionRevision: data.question_revision ?? 0 },
                      }),
                    )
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
