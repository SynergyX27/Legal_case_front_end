import { permissionActions, eligiblePermission } from "@/lib/role-profiles";
const categories: [string, (key: string) => boolean][] = [
  ["Case files", k => k.startsWith("cases.") || k === "team.assign"],
  ["Employee onboarding", k => k.startsWith("employee.") || k.startsWith("onboarding.")],
  ["Crew performance", k => k.startsWith("ppi.") || k.startsWith("kpi.")],
  ["Task Board", k => k.startsWith("taskboard.") || k.startsWith("crew.") || k.startsWith("attendance.")],
  ["File Manager", k => k.startsWith("files.")],
  ["Document Studio", k => k.startsWith("document_studio.")],
  ["Invoicing & payments", k => k.startsWith("invoices.") || k.startsWith("payments.")],
  ["Communication", k => k.startsWith("email.") || k.startsWith("chat.")],
  ["Content moderation", k => k.startsWith("moderation.")],
  ["Calendar & reports", k => k.startsWith("calendar.") || k.startsWith("reports.")],
  ["Administration", () => true],
];
export function PermissionChecklist({
  defaults,
  overrides,
  onChange,
  disabled = false,
  ceiling = false,
  baseRole,
}: {
  defaults: Record<string, boolean>;
  overrides: Record<string, boolean>;
  onChange: (v: Record<string, boolean>) => void;
  disabled?: boolean;
  ceiling?: boolean;
  baseRole?: string;
}) {
  return (
    <fieldset disabled={disabled} className="space-y-3">
      <legend className="mb-2 text-sm font-semibold">Permissions</legend>
      <p className="text-xs text-muted-foreground">
        Checked permissions are allowed within the person's case access. Uncheck to remove access.
        Individual exceptions take priority over role defaults.
      </p>
      {categories.map(([category], index) => {
        const entries = permissionActions.filter(([key]) => categories.findIndex(([, matches]) => matches(key)) === index);
        return entries.length > 0 && <section key={category} className="space-y-2 rounded-xl border p-3">
          <h3 className="font-semibold text-sm">{category}</h3>
          {category === "Content moderation" && <p className="text-xs text-muted-foreground">Grants access to confidential reports across the company, including reported messages and reporter identity. Only grant this to trusted reviewers.</p>}
          {category === "Document Studio" && <p className="text-xs text-muted-foreground">Grant access to every studio workspace, saved document and signing request. Only grant this to trusted company staff.</p>}
          {category === "Task Board" && <p className="text-xs text-muted-foreground">Assigned services follows case manager ownership and direct assignments. Enable all cases to include other managers’ services.</p>}
          <div className="grid gap-2 sm:grid-cols-2">
        {entries.map(([key, label]) => (
          <label key={key} className="flex gap-2 items-start rounded-lg border p-3 text-xs">
            <input
              type="checkbox"
              className="mt-0.5 accent-primary"
              checked={overrides[key] ?? defaults[key] ?? false}
              disabled={
                disabled || !eligiblePermission(baseRole, key) || (ceiling && !defaults[key])
              }
              onChange={(e) => {
                const next = { ...overrides };
                if (e.target.checked === !!defaults[key]) delete next[key];
                else next[key] = e.target.checked;
                onChange(next);
              }}
            />
            <span>
              {key === "taskboard.view" ? "View assigned services" : key === "taskboard.view_all" ? "View services from all cases" : label}
              {overrides[key] !== undefined && (
                <span className="block text-muted-foreground">Personal exception</span>
              )}
            </span>
          </label>
        ))}
          </div>
        </section>;
      })}
      <button
        type="button"
        className="text-xs text-primary underline"
        disabled={disabled}
        onClick={() => onChange({})}
      >
        Reset to role defaults
      </button>
    </fieldset>
  );
}
