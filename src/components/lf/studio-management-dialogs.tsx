import { useCallback, useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { studioBase, type StudioOptions, type StudioSigner } from "@/lib/studio-workspaces";
import { StudioComments, type StudioComment } from "./studio-comments";
import { StudioRecipientDelivery } from "./studio-recipient-delivery";
import {
  defaultDeliveryAvailability,
  deliveryContactError,
  deliveryPayload,
  formattedContactPhone,
  type StudioDeliveryContact,
} from "@/lib/studio-delivery";
export function WorkspacePolicy({
  id,
  close,
  updated,
}: {
  id: string;
  close: () => void;
  updated: () => void;
}) {
  const [policy, setPolicy] = useState<{
      restricted: boolean;
      members: string[];
      retentionDays: number;
      creator?: string;
    } | null>(null),
    [users, setUsers] = useState<StudioOptions["users"]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([
      api<typeof policy>(studioBase + "/workspaces/" + id + "/policy"),
      api<StudioOptions>(studioBase + "/options"),
    ])
      .then(([p, o]) => {
        if (active) {
          setPolicy(p);
          setUsers(o.users.filter((u) => ["owner", "manager", "staff"].includes(u.role)));
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [id]);
  async function save() {
    if (!policy) return;
    setBusy(true);
    setError("");
    try {
      const { restricted, members, retentionDays } = policy;
      await api(studioBase + "/workspaces/" + id + "/policy", {
        method: "PUT",
        body: { restricted, members, retentionDays },
      });
      updated();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save policy.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Workspace access and retention</DialogTitle>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-red-600 text-sm">
            {error}
          </p>
        )}
        {policy ? (
          <div className="space-y-3">
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={policy.restricted}
                onChange={(e) => setPolicy({ ...policy, restricted: e.target.checked })}
              />{" "}
              Restrict this workspace to selected office users
            </label>
            <p className="text-xs text-muted-foreground">
              The owner and workspace creator retain access. Assigned signers retain access to their
              own requests.
            </p>
            {policy.restricted && (
              <div className="max-h-56 overflow-auto space-y-2">
                {users.map((u) => (
                  <label key={u.id} className="flex gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={
                        policy.members.includes(u.id) ||
                        u.id === policy.creator ||
                        u.role === "owner"
                      }
                      disabled={u.id === policy.creator || u.role === "owner"}
                      onChange={(e) =>
                        setPolicy({
                          ...policy,
                          members: e.target.checked
                            ? [...policy.members, u.id]
                            : policy.members.filter((v) => v !== u.id),
                        })
                      }
                    />
                    {u.name} · {u.role}
                  </label>
                ))}
              </div>
            )}
            <label className="grid gap-1 text-sm">
              Automatically archive closed agreements after (days)
              <Input
                type="number"
                min={0}
                max={3650}
                value={policy.retentionDays}
                onChange={(e) => setPolicy({ ...policy, retentionDays: Number(e.target.value) })}
              />
            </label>
            <p className="text-xs text-muted-foreground">
              0 disables automatic archiving. Signed documents and audit records are never deleted.
            </p>
          </div>
        ) : (
          <p>Loading policy…</p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={busy}>
            Close
          </Button>
          <Button disabled={!policy || busy} onClick={() => void save()}>
            Save policy
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export function CorrectRecipient({
  id,
  signer,
  close,
  updated,
}: {
  id: string;
  signer: StudioSigner;
  close: () => void;
  updated: () => void;
}) {
  const [kind, setKind] = useState(signer.userId ? "account" : "email"),
    [name, setName] = useState(signer.name),
    [userId, setUserId] = useState(signer.userId || ""),
    [users, setUsers] = useState<StudioOptions["users"]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const [availability, setAvailability] = useState(defaultDeliveryAvailability);
  const [contact, setContact] = useState<StudioDeliveryContact>({
    email: signer.email || "",
    phone: formattedContactPhone(signer.phone),
    deliveryMethod: signer.deliveryMethod || "email",
    smsConsent: false,
  });
  useEffect(() => {
    let active = true;
    api<StudioOptions>(studioBase + "/options")
      .then((r) => {
        if (active) {
          setUsers(r.users);
          setAvailability(r.delivery || defaultDeliveryAvailability);
        }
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
  }, []);
  const patch = (value: Partial<StudioDeliveryContact>) => setContact((c) => ({ ...c, ...value }));
  const valid =
    !loading && !deliveryContactError(contact, availability) && (kind !== "account" || !!userId);
  async function save() {
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    try {
      await api(studioBase + "/envelopes/" + id + "/signers/" + signer.id, {
        method: "PATCH",
        body: {
          ...(kind === "account" ? { userId } : name.trim() ? { name: name.trim() } : {}),
          ...deliveryPayload(contact),
        },
      });
      updated();
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not correct recipient.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Correct unsigned recipient</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          The old signing links and saved draft will be revoked. Previously recorded signatures are
          not changed. New invitations will be queued using the selected delivery methods.
        </p>
        <fieldset disabled={busy || loading} className="space-y-3">
          <label className="grid gap-1 text-sm">
            Recipient
            <select
              className="rounded-md border bg-background p-2"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setUserId("");
                setName("");
                patch({ email: "", phone: "", smsConsent: false });
              }}
            >
              <option value="email">External recipient</option>
              <option value="account">Company account</option>
            </select>
          </label>
          {kind === "account" ? (
            <label className="grid gap-1 text-sm">
              Select account
              <select
                className="rounded-md border bg-background p-2"
                value={userId}
                onChange={(e) => {
                  setUserId(e.target.value);
                  const u = users.find((u) => u.id === e.target.value);
                  patch({
                    email: u?.email || "",
                    phone: formattedContactPhone(u?.phone),
                    smsConsent: false,
                  });
                }}
              >
                <option value="">Choose account</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} · {u.email}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="grid gap-1 text-sm">
              Name (optional)
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={150} />
            </label>
          )}
          <StudioRecipientDelivery
            contact={contact}
            availability={availability}
            account={kind === "account"}
            onChange={patch}
          />
        </fieldset>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={close}>
            Close
          </Button>
          <Button disabled={busy || !valid} onClick={() => void save()}>
            Correct and resend
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
export function OfficeCommentDialog({
  id,
  signer,
  close,
  readOnly,
}: {
  id: string;
  signer: StudioSigner;
  close: () => void;
  readOnly: boolean;
}) {
  const path = studioBase + "/envelopes/" + id + "/signers/" + signer.id + "/comments";
  const load = useCallback(
    async () => (await api<{ comments: StudioComment[] }>(path)).comments,
    [path],
  );
  const post = useCallback(
    async (message: string) =>
      (await api<{ comments: StudioComment[] }>(path, { method: "POST", body: { message } }))
        .comments,
    [path],
  );
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Conversation with {signer.name}</DialogTitle>
        </DialogHeader>
        <StudioComments load={load} post={post} readOnly={readOnly} />
      </DialogContent>
    </Dialog>
  );
}
