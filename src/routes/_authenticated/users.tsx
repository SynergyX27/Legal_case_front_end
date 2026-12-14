import { PermissionChecklist } from "@/components/lf/permission-checklist";
import { roleProfiles, roleLabel, permissionDefaults } from "@/lib/role-profiles";
import { can } from "@/lib/access";
import { api } from "@/lib/api";
import { ModernSelect } from "@/components/ui/modern-select";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, ShieldCheck, UserPlus } from "lucide-react";
import { PageHeader, Avatar, StatusBadge } from "@/components/lf/ui-bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { OwnerUserForm } from "@/components/lf/user-editor";
import { useMe, useStore } from "@/lib/store";
import type { Role, User } from "@/lib/domain";
export const Route = createFileRoute("/_authenticated/users")({ component: Page });
function Page() {
  const s = useStore(),
    me = useMe();
  const [open, setOpen] = useState(false),
    [defaultRole, setDefaultRole] = useState<Role>("staff"),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [editing, setEditing] = useState<User | null>(null),
    [role, setRole] = useState<Role>("staff"),
    [profile, setProfile] = useState<string | undefined>(),
    [overrides, setOverrides] = useState<Record<string, boolean>>({}),
    [status, setStatus] = useState<User["status"]>("Active"),
    [managerId, setManagerId] = useState(""),
    [password, setPassword] = useState(""),
    [email, setEmail] = useState(""),
    [phone, setPhone] = useState(""),
    [busy, setBusy] = useState(false);
  if (!can(me, "users.manage")) return <PageHeader title="Owner access required" />;
  const rows = s.users.filter(
    (u) =>
      u.role !== "customer" &&
      u.role !== "crew" &&
      (filter === "all" ||
        (u.roleProfile || (u.role === "owner" ? "super_admin" : u.role)) === filter) &&
      [u.name, u.email, u.username].join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  const openCreate = (r: Role) => {
    setDefaultRole(r);
    setOpen(true);
  };
  return (
    <>
      <PageHeader
        title="People & access"
        subtitle="Choose a role preset, then customize permissions. Customer portal accounts remain in Customers."
        actions={
          <>
            <Button onClick={() => openCreate("staff")}>
              <Plus />
              Add user
            </Button>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {roleProfiles.map((p) => (
          <div key={p.id} className="metric-card">
            <p className="metric-label">{p.label}</p>
            <p className="metric-value">
              {
                s.users.filter(
                  (u) => u.role !== "crew" && (u.roleProfile || (u.role === "owner" ? "super_admin" : u.role)) === p.id,
                ).length
              }
            </p>
          </div>
        ))}
      </div>
      <div className="records-toolbar mb-4 flex flex-wrap gap-3">
        <Input
          aria-label="Search people"
          className="sm:max-w-sm"
          placeholder="Search name, username or email…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <ModernSelect
          aria-label="Filter by role"
          className="h-10 rounded-xl border px-3 text-sm"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All roles</option>
          {[...roleProfiles.filter((p) => !p.id.startsWith("crew_")).map((p) => p.id), "staff"].map((r) => (
            <option key={r} value={r}>
              {roleProfiles.find((p) => p.id === r)?.label || r}
            </option>
          ))}
        </ModernSelect>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[800px] text-left text-sm">
          <thead>
            <tr>
              {["Person", "Username", "Role", "Manager / customer", "Status", "Access"].map((h) => (
                <th key={h} className="p-4">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((u) => (
              <tr key={u.id}>
                <td className="p-4">
                  <div className="flex items-center gap-3">
                    <Avatar name={u.name} />
                    <div>
                      {u.name}
                      <p className="mt-1 text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className="p-4 font-mono text-xs">{u.username ?? u.email}</td>
                <td className="p-4">{roleLabel(u)}</td>
                <td className="p-4">
                  {u.role === "staff"
                    ? s.users.find((m) => m.id === u.managerId)?.name || "Needs manager"
                    : s.clients.find((c) => c.id === u.clientId)?.company || "—"}
                </td>
                <td className="p-4">
                  <StatusBadge value={u.status} />
                </td>
                <td className="p-4">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditing(u);
                      setEmail(u.email);
                      setPhone(u.phone ?? "");
                      setRole(u.role);
                      setProfile(u.roleProfile);
                      setOverrides(u.permissionOverrides || {});
                      setStatus(u.status);
                      setPassword("");
                      setManagerId(u.managerId ?? "");
                    }}
                  >
                    <ShieldCheck />
                    Edit details & access
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="p-8 text-center text-sm text-muted-foreground">No matching users.</p>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {defaultRole === "customer" ? "Add customer & login" : "Add user"}
            </DialogTitle>
          </DialogHeader>
          <OwnerUserForm defaultRole={defaultRole} onSaved={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
      <Dialog open={!!editing} onOpenChange={(value) => !value && setEditing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Edit details & access · {editing?.name}</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editing) return;
              setBusy(true);
              try {
                const error = await s.updateUserAccess(editing.id, {
                  role,
                  roleProfile: profile,
                  permissions: profile === "super_admin" ? {} : overrides,
                  email,
                  phone,
                  status,
                  password: password || undefined,
                  managerId: role === "staff" ? managerId : undefined,
                  updatedAt: editing.updatedAt,
                });
                if (error) toast.error(error);
                else {
                  toast.success("User details updated");
                  setEditing(null);
                }
              } catch {
                toast.error("Could not update access");
              } finally {
                setBusy(false);
              }
            }}
          >
            <p className="text-xs text-muted-foreground">
              Username: {editing?.username ?? editing?.email}
            </p>
            <div className="space-y-2">
              <Label htmlFor="user-email">Email address</Label>
              <Input
                id="user-email"
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="user-phone">Phone number</Label>
              <Input
                id="user-phone"
                type="tel"
                maxLength={250}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Email is used for sign-in and account notifications. A sole customer login also
                updates the customer contact.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="access-role">Role</Label>
              <ModernSelect
                id="access-role"
                disabled={editing?.role === "customer" || editing?.id === me?.id}
                value={profile || "legacy:" + role}
                onChange={(e) => {
                  const p = roleProfiles.find((p) => p.id === e.target.value);
                  if (p) {
                    setRole(p.baseRole);
                    setProfile(p.id);
                    setOverrides({});
                  }
                }}
                className="h-10 w-full rounded-xl border px-3 text-sm"
              >
                {!profile && (
                  <option value={"legacy:" + role}>{roleLabel({ role })} (existing)</option>
                )}
                {profile?.startsWith("crew_") && <option value={profile}>{roleLabel({ role, roleProfile: profile } as User)} (existing)</option>}
                {roleProfiles
                  .filter((p) => !p.id.startsWith("crew_") && (me?.roleProfile !== "admin" || p.baseRole !== "owner"))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
              </ModernSelect>
            </div>
            <div className="space-y-2">
              <Label htmlFor="access-status">Status</Label>
              <ModernSelect
                id="access-status"
                disabled={editing?.id === me?.id}
                value={status}
                onChange={(e) => setStatus(e.target.value as User["status"])}
                className="h-10 w-full rounded-xl border px-3 text-sm"
              >
                <option>Active</option>
                <option>Inactive</option>
              </ModernSelect>
            </div>
            {role === "staff" && (
              <div className="space-y-2">
                <Label htmlFor="access-manager">Responsible manager</Label>
                <ModernSelect
                  id="access-manager"
                  required
                  value={managerId}
                  onChange={(e) => setManagerId(e.target.value)}
                  className="h-10 w-full rounded-xl border bg-card px-3 text-sm"
                >
                  <option value="">Select a manager</option>
                  {s.users
                    .filter((u) => u.role === "manager" && u.status === "Active")
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                </ModernSelect>
                <p className="text-xs text-muted-foreground">
                  Changing the manager also moves this staff member’s existing cases to that
                  manager.
                </p>
              </div>
            )}
            {!(role === "owner" && (!profile || profile === "super_admin")) &&
              editing?.id !== me?.id && (
                <PermissionChecklist
                  baseRole={role}
                  defaults={permissionDefaults(profile, s.rolePermissions, role)}
                  overrides={overrides}
                  onChange={setOverrides}
                  ceiling={me?.roleProfile === "admin"}
                />
              )}
            <div className="space-y-2">
              <Label htmlFor="access-password">Set new password (optional)</Label>
              <Input
                id="access-password"
                type="password"
                minLength={10}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Leave blank to keep the existing password.
              </p>
            </div>
            {editing && editing.id !== me?.id && (
              <div className="rounded-xl border border-destructive/30 p-3">
                <p className="mb-3 text-xs text-muted-foreground">
                  Delete this login only after its cases have been reassigned or removed. Managers
                  must also have no assigned staff. Historical records and the customer company are
                  retained.
                </p>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        `Delete ${editing.name}'s login? They will lose access on every device. Historical records are retained.`,
                      )
                    )
                      return;
                    setBusy(true);
                    try {
                      await api(`/users/${editing.id}`, {
                        method: "DELETE",
                        body: { updatedAt: editing.updatedAt },
                      });
                      await s.refresh();
                      setEditing(null);
                      toast.success("User deleted");
                    } catch (error) {
                      toast.error((error as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Delete user
                </Button>
              </div>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save changes"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
