import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
type Document = { id: string; filename: string; approved_at: string };
export function OnboardingDocuments({
  member,
  status,
  registration,
  onStart,
}: {
  member: string;
  status: string | null | undefined;
  registration?: string | null;
  onStart?: () => Promise<void>;
}) {
  const [docs, setDocs] = useState<Document[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [expanded, setExpanded] = useState(status !== "Completed");
  useEffect(() => {
    let active = true;
    setError("");
    setDocs([]);
    setExpanded(status !== "Completed");
    if (!status || registration === "Pending") {
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    void api<Document[]>("/onboarding/documents/" + encodeURIComponent(member))
      .then((r) => {
        if (active) setDocs(r);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [member, status, registration]);
  async function start() {
    if (!onStart) return;
    if (
      !window.confirm(
        "Start onboarding for this crew member? They will need to submit the questionnaire before work access is available.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await onStart();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 text-left"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
      >
        <span className="font-semibold">
          Approved onboarding documents{" "}
          {docs.length > 0 && (
            <span className="ml-1 rounded-full bg-muted px-2 py-1 text-xs">{docs.length}</span>
          )}
        </span>
        <span className="text-xs font-medium text-primary">
          {expanded ? "Collapse ▲" : "Expand ▼"}
        </span>
      </button>
      {expanded && (
        <>
          {status !== "Completed" && (
            <p className="text-sm text-muted-foreground">
              {!status
                ? "No onboarding record is assigned to this account."
                : registration === "Pending"
                  ? "Approve the employee registration first."
                  : status === "Submitted"
                    ? "Questionnaire submitted. Review it under Crew directory → Pending employee reviews."
                    : status === "Changes requested"
                      ? "Changes were requested. The crew member must resubmit the questionnaire."
                      : "The crew member must complete and submit the questionnaire in the mobile app."}
            </p>
          )}
          {!status && onStart && (
            <Button className="justify-self-start" disabled={busy} onClick={() => void start()}>
              {busy ? "Starting…" : "Start onboarding"}
            </Button>
          )}
          {loading && <p className="text-sm text-muted-foreground">Loading document…</p>}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {status === "Completed" && !loading && !error && !docs.length && (
            <p className="text-sm text-muted-foreground">
              Approved PDF could not be found. Refresh the profile or contact your administrator.
            </p>
          )}
          {docs.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium">{d.filename}</p>
                <p className="text-xs text-muted-foreground">
                  Approved {new Date(d.approved_at).toLocaleDateString()}
                </p>
              </div>
              <a
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
                download={d.filename}
                href={
                  "/api/onboarding/documents/" +
                  encodeURIComponent(member) +
                  "/" +
                  encodeURIComponent(d.id)
                }
              >
                Download document
              </a>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
