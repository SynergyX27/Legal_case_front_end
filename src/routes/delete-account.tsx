import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShieldCheck, Trash2 } from "lucide-react";

export const Route = createFileRoute("/delete-account")({
  head: () => ({ meta: [{ title: "Delete your RELMM account" }] }),
  component: DeleteAccountPage,
});
function DeleteAccountPage() {
  const [help, setHelp] = useState(false),
    [identity, setIdentity] = useState(""),
    [password, setPassword] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState("");
  const [retention, setRetention] = useState("");
  useEffect(() => {
    let live = true;
    void fetch("/api/public/account-deletion/policy", { credentials: "omit" })
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => {
        if (live && typeof r?.retention === "string") setRetention(r.retention);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !confirmed) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/public/account-deletion/" + (help ? "help" : "request"), {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          help ? { email: identity, confirm: true } : { identity, password, confirm: true },
        ),
        signal: AbortSignal.timeout(30000),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || "Unable to submit your request.");
      setResult(
        help
          ? "If this email belongs to a RELMM account, the office will contact the registered email to verify ownership before processing deletion."
          : "Your request has been received. Reference: " +
              data.id +
              ". The office will review it and contact you about completion.",
      );
      setPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to submit your request.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="min-h-screen bg-muted/30 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <a href="/" className="text-xl font-bold tracking-tight text-primary">
          relmm
        </a>
        <section className="rounded-2xl border bg-card p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-destructive/10 p-3 text-destructive">
              <Trash2 className="size-6" />
            </div>
            <h1 className="text-2xl font-bold">Delete your RELMM account</h1>
          </div>
          <p className="text-muted-foreground">
            Request permanent deletion of your account and associated personal data, even if you no
            longer have the mobile app. Employees, customers and company users can use this form.
          </p>
          <div className="rounded-xl border p-4 space-y-2 text-sm">
            <h2 className="font-semibold">What happens to your data?</h2>
            <p>
              Your account access, login credentials, personal profile, photos, preferences,
              notification and device registrations, and personal location history are removed when
              your verified request is processed.
            </p>
            <p>
              Shared case files, signed agreements, payment and employment records, communications
              and security records are reviewed individually. Only information necessary for
              legitimate legal, accounting, contractual or security obligations may be retained;
              other personal data must be removed. The office will identify any retained
              information, the reason and applicable retention period in its response. Provider-held
              copies and backups are included in the review.
            </p>
            <p>Access ends when deletion is completed. The account cannot be restored.</p>
            {retention && (
              <div className="space-y-1 border-t pt-3">
                <h3 className="font-semibold">RELMM retention periods</h3>
                <p className="whitespace-pre-wrap">{retention}</p>
              </div>
            )}
          </div>
          <h2 className="text-lg font-semibold">Submit a deletion request</h2>
          {result ? (
            <div role="status" className="rounded-xl border border-primary/30 bg-primary/5 p-4">
              <ShieldCheck className="mb-2 size-5 text-primary" />
              {result}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <Label htmlFor="delete-identity">
                  {help ? "Registered email address" : "Email or username"}
                </Label>
                <Input
                  className="mt-1.5"
                  id="delete-identity"
                  autoComplete="username"
                  type={help ? "email" : "text"}
                  required
                  maxLength={254}
                  value={identity}
                  onChange={(e) => setIdentity(e.target.value)}
                  disabled={busy}
                />
              </div>
              {!help && (
                <div>
                  <Label htmlFor="delete-password">Current password</Label>
                  <Input
                    className="mt-1.5"
                    id="delete-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                  />
                </div>
              )}
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={confirmed}
                  disabled={busy}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                <span>
                  I own this account and request permanent deletion of my account and associated
                  personal data.
                </span>
              </label>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <Button
                variant="destructive"
                className="w-full"
                disabled={busy || !confirmed || !identity.trim() || (!help && !password)}
              >
                {busy
                  ? "Submitting…"
                  : help
                    ? "Request identity verification"
                    : "Request account deletion"}
              </Button>
              <button
                type="button"
                className="text-sm font-medium text-primary underline underline-offset-4"
                disabled={busy}
                onClick={() => {
                  setHelp(!help);
                  setPassword("");
                  setConfirmed(false);
                  setError("");
                }}
              >
                {help ? "Use my password instead" : "Can't sign in or forgot your password?"}
              </button>
              {help && (
                <p className="text-sm text-muted-foreground">
                  The RELMM office will verify your identity through your registered email. Do not
                  send passwords or identity documents through this form.
                </p>
              )}
            </form>
          )}
        </section>
        <p className="text-xs text-muted-foreground">
          You can also request deletion in the RELMM app: Settings → Delete my account.
        </p>
      </div>
    </main>
  );
}
