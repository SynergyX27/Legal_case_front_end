import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { can } from "@/lib/access";
import type { User } from "@/lib/domain";
import { Switch } from "@/components/ui/switch";
import {
  useOnboardingInbox,
  onboardingInboxChanged,
  canReviewOnboarding,
} from "@/lib/use-onboarding-inbox";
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
  const templates = can(me, "onboarding.templates"),
    review = canReviewOnboarding(me),
    approve = can(me, "onboarding.approve");
  const [tab, setTab] = useState(review ? "crew" : "requirements"),
    [requirements, setRequirements] = useState<Requirement[]>([]),
    [draft, setDraft] = useState<Requirement>(),
    [selected, setSelected] = useState<Enrollment>(),
    [item, setItem] = useState<Item>(),
    [decisions, setDecisions] = useState<Record<string, Decision>>({}),
    [note, setNote] = useState(""),
    [training, setTraining] = useState<string[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState("");
  const { members: crew, pending, loading, error: inboxError, refresh } = useOnboardingInbox(me);
  const [pendingOnly, setPendingOnly] = useState(false),
    [bulkPrevious, setBulkPrevious] = useState<Record<string, Decision> | null>(null);
  const sortedCrew = crew
    .filter(
      (x) =>
        (!pendingOnly || x.submitted > 0) &&
        (x.name + " " + x.email).toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => Number(b.submitted > 0) - Number(a.submitted > 0));
  const approvedCount = item?.questions.filter((q) => decisions[q.id]?.approved).length || 0;
  const correctionCount =
    item?.questions.filter((q) => decisions[q.id] && !decisions[q.id].approved).length || 0;
  const remaining = (item?.questions.length || 0) - approvedCount - correctionCount;
  const ready =
    !!item &&
    item.questions.every(
      (q) =>
        decisions[q.id] && (decisions[q.id].approved || decisions[q.id].reason.trim().length >= 3),
    );
  async function load() {
    try {
      if (templates) setRequirements(await api<Requirement[]>(base + "/requirements"));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
    setTab(review ? "crew" : "requirements");
    setSelected(undefined);
    setItem(undefined);
  }, [me?.id, review, templates]);
  async function open(member: string) {
    const s = await api<Enrollment>(base + "/office/" + member);
    setSelected(s);
    setTraining(s.training || []);
    setItem(undefined);
    setBulkPrevious(null);
  }
  async function mutate(fn: () => Promise<unknown>, after?: () => Promise<unknown> | void) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await after?.();
      await load();
      await refresh();
      window.dispatchEvent(new Event(onboardingInboxChanged));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function editItem(i: Item) {
    setItem(i);
    setDecisions(
      Object.fromEntries(Object.entries(i.decisions || {}).filter(([, d]) => d.approved)),
    );
    setBulkPrevious(null);
    setNote("");
  }
  function toggleBulk(checked: boolean) {
    if (!item) return;
    if (checked) {
      setBulkPrevious(decisions);
      setDecisions(
        Object.fromEntries(
          item.questions.map((q) => [
            q.id,
            item.decisions[q.id]?.approved ? item.decisions[q.id] : { approved: true, reason: "" },
          ]),
        ),
      );
    } else if (bulkPrevious) {
      setDecisions(bulkPrevious);
      setBulkPrevious(null);
    }
  }
  function changeDecision(id: string, value: string) {
    setBulkPrevious(null);
    setDecisions((d) => ({
      ...d,
      [id]: {
        approved: value === "approve",
        reason: value === "approve" ? "" : d[id]?.reason || "",
      },
    }));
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
      <div className="flex flex-wrap gap-2">
        {templates && (
          <Button
            variant={tab === "requirements" ? "default" : "outline"}
            onClick={() => {
              setTab("requirements");
              setSelected(undefined);
            }}
          >
            Requirements
          </Button>
        )}
        {review && (
          <Button
            variant={tab === "crew" ? "default" : "outline"}
            onClick={() => {
              setTab("crew");
              setDraft(undefined);
            }}
          >
            Crew submissions{" "}
            {pending > 0 && (
              <span
                className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white"
                aria-label={`${pending} submissions awaiting review`}
              >
                {pending}
              </span>
            )}
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() =>
            void mutate(async () => {
              if (selected && !item) await open(selected.member);
            })
          }
          disabled={busy}
        >
          Refresh
        </Button>
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-destructive">
          {error}
        </p>
      )}
      {tab === "requirements" && templates && (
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
      {tab === "crew" && review && (
        <div className="grid gap-4 lg:grid-cols-[minmax(220px,300px)_1fr]">
          <section className="grid content-start gap-2 rounded-xl border bg-card p-3">
            <div className="rounded-xl bg-primary/5 p-3">
              <p className="text-xs font-medium text-muted-foreground">Awaiting review</p>
              <p className="text-2xl font-semibold tabular-nums" aria-live="polite">
                {loading ? "…" : pending}
              </p>
              <p className="text-xs text-muted-foreground">
                Submitted requirements stay here until reviewed.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={!pendingOnly ? "default" : "outline"}
                onClick={() => setPendingOnly(false)}
              >
                All crew
              </Button>
              <Button
                size="sm"
                variant={pendingOnly ? "default" : "outline"}
                onClick={() => setPendingOnly(true)}
              >
                Awaiting review
              </Button>
            </div>
            <input
              className={field}
              aria-label="Search crew"
              placeholder="Search crew"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {inboxError && (
              <p role="alert" className="text-xs text-destructive">
                Could not refresh submissions. {inboxError}
              </p>
            )}
            {sortedCrew.map((x) => (
              <button
                key={x.member}
                disabled={busy}
                className={
                  "grid gap-2 rounded-lg border p-3 text-left hover:bg-muted " +
                  (selected?.member === x.member ? "border-primary bg-primary/5" : "")
                }
                onClick={() => void mutate(() => open(x.member))}
              >
                <span className="flex justify-between gap-2">
                  <strong>{x.name}</strong>
                  <span className={"rounded-full px-2 py-0.5 text-xs " + colors[x.color]}>
                    {x.color}
                  </span>
                </span>
                <small className="text-muted-foreground">
                  {x.approved}/{x.total} approved
                </small>
                {x.submitted > 0 && (
                  <span className="w-fit rounded-full bg-amber-500/15 px-2 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    {x.submitted} awaiting review
                  </span>
                )}
              </button>
            ))}
            {!loading && !inboxError && !sortedCrew.length && (
              <p className="text-sm text-muted-foreground">
                {pendingOnly
                  ? "No submissions awaiting review."
                  : search
                    ? "No matching crew members."
                    : "No onboarding enrollments yet."}
              </p>
            )}
          </section>
          <section className="grid content-start gap-4 rounded-xl border bg-card p-5">
            {selected ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold">
                    {crew.find((x) => x.member === selected.member)?.name || "Crew onboarding"}
                  </h2>
                  <span className={"rounded-lg px-3 py-1 " + colors[selected.color]}>
                    {selected.color}
                  </span>
                </div>
                {approve && !selected.completed_at && (
                  <label>
                    Onboarding mode
                    <select
                      className={field}
                      value={selected.mode}
                      onChange={(e) =>
                        void mutate(
                          () =>
                            api(base + "/office/" + selected.member + "/mode", {
                              method: "PUT",
                              body: { mode: e.target.value },
                            }),
                          () => open(selected.member),
                        )
                      }
                    >
                      <option value="automatic">Automatic</option>
                      <option value="manual">Manual — full app access</option>
                    </select>
                  </label>
                )}
                {item ? (
                  <>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        setItem(undefined);
                        setBulkPrevious(null);
                      }}
                    >
                      <ArrowLeft size={16} /> Requirements
                    </Button>
                    <h3 className="font-semibold">
                      {item.code} | {item.name} · {item.status}
                    </h3>
                    {item.kind === "document" ? (
                      <>
                        {item.file_name && (
                          <a
                            className="text-primary underline"
                            href={"/api" + base + "/items/" + item.id + "/file"}
                            download={item.file_name}
                          >
                            Download {item.file_name}
                          </a>
                        )}
                        {approve && item.status === "Submitted" && (
                          <>
                            <textarea
                              className={field}
                              placeholder="Rejection reason"
                              value={note}
                              onChange={(e) => setNote(e.target.value)}
                            />
                            <div className="flex gap-2">
                              {[true, false].map((a) => (
                                <Button
                                  key={String(a)}
                                  variant={a ? "default" : "outline"}
                                  disabled={busy || (!a && note.trim().length < 3)}
                                  onClick={() =>
                                    void mutate(
                                      () =>
                                        api(base + "/items/" + item.id + "/review", {
                                          method: "POST",
                                          body: { approve: a, note },
                                        }),
                                      () => open(selected.member),
                                    )
                                  }
                                >
                                  {a ? "Approve document" : "Request replacement"}
                                </Button>
                              ))}
                            </div>
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        {approve && item.status === "Submitted" && (
                          <div className="grid gap-3 rounded-xl border bg-muted/30 p-4">
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <label htmlFor="approve-all" className="font-semibold">
                                  Approve all answers
                                </label>
                                <p
                                  id="approve-all-help"
                                  className="mt-1 text-sm text-muted-foreground"
                                >
                                  Turn on to mark every answer as approved. Nothing is saved until
                                  you click Approve. Turn off to restore your previous selections.
                                  You can also review answers individually below.
                                </p>
                              </div>
                              <Switch
                                id="approve-all"
                                aria-describedby="approve-all-help"
                                checked={bulkPrevious !== null}
                                disabled={busy}
                                onCheckedChange={toggleBulk}
                              />
                            </div>
                            <div className="flex flex-wrap gap-2 text-xs">
                              <span className="rounded-full bg-emerald-500/15 px-3 py-1.5 text-emerald-700 dark:text-emerald-300">
                                {approvedCount} approved
                              </span>
                              <span className="rounded-full bg-red-500/10 px-3 py-1.5 text-destructive">
                                {correctionCount} need correction
                              </span>
                              <span className="rounded-full bg-background px-3 py-1.5 text-muted-foreground">
                                {remaining} not reviewed
                              </span>
                            </div>
                          </div>
                        )}
                        {item.questions.map((q, index) => (
                          <div key={q.id} className="grid gap-2 rounded-lg border p-4">
                            <span className="text-xs text-muted-foreground">
                              Question {index + 1} of {item.questions.length}
                            </span>
                            <strong>{q.text}</strong>
                            <p className="whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-sm">
                              {item.answers[q.id] || "Not answered"}
                            </p>
                            {item.decisions[q.id]?.approved ? (
                              <span className="text-emerald-700 dark:text-emerald-300 text-sm">
                                Approved · locked
                              </span>
                            ) : approve && item.status === "Submitted" ? (
                              <>
                                <select
                                  aria-label={`Review answer ${index + 1}`}
                                  disabled={busy}
                                  className={field}
                                  value={
                                    decisions[q.id]
                                      ? decisions[q.id].approved
                                        ? "approve"
                                        : "reject"
                                      : ""
                                  }
                                  onChange={(e) => changeDecision(q.id, e.target.value)}
                                >
                                  <option value="" disabled>
                                    Review answer
                                  </option>
                                  <option value="approve">Approve</option>
                                  <option value="reject">Request correction</option>
                                </select>
                                {decisions[q.id] && !decisions[q.id].approved && (
                                  <textarea
                                    aria-label={`Correction reason for answer ${index + 1}`}
                                    disabled={busy}
                                    maxLength={3000}
                                    className={field}
                                    placeholder="Explain what the crew member needs to correct (at least 3 characters)"
                                    value={decisions[q.id].reason}
                                    onChange={(e) =>
                                      setDecisions((d) => ({
                                        ...d,
                                        [q.id]: { approved: false, reason: e.target.value },
                                      }))
                                    }
                                  />
                                )}
                              </>
                            ) : (
                              item.decisions[q.id]?.reason && (
                                <p className="text-destructive">{item.decisions[q.id].reason}</p>
                              )
                            )}
                          </div>
                        ))}
                        {approve && item.status === "Submitted" && (
                          <div className="sticky bottom-0 z-10 grid gap-2 rounded-xl border bg-card p-4 shadow-sm">
                            <p className="text-sm text-muted-foreground" role="status">
                              {remaining > 0
                                ? `${remaining} answer(s) still need review.`
                                : !ready
                                  ? "Enter a reason for every answer that needs correction."
                                  : correctionCount > 0
                                    ? "Approved answers will be locked. The crew member will receive the correction reasons and can resubmit the other answers."
                                    : "All answers are marked approved. Confirm to approve this requirement."}
                            </p>
                            <Button
                              disabled={busy || !ready}
                              onClick={() =>
                                void mutate(
                                  () =>
                                    api(base + "/items/" + item.id + "/review", {
                                      method: "POST",
                                      body: { decisions },
                                    }),
                                  () => open(selected.member),
                                )
                              }
                            >
                              {busy
                                ? "Saving…"
                                : correctionCount > 0
                                  ? "Request corrections"
                                  : "Approve"}
                            </Button>
                          </div>
                        )}
                        {item.status === "Approved" && item.file_name && (
                          <a
                            className="text-primary underline"
                            href={"/api" + base + "/items/" + item.id + "/file"}
                          >
                            Download PDF
                          </a>
                        )}
                      </>
                    )}
                  </>
                ) : (
                  <>
                    {crew.find((x) => x.member === selected.member)?.submitted !==
                      selected.items.filter((i) => i.status === "Submitted").length && (
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => void mutate(() => open(selected.member))}
                      >
                        Refresh crew requirements
                      </Button>
                    )}
                    {[...selected.items]
                      .sort(
                        (a, b) =>
                          Number(b.status === "Submitted") - Number(a.status === "Submitted"),
                      )
                      .map((i) => (
                        <button
                          key={i.id}
                          disabled={busy}
                          onClick={() => editItem(i)}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-left hover:bg-muted"
                        >
                          <span>
                            {i.code} | {i.name}
                            {!i.required ? " (optional)" : ""}
                          </span>
                          <span
                            className={
                              "rounded-full px-2.5 py-1 text-xs font-medium " +
                              (i.status === "Submitted"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : i.status === "Approved"
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : i.status === "Changes requested"
                                    ? "bg-red-500/10 text-destructive"
                                    : "bg-muted text-muted-foreground")
                            }
                          >
                            {i.status === "Submitted" ? "Awaiting review" : i.status}
                          </span>
                        </button>
                      ))}
                    {approve && templates && !selected.completed_at && (
                      <label>
                        Assign additional requirement
                        <select
                          className={field}
                          value=""
                          onChange={(e) => {
                            if (e.target.value)
                              void mutate(
                                () =>
                                  api(base + "/office/" + selected.member + "/assign", {
                                    method: "POST",
                                    body: { requirementId: e.target.value },
                                  }),
                                () => open(selected.member),
                              );
                          }}
                        >
                          <option value="">Select a requirement</option>
                          {requirements
                            .filter(
                              (r) =>
                                r.active && !selected.items.some((i) => i.requirement_id === r.id),
                            )
                            .map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.code} | {r.name}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                    {approve &&
                      !selected.completed_at &&
                      selected.items.every((i) => !i.required || i.status === "Approved") && (
                        <div className="grid gap-2 rounded-xl border p-4">
                          <h3 className="font-semibold">Supervisor training checklist</h3>
                          {selected.trainingRequirements.map((t) => (
                            <label key={t} className="flex gap-2">
                              <input
                                type="checkbox"
                                checked={training.includes(t)}
                                onChange={(e) =>
                                  setTraining((x) =>
                                    e.target.checked ? [...x, t] : x.filter((v) => v !== t),
                                  )
                                }
                              />
                              {t}
                            </label>
                          ))}
                          <Button
                            disabled={
                              busy ||
                              !selected.trainingRequirements.every((t) => training.includes(t))
                            }
                            onClick={() =>
                              void mutate(
                                () =>
                                  api(base + "/office/" + selected.member + "/complete", {
                                    method: "POST",
                                    body: { training },
                                  }),
                                () => open(selected.member),
                              )
                            }
                          >
                            <CheckCircle2 size={16} /> Complete onboarding
                          </Button>
                        </div>
                      )}
                    {selected.completed_at && (
                      <p className="text-emerald-700">
                        Onboarding completed. Previous deductions remain recorded.
                      </p>
                    )}
                    {!!selected.history.length && (
                      <div className="grid gap-2">
                        <h3 className="font-semibold">Reminder history</h3>
                        {selected.history.map((h) => (
                          <p key={h.stage} className="text-sm">
                            Reminder {h.stage} · {new Date(h.created_at).toLocaleString()} · KPI −
                            {h.kpi}, PPI −{h.ppi}
                          </p>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </>
            ) : (
              <p className="text-muted-foreground">Choose a crew member to review onboarding.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
export function CrewOnboardingWeb() {
  const [data, setData] = useState<Enrollment | null>(),
    [item, setItem] = useState<Item>(),
    [answers, setAnswers] = useState<Record<string, string>>({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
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
  async function send(submit: boolean) {
    if (!item) return;
    setBusy(true);
    setError("");
    try {
      await api(base + "/items/" + item.id + "/answers", {
        method: "PUT",
        body: { answers, submit },
      });
      await load();
      if (submit) setItem(undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    if (!item) return;
    setBusy(true);
    setError("");
    try {
      const f = new FormData();
      f.append("file", file);
      await api(base + "/items/" + item.id + "/upload", { method: "POST", body: f });
      await load();
      setItem(undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const editable = item && ["Pending", "Changes requested"].includes(item.status);
  return (
    <div className="grid gap-3 max-w-4xl">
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
      ) : item ? (
        <>
          <Button variant="outline" onClick={() => setItem(undefined)}>
            Back to requirements
          </Button>
          <h2 className="font-semibold">
            {item.code} | {item.name} · {item.status}
          </h2>
          {item.note && <p>{item.note}</p>}
          {item.kind === "questions" ? (
            <>
              {item.questions.map((q) => (
                <label key={q.id} className="grid gap-2 rounded-lg border p-3">
                  <strong>{q.text}</strong>
                  {q.example && <small>{q.example}</small>}
                  {item.decisions[q.id]?.reason && (
                    <span className="text-destructive">{item.decisions[q.id].reason}</span>
                  )}
                  <textarea
                    className={field}
                    value={answers[q.id] || ""}
                    readOnly={!editable || item.decisions[q.id]?.approved}
                    onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  />
                </label>
              ))}
              {editable && (
                <div className="flex gap-2">
                  <Button disabled={busy} variant="outline" onClick={() => void send(false)}>
                    Save progress
                  </Button>
                  <Button
                    disabled={busy || !item.questions.every((q) => answers[q.id]?.trim())}
                    onClick={() => void send(true)}
                  >
                    Submit
                  </Button>
                </div>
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
                  if (f) void upload(f);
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
          {data.items.map((i) => (
            <button
              key={i.id}
              className="flex justify-between gap-2 rounded-xl border bg-card p-4 text-left"
              onClick={() => {
                setItem(i);
                setAnswers(i.answers);
              }}
            >
              <strong>
                {i.code} | {i.name}
              </strong>
              <span>{i.status}</span>
            </button>
          ))}
        </>
      )}
    </div>
  );
}
