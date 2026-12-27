import { StudioDialogContent } from "./studio-dialog-content";
import { useEffect, useRef, useState } from "react";
import { Dialog, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ArrowDown,
  ArrowUp,
  ArrowRight,
  ArrowLeft,
  Plus,
  Trash2,
  Users,
  Save,
  Mail,
  FileSignature,
  BriefcaseBusiness,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Send,
  Clock,
  AlertCircle,
  ChevronDown,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  studioBase,
  defaultStudioSettings,
  customField,
  type StudioFieldRules,
  type StudioFieldRule,
  type StudioOptions,
  type StudioField,
  type StudioSettings,
  type StudioTemplateDetail,
} from "@/lib/studio-workspaces";
import { StudioFieldProperties } from "./studio-field-properties";
import {
  cleanFieldRule,
  defaultFieldRule,
  fieldRuleError,
  fieldSources,
} from "@/lib/studio-field-rules";
import { fieldKindLabel } from "@/lib/pdf-studio";
import "./send-signing-dialog.css";
import { StudioRecipientDelivery } from "./studio-recipient-delivery";
import {
  defaultDeliveryAvailability,
  deliveryContactError,
  deliveryLabel,
  deliveryPayload,
  formattedContactPhone,
  normalizeUSPhone,
  usesEmail,
  usesSms,
  type StudioDeliveryContact,
  type StudioDeliveryMethod,
} from "@/lib/studio-delivery";
const sections = [
  { id: "agreement", label: "Agreement", icon: BriefcaseBusiness },
  { id: "signers", label: "Signers", icon: Users },
  { id: "fields", label: "Signing fields", icon: FileSignature },
  { id: "delivery", label: "Delivery settings", icon: Mail },
  { id: "review", label: "Review & send", icon: ClipboardCheck },
] as const;
type Section = (typeof sections)[number]["id"];
type Recipient = StudioDeliveryContact & {
  key: string;
  type: "account" | "email";
  userId: string;
  email: string;
  name: string;
  role: string;
};
const newRecipient = (role = "", deliveryMethod: StudioDeliveryMethod = "email"): Recipient => ({
  key: crypto.randomUUID(),
  type: "account",
  userId: "",
  email: "",
  phone: "",
  deliveryMethod,
  smsConsent: false,
  name: "",
  role,
});
const roleName = (r: string) =>
  ({ owner: "Owner", manager: "Manager", staff: "Staff", crew: "Crew" })[r] || r;
type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  prepare: (rules?: StudioFieldRules) => Promise<File>;
  hasSignature: boolean;
  workspaceId: string;
  signatureFields: StudioField[];
  onSent?: (rules?: StudioFieldRules) => void;
  template?: StudioTemplateDetail;
  editTemplate?: boolean;
};
export function SendSigningDialog({
  open,
  onClose,
  title,
  prepare,
  hasSignature,
  workspaceId,
  signatureFields,
  onSent,
  template,
  editTemplate = false,
}: Props) {
  const [section, setSection] = useState<Section>("agreement");
  const [expandedFields, setExpandedFields] = useState<Record<string, boolean>>({});
  const panelRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const navigate = (next: Section) => {
    setSection(next);
  };
  useEffect(() => {
    if (open) {
      panelRef.current?.scrollTo?.({ top: 0 });
      headingRef.current?.focus({ preventScroll: true });
      navRef.current
        ?.querySelector("[aria-current=step]")
        ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
  }, [section, open]);
  const [availability, setAvailability] = useState(defaultDeliveryAvailability);
  const [clients, setClients] = useState<StudioOptions["clients"]>([]);
  const [recipients, setRecipients] = useState<Recipient[]>(() => [newRecipient("Signer 1")]);
  const [rules, setRules] = useState<StudioFieldRules>({});
  const [templateTitle, setTemplateTitle] = useState(title);
  const [replacementPdf, setReplacementPdf] = useState<File | null>(null);
  const [scheduledAt, setScheduledAt] = useState("");
  const [assignment, setAssignment] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState<StudioSettings>(defaultStudioSettings),
    [users, setUsers] = useState<StudioOptions["users"]>([]);
  const [cases, setCases] = useState<(StudioOptions["cases"][number] & { clientName?: string })[]>(
    [],
  );
  const [caseId, setCaseId] = useState(""),
    [caseSearch, setCaseSearch] = useState("");
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false),
    [notice, setNotice] = useState(""),
    [sent, setSent] = useState(false);
  const [templateName, setTemplateName] = useState(""),
    [savingTemplate, setSavingTemplate] = useState(false),
    [templateSaved, setTemplateSaved] = useState(false),
    [error, setError] = useState(false);
  const fields = Array.from(new Map(signatureFields.map((f) => [f.name, f])).values());
  useEffect(() => {
    if (!open) return;
    let current = true;
    setSection("agreement");
    setExpandedFields({});
    const roles = template?.roles || [{ name: "Signer 1", fields: [] }];
    const people = roles.map((r) => newRecipient(r.name));
    setRecipients(people);
    setAssignment(
      Object.fromEntries(roles.flatMap((r, i) => r.fields.map((f) => [f, people[i].key]))),
    );
    setSettings({ ...defaultStudioSettings, ...template?.settings });
    setSent(false);
    setNotice("");
    setError(false);
    setLoading(true);
    setTemplateTitle(title);
    setReplacementPdf(null);
    setTemplateName(editTemplate ? template?.name || "" : "");
    setSavingTemplate(editTemplate);
    setRules({
      ...Object.fromEntries(
        signatureFields
          .filter((f) => customField(f.kind))
          .map((f) => [f.name, f.rule || defaultFieldRule(f.kind)]),
      ),
      ...(template?.settings.fieldRules || {}),
      ...(template?.fieldRules || {}),
    });
    setScheduledAt("");
    setTemplateSaved(false);
    setCaseId("");
    setCaseSearch("");
    setCases([]);
    setUsers([]);
    setClients([]);
    setAvailability(defaultDeliveryAvailability);
    api<StudioOptions>(studioBase + "/options")
      .then((r) => {
        if (current) {
          setUsers(r.users);
          setClients(r.clients);
          const available = r.delivery || defaultDeliveryAvailability;
          setAvailability(available);
          if (!available.email && available.sms)
            setRecipients((old) => old.map((person) => ({ ...person, deliveryMethod: "sms" })));
          const clients = new Map(r.clients.map((c) => [c.id, c.name]));
          setCases(r.cases.map((c) => ({ ...c, clientName: clients.get(c.clientId) })));
        }
      })
      .catch((e) => {
        if (current) {
          setNotice(e.message);
          setError(true);
        }
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [open, template, editTemplate]);
  const selectedCase = cases.find((c) => c.id === caseId);
  const linkedClient = clients.find((c) => c.id === selectedCase?.clientId);
  const caseMatches = cases.filter(
    (c) =>
      c.id !== caseId &&
      [c.number, c.clientName].some((v) =>
        v?.toLowerCase().includes(caseSearch.trim().toLowerCase()),
      ),
  );
  const visibleCases = [...(selectedCase ? [selectedCase] : []), ...caseMatches].slice(0, 200);
  const assigned = (f: StudioField) =>
    assignment[f.name] || (recipients.length === 1 ? recipients[0].key : "");
  const patch = (v: Partial<StudioSettings>) => {
    setSettings((s) => ({ ...s, ...v }));
    setTemplateSaved(false);
  };
  function update(k: string, v: Partial<Recipient>) {
    setRecipients((prev) => prev.map((r) => (r.key === k ? { ...r, ...v } : r)));
    if (v.role !== undefined) setTemplateSaved(false);
  }
  function move(i: number, offset: number) {
    setRecipients((old) => {
      const next = [...old];
      [next[i], next[i + offset]] = [next[i + offset], next[i]];
      return next;
    });
    setTemplateSaved(false);
  }
  const fieldsValid =
    hasSignature &&
    fields.length > 0 &&
    fields.every((f) => recipients.some((r) => r.key === assigned(f))) &&
    recipients.every((r) =>
      fields.some((f) => assigned(f) === r.key && (f.kind ?? "signature") === "signature"),
    );
  const ruleFor = (f: StudioField): StudioFieldRule =>
    rules[f.name] || f.rule || defaultFieldRule(f.kind);
  const updateRule = (f: StudioField, v: StudioFieldRule) => {
    setRules((old) => ({ ...old, [f.name]: v }));
    setTemplateSaved(false);
  };
  const rulesValid = fields
    .filter((f) => customField(f.kind))
    .every((f) => !fieldRuleError(f.kind, ruleFor(f)));
  const fieldRules = Object.fromEntries(
    fields
      .filter((f) => customField(f.kind))
      .map((f) => [f.name, cleanFieldRule(f.kind, ruleFor(f))]),
  );
  const warningDays = settings.expirationWarningDays || 0;
  const deliveryValid =
    Number.isInteger(settings.expirationDays) &&
    settings.expirationDays >= 1 &&
    settings.expirationDays <= 90 &&
    Number.isInteger(settings.reminderDays) &&
    settings.reminderDays >= 0 &&
    settings.reminderDays <= 30 &&
    Number.isInteger(warningDays) &&
    warningDays >= 0 &&
    warningDays <= 30 &&
    (!warningDays || warningDays < settings.expirationDays);
  const settingsValid = rulesValid && deliveryValid;
  const scheduleValid = !scheduledAt || new Date(scheduledAt).getTime() > Date.now();
  const recipientIssue = (r: Recipient) =>
    r.type === "account" && !r.userId
      ? "Select a company user."
      : deliveryContactError(r, availability);
  const recipientValid = (r: Recipient) => !recipientIssue(r);
  const contactEmails = recipients.map((r) => r.email.trim().toLowerCase()).filter(Boolean),
    contactPhones = recipients
      .filter((r) => usesSms(r.deliveryMethod))
      .map((r) => normalizeUSPhone(r.phone))
      .filter(Boolean);
  const duplicateContacts =
    new Set(contactEmails).size !== contactEmails.length ||
    new Set(contactPhones).size !== contactPhones.length;
  const signersValid =
    recipients.length > 0 && recipients.every(recipientValid) && !duplicateContacts;
  const agreementValid = !caseId || !!selectedCase;
  const valid =
    !editTemplate &&
    !loading &&
    scheduleValid &&
    agreementValid &&
    fieldsValid &&
    settingsValid &&
    signersValid;
  const rolesValid =
    recipients.every((r) => r.role.trim()) &&
    new Set(recipients.map((r) => r.role.trim().toLowerCase())).size === recipients.length;
  const titleFor = (r: Recipient, i: number) => r.role.trim() || "Signer " + (i + 1);
  const identityFor = (r: Recipient) =>
    r.type === "account"
      ? users.find((u) => u.id === r.userId)?.name || "No account selected"
      : r.name.trim() ||
        (usesEmail(r.deliveryMethod)
          ? r.email.trim()
          : normalizeUSPhone(r.phone) || r.phone.trim()) ||
        "No contact entered";
  const signerCount = recipients.filter(recipientValid).length;
  const assignedCount = fields.filter((f) => recipients.some((r) => r.key === assigned(f))).length;
  const incompleteRules = fields.filter(
    (f) => customField(f.kind) && !!fieldRuleError(f.kind, ruleFor(f)),
  ).length;
  const fieldIssues: string[] = [];
  if (!hasSignature || !fields.length) fieldIssues.push("Place signature fields on the document.");
  else {
    if (assignedCount !== fields.length) fieldIssues.push("Assign every field to a signer.");
    if (
      recipients.some(
        (r) =>
          !fields.some((f) => assigned(f) === r.key && (f.kind ?? "signature") === "signature"),
      )
    )
      fieldIssues.push("Each signer needs a signature field.");
  }
  if (incompleteRules)
    fieldIssues.push(
      "Finish configuring " + incompleteRules + " field" + (incompleteRules === 1 ? "" : "s") + ".",
    );
  const deliveryIssues: string[] = [];
  if (!deliveryValid)
    deliveryIssues.push(
      "Check reminder and expiration values. The expiration warning must be before the deadline.",
    );
  if (!editTemplate && !scheduleValid)
    deliveryIssues.push("Choose a future sending time or clear the scheduled date.");
  const blockers: { section: Section; message: string }[] = [
    ...(!editTemplate && !agreementValid
      ? [
          {
            section: "agreement" as const,
            message: "Choose an accessible related case or leave it standalone.",
          },
        ]
      : []),
    ...(editTemplate && !templateTitle.trim()
      ? [{ section: "agreement" as const, message: "Enter an agreement title." }]
      : []),
    ...(!editTemplate && !signersValid
      ? [
          {
            section: "signers" as const,
            message: duplicateContacts
              ? "Use distinct email addresses and SMS numbers for each signer."
              : "Check each signer’s account, selected delivery contact and SMS consent.",
          },
        ]
      : []),
    ...(editTemplate && !rolesValid
      ? [{ section: "signers" as const, message: "Enter a unique role label for every signer." }]
      : []),
    ...fieldIssues.map((message) => ({ section: "fields" as const, message })),
    ...deliveryIssues.map((message) => ({ section: "delivery" as const, message })),
  ];
  const sectionReady: Record<Section, boolean> = {
    agreement: editTemplate ? !!templateTitle.trim() : agreementValid,
    signers: editTemplate ? rolesValid : signersValid,
    fields: fieldsValid && rulesValid,
    delivery: deliveryIssues.length === 0,
    review: sent || (templateSaved && editTemplate),
  };
  const sectionDetail: Record<Section, string> = {
    agreement: editTemplate ? "Document title" : selectedCase?.number || "Standalone agreement",
    signers: editTemplate
      ? recipients.length + " role(s)"
      : signerCount + " of " + recipients.length + " ready",
    fields: assignedCount + " of " + fields.length + " assigned",
    delivery: scheduledAt ? "Scheduled delivery" : "Email & reminders",
    review: "Confirm and " + (editTemplate ? "save" : "send"),
  };
  const currentIndex = sections.findIndex((t) => t.id === section);
  const currentTitle =
    section === "review" && editTemplate ? "Review template" : sections[currentIndex].label;
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (section !== "review" || busy || sent) return;
    if (scheduledAt && !(new Date(scheduledAt).getTime() > Date.now())) {
      setError(true);
      setNotice("The scheduled time has passed. Choose a new time or send immediately.");
      navigate("delivery");
      return;
    }
    if (!valid) return;
    setBusy(true);
    setNotice("");
    setError(false);
    try {
      const file = await prepare(fieldRules);
      const form = new FormData();
      form.append("file", file);
      form.append(
        "request",
        JSON.stringify({
          workspaceId,
          title: title.trim(),
          caseId: caseId || null,
          ...settings,
          fieldRules,
          ...(scheduledAt ? { scheduledAt: new Date(scheduledAt).toISOString() } : {}),
          signers: recipients.map((r) => ({
            ...(r.type === "account"
              ? { userId: r.userId }
              : { ...(r.name.trim() ? { name: r.name.trim() } : {}) }),
            ...deliveryPayload(r),
            fields: fields.filter((f) => assigned(f) === r.key).map((f) => f.name),
          })),
        }),
      );
      const result = await api<{ id: string; sent: number; failed: number; scheduled?: boolean }>(
        studioBase + "/send",
        { method: "POST", body: form },
      );
      setSent(true);
      onSent?.(fieldRules);
      if (result.scheduled) {
        setNotice("Agreement scheduled for sending.");
        return;
      }
      setNotice(
        `Request saved. ${result.sent} recipient(s) accepted by selected delivery service(s).${result.failed ? ` ${result.failed} recipient(s) have a failed delivery channel; open the workspace for details.` : " All invitations accepted for delivery."}`,
      );
    } catch (e) {
      setNotice(
        e instanceof Error
          ? e.message
          : "Could not send request. Check the workspace before retrying.",
      );
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  async function saveTemplate() {
    if (
      !fieldsValid ||
      !rolesValid ||
      !settingsValid ||
      !templateName.trim() ||
      !templateTitle.trim() ||
      busy ||
      templateSaved
    )
      return;
    setBusy(true);
    setError(false);
    setNotice("");
    try {
      const form = new FormData();
      form.append("file", replacementPdf || (await prepare(fieldRules)));
      form.append(
        "request",
        JSON.stringify({
          name: templateName.trim(),
          title: templateTitle.trim(),
          ...settings,
          fieldRules,
          roles: recipients.map((r) => ({
            name: r.role.trim(),
            fields: fields.filter((f) => assigned(f) === r.key).map((f) => f.name),
          })),
        }),
      );
      await api(studioBase + "/templates" + (editTemplate ? "/" + template!.id : ""), {
        method: editTemplate ? "PUT" : "POST",
        body: form,
      });
      setTemplateSaved(true);
      setNotice("Template saved to the company library. No invitations were sent.");
      onSent?.(fieldRules);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not save template.");
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <StudioDialogContent className="studio-send-setup">
        <header className="studio-setup-header">
          <span className="studio-setup-document-icon">
            <FileText size={23} />
          </span>
          <div className="min-w-0">
            <DialogTitle className="text-lg">
              {editTemplate
                ? "Edit signing template"
                : template
                  ? "Send from template"
                  : "Send for signatures"}
            </DialogTitle>
            <p
              className="text-sm text-muted-foreground truncate"
              title={editTemplate ? templateTitle : title}
            >
              {editTemplate ? templateTitle : title}
            </p>
          </div>
        </header>
        <form onSubmit={(e) => void send(e)} className="studio-setup-form" noValidate>
          <div className="studio-setup-body">
            <nav ref={navRef} aria-label="Signing setup sections" className="studio-setup-nav">
              <div className="studio-setup-nav-heading">Agreement setup</div>
              {sections.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  disabled={busy || sent}
                  aria-current={section === id ? "step" : undefined}
                  className={"studio-setup-nav-item" + (section === id ? " is-current" : "")}
                  onClick={() => navigate(id)}
                >
                  <Icon size={19} />
                  <span className="studio-setup-nav-text">
                    <strong>{id === "review" && editTemplate ? "Review template" : label}</strong>
                    <small>{sectionDetail[id]}</small>
                  </span>
                  {id !== "review" &&
                    (sectionReady[id] ? (
                      <CheckCircle2 className="studio-setup-check" size={16} aria-label="Ready" />
                    ) : (
                      <span className="studio-setup-incomplete" aria-label="Needs attention" />
                    ))}
                </button>
              ))}
              <div className="studio-setup-nav-note">
                <CheckCircle2 size={16} />
                <span>Return to any section before sending. Your choices stay in this window.</span>
              </div>
            </nav>
            <div className="studio-setup-panel" ref={panelRef}>
              {sent ? (
                <div className="studio-setup-success">
                  <span className="studio-setup-success-icon">
                    <CheckCircle2 size={32} />
                  </span>
                  <h2 className="text-xl font-semibold">
                    {scheduledAt ? "Agreement scheduled" : "Agreement created"}
                  </h2>
                  <p role="status" className="text-sm text-muted-foreground">
                    {notice}
                  </p>
                </div>
              ) : (
                <>
                  <div className="studio-setup-section-heading">
                    <h2
                      ref={headingRef}
                      tabIndex={-1}
                      className="text-xl font-semibold outline-none"
                    >
                      {currentTitle}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {
                        {
                          agreement: editTemplate
                            ? "Manage the document used by this reusable template."
                            : "Choose whether this agreement belongs to an existing case or stands on its own.",
                          signers: editTemplate
                            ? "Define the roles that will be filled in when this template is used."
                            : "Select who needs to sign and whether they must sign in sequence.",
                          fields:
                            "Assign each field to a signer. Edit field properties only when needed.",
                          delivery:
                            "Customize invitation emails, deadlines and reminders. Signing links follow each recipient’s selected delivery method.",
                          review: editTemplate
                            ? "Verify the roles, fields and settings before saving."
                            : "Review the details before you send invitations.",
                        }[section]
                      }
                    </p>
                  </div>
                  {section === "agreement" && (
                    <>
                      <div className="studio-setup-doc-summary">
                        <FileText size={24} />
                        <div className="min-w-0">
                          <p className="text-xs text-muted-foreground">Document</p>
                          <p className="font-medium break-words">
                            {editTemplate ? templateTitle : title}
                          </p>
                          {template && (
                            <p className="text-xs text-muted-foreground mt-1">
                              Template: {template.name}
                            </p>
                          )}
                        </div>
                      </div>
                      {editTemplate && (
                        <fieldset disabled={busy || sent} className="space-y-4">
                          <label className="grid gap-1 text-sm">
                            Agreement title
                            <Input
                              value={templateTitle}
                              maxLength={150}
                              onChange={(e) => {
                                setTemplateTitle(e.target.value);
                                setTemplateSaved(false);
                              }}
                            />
                          </label>
                          <label className="grid gap-1 text-sm">
                            Replace template PDF (optional)
                            <Input
                              type="file"
                              key={replacementPdf ? "replacement-selected" : "no-replacement"}
                              accept="application/pdf"
                              onChange={(e) => {
                                setReplacementPdf(e.target.files?.[0] || null);
                                setTemplateSaved(false);
                              }}
                            />
                          </label>
                          {replacementPdf && (
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-medium break-all">
                                Selected: {replacementPdf.name}
                              </p>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setReplacementPdf(null);
                                  setTemplateSaved(false);
                                }}
                              >
                                Keep existing PDF
                              </Button>
                            </div>
                          )}
                          <p className="text-xs text-muted-foreground">
                            Replacement PDF must preserve the same assigned signing field names and
                            types.
                          </p>
                        </fieldset>
                      )}
                      {!editTemplate && (
                        <fieldset
                          disabled={busy || sent || loading}
                          className="space-y-3 rounded-xl border p-4"
                        >
                          <h3 className="font-semibold">Link to a case</h3>
                          <label className="grid gap-1 text-sm font-medium">
                            Find case
                            <Input
                              placeholder="Search case number or client"
                              value={caseSearch}
                              onChange={(e) => setCaseSearch(e.target.value)}
                            />
                          </label>
                          <label className="grid gap-1 text-sm font-medium">
                            Related case (optional)
                            <select
                              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                              value={caseId}
                              onChange={(e) => setCaseId(e.target.value)}
                            >
                              <option value="">
                                {loading ? "Loading cases…" : "No case (standalone agreement)"}
                              </option>
                              {visibleCases.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.number}
                                  {c.clientName ? " · " + c.clientName : ""}
                                </option>
                              ))}
                            </select>
                          </label>
                          {caseSearch.trim() && !caseMatches.length && !selectedCase && (
                            <p className="text-xs text-muted-foreground">
                              No matching accessible cases.
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {caseId
                              ? "The completed agreement will be filed in this case’s Agreements folder."
                              : "Standalone agreements will not be linked to a case."}{" "}
                            Assigned users can access the final agreement from their profiles.
                          </p>
                        </fieldset>
                      )}
                    </>
                  )}
                  {section === "signers" && (
                    <>
                      {" "}
                      <fieldset disabled={busy || sent} className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-semibold">
                            {editTemplate ? "Signer roles" : "Recipients"}{" "}
                            <span className="ml-1 text-xs font-normal text-muted-foreground">
                              ({recipients.length})
                            </span>
                          </h3>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={recipients.length >= 10 || loading}
                            onClick={() => {
                              setRecipients((old) => {
                                let n = old.length + 1;
                                while (
                                  old.some((r) => r.role.trim().toLowerCase() === "signer " + n)
                                )
                                  n++;
                                return [
                                  ...old,
                                  newRecipient(
                                    "Signer " + n,
                                    !availability.email && availability.sms ? "sms" : "email",
                                  ),
                                ];
                              });
                              setTemplateSaved(false);
                            }}
                          >
                            <Plus size={16} /> Add signer
                          </Button>
                        </div>
                        <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
                          <input
                            type="checkbox"
                            className="mt-1 accent-primary"
                            checked={settings.ordered}
                            onChange={(e) => patch({ ordered: e.target.checked })}
                          />
                          <span>
                            <strong>Sign in order</strong>
                            <span className="block text-muted-foreground">
                              All links are sent using each recipient’s selected delivery method
                              when the agreement is sent. Each signer must wait for the previous
                              signer to finish. Uncheck for simultaneous signing.
                            </span>
                          </span>
                        </label>
                        {duplicateContacts && (
                          <p role="alert" className="studio-setup-issue">
                            Each signer must have a different email address and SMS number.
                          </p>
                        )}
                        {recipients.map((r, i) => (
                          <div key={r.key} className="rounded-xl border p-3 space-y-3">
                            <div className="flex items-center gap-2">
                              <span className="grid size-7 place-items-center rounded-full bg-primary/10 font-semibold text-primary">
                                {i + 1}
                              </span>
                              <div className="min-w-0">
                                <strong className="text-sm break-words">{titleFor(r, i)}</strong>
                                {!editTemplate && (
                                  <p className="text-xs text-muted-foreground break-all">
                                    {recipientValid(r) ? identityFor(r) : "Choose a recipient"}
                                  </p>
                                )}
                              </div>
                              <div className="ml-auto flex gap-1">
                                {settings.ordered && (
                                  <>
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      aria-label="Move signer up"
                                      disabled={!i}
                                      onClick={() => move(i, -1)}
                                    >
                                      <ArrowUp size={16} />
                                    </Button>
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      aria-label="Move signer down"
                                      disabled={i === recipients.length - 1}
                                      onClick={() => move(i, 1)}
                                    >
                                      <ArrowDown size={16} />
                                    </Button>
                                  </>
                                )}
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  aria-label="Remove signer"
                                  disabled={recipients.length === 1}
                                  onClick={() => {
                                    setRecipients((old) => old.filter((v) => v.key !== r.key));
                                    setAssignment((old) =>
                                      Object.fromEntries(
                                        Object.entries(old).filter(([, k]) => k !== r.key),
                                      ),
                                    );
                                    setTemplateSaved(false);
                                  }}
                                >
                                  <Trash2 size={16} />
                                </Button>
                              </div>
                            </div>
                            {!editTemplate && (
                              <div className="grid gap-3 sm:grid-cols-[155px_minmax(0,1fr)]">
                                <label className="grid gap-1 text-xs font-medium">
                                  Recipient type
                                  <select
                                    className="h-10 rounded-md border bg-background px-3"
                                    value={r.type}
                                    onChange={(e) =>
                                      update(r.key, {
                                        type: e.target.value as Recipient["type"],
                                        userId: "",
                                        name: "",
                                        email: "",
                                        phone: "",
                                        smsConsent: false,
                                      })
                                    }
                                  >
                                    <option value="account">Company user</option>
                                    <option value="email">External recipient</option>
                                  </select>
                                </label>
                                {r.type === "account" ? (
                                  <label className="grid gap-1 text-xs font-medium">
                                    Select account
                                    <select
                                      className="h-10 min-w-0 w-full rounded-md border bg-background px-3"
                                      value={r.userId}
                                      onChange={(e) => {
                                        const u = users.find((u) => u.id === e.target.value);
                                        update(r.key, {
                                          userId: e.target.value,
                                          email: u?.email || "",
                                          phone: formattedContactPhone(u?.phone),
                                          smsConsent: false,
                                        });
                                      }}
                                    >
                                      <option value="">
                                        {loading ? "Loading accounts…" : "Choose a company user"}
                                      </option>
                                      {users
                                        .filter(
                                          (u) =>
                                            !recipients.some(
                                              (other) =>
                                                other.key !== r.key &&
                                                other.type === "account" &&
                                                other.userId === u.id,
                                            ),
                                        )
                                        .map((u) => (
                                          <option value={u.id} key={u.id}>
                                            {roleName(u.role)} · {u.name} · {u.email}
                                          </option>
                                        ))}
                                    </select>
                                  </label>
                                ) : (
                                  <div className="space-y-2">
                                    <label className="grid gap-1 text-xs font-medium">
                                      Name (optional)
                                      <Input
                                        value={r.name}
                                        onChange={(e) => update(r.key, { name: e.target.value })}
                                        maxLength={120}
                                      />
                                    </label>
                                    {linkedClient && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                          update(r.key, {
                                            name: linkedClient.name,
                                            email: linkedClient.email || "",
                                            phone: formattedContactPhone(linkedClient.phone),
                                            smsConsent: false,
                                          })
                                        }
                                      >
                                        Use linked client contact
                                      </Button>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                            {!editTemplate && (
                              <StudioRecipientDelivery
                                contact={r}
                                availability={availability}
                                account={r.type === "account"}
                                onChange={(value) => update(r.key, value)}
                              />
                            )}
                            <label className="grid gap-1 text-xs font-medium">
                              Role label (for templates)
                              <Input
                                value={r.role}
                                maxLength={150}
                                onChange={(e) => update(r.key, { role: e.target.value })}
                                placeholder="e.g. Company owner"
                              />
                            </label>
                          </div>
                        ))}
                      </fieldset>
                    </>
                  )}
                  {section === "fields" && (
                    <fieldset disabled={busy || sent} className="space-y-3">
                      <div className="studio-setup-field-summary">
                        <span>
                          <strong>
                            {assignedCount} / {fields.length}
                          </strong>{" "}
                          fields assigned
                        </span>
                        <span>{recipients.length} signer(s)</span>
                      </div>
                      {fieldIssues.map((issue) => (
                        <p key={issue} role="alert" className="studio-setup-issue">
                          <AlertCircle size={16} />
                          {issue}
                        </p>
                      ))}
                      {fields.map((f) => {
                        const rule = ruleFor(f),
                          issue = customField(f.kind) ? fieldRuleError(f.kind, rule) : "";
                        const expanded = expandedFields[f.name] ?? !!issue;
                        const ruleSummary = customField(f.kind)
                          ? [
                              rule.required ? "Required" : "Optional",
                              rule.options?.filter((o) => o.trim()).length
                                ? rule.options.filter((o) => o.trim()).length + " choices"
                                : "",
                              rule.source
                                ? fieldSources.find(([value]) => value === rule.source)?.[1] ||
                                  "Auto-fill"
                                : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")
                          : "Required";
                        return (
                          <div key={f.name} className="studio-setup-field-card">
                            <label className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                              <span className="min-w-0 text-sm">
                                <strong className="break-words">{rule.label || f.name}</strong>
                                <span className="block text-xs text-muted-foreground">
                                  {fieldKindLabel(f.kind || "signature")} · Page {f.page}
                                </span>
                                {rule.label && (
                                  <span className="block text-xs text-muted-foreground break-words">
                                    {f.name}
                                  </span>
                                )}
                              </span>
                              <select
                                aria-label={"Assign " + f.name}
                                className="h-10 min-w-0 w-full rounded-md border bg-background px-3 text-sm"
                                value={assigned(f)}
                                onChange={(e) => {
                                  setAssignment((old) => ({ ...old, [f.name]: e.target.value }));
                                  setTemplateSaved(false);
                                }}
                              >
                                <option value="">Choose signer</option>
                                {recipients.map((r, i) => (
                                  <option key={r.key} value={r.key}>
                                    {i + 1}. {titleFor(r, i)}
                                    {!editTemplate && recipientValid(r)
                                      ? " · " + identityFor(r)
                                      : ""}
                                  </option>
                                ))}
                              </select>
                            </label>
                            {customField(f.kind) && (
                              <div className="studio-setup-field-details">
                                <button
                                  type="button"
                                  aria-expanded={expanded}
                                  aria-label={"Field properties: " + f.name}
                                  onClick={() =>
                                    setExpandedFields((old) => ({ ...old, [f.name]: !expanded }))
                                  }
                                >
                                  <span
                                    className={issue ? "text-amber-700" : "text-muted-foreground"}
                                  >
                                    {issue || ruleSummary}
                                  </span>
                                  <span className="studio-setup-properties-link">
                                    Field properties{" "}
                                    <ChevronDown
                                      size={15}
                                      className={expanded ? "rotate-180" : ""}
                                    />
                                  </span>
                                </button>
                                {expanded && (
                                  <div className="p-3">
                                    <StudioFieldProperties
                                      kind={f.kind}
                                      rule={rule}
                                      onChange={(v) => {
                                        setExpandedFields((old) => ({ ...old, [f.name]: true }));
                                        updateRule(f, v);
                                      }}
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                            {!customField(f.kind) && (
                              <p className="text-xs text-muted-foreground pt-2">{ruleSummary}</p>
                            )}
                          </div>
                        );
                      })}
                    </fieldset>
                  )}
                  {section === "delivery" && (
                    <>
                      {" "}
                      <fieldset disabled={busy || sent} className="space-y-5">
                        <div className="rounded-xl border p-4 space-y-3">
                          <h3 className="font-semibold">Invitation email</h3>
                          <p className="text-xs text-muted-foreground">
                            Custom subject and message apply only to email. SMS recipients receive a
                            standard RELMM text with their private signing link.
                          </p>
                          <label className="grid gap-1 text-sm">
                            Email subject
                            <Input
                              value={settings.emailSubject}
                              placeholder={"Signature requested: " + title}
                              maxLength={150}
                              onChange={(e) => patch({ emailSubject: e.target.value })}
                            />
                          </label>
                          <label className="grid gap-1 text-sm">
                            Personal message
                            <textarea
                              className="min-h-24 rounded-md border bg-background p-2 text-sm"
                              maxLength={2000}
                              value={settings.emailMessage}
                              placeholder="Please review and sign this agreement."
                              onChange={(e) => patch({ emailMessage: e.target.value })}
                            />
                          </label>
                        </div>
                        <div className="rounded-xl border p-4 space-y-3">
                          <h3 className="font-semibold">Timing & reminders</h3>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="grid gap-1 text-sm">
                              Expires after (days)
                              <Input
                                type="number"
                                min={1}
                                max={90}
                                value={settings.expirationDays}
                                onChange={(e) => patch({ expirationDays: Number(e.target.value) })}
                              />
                            </label>
                            <label className="grid gap-1 text-sm">
                              Automatic reminders
                              <select
                                className="h-10 rounded-md border bg-background px-3"
                                value={settings.reminderDays}
                                onChange={(e) => patch({ reminderDays: Number(e.target.value) })}
                              >
                                {[0, 1, 2, 3, 5, 7, 14, 30].map((n) => (
                                  <option key={n} value={n}>
                                    {n === 0 ? "Off" : n === 1 ? "Daily" : "Every " + n + " days"}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                          {!editTemplate && (
                            <div className="space-y-1">
                              <label className="grid gap-1 text-sm">
                                Schedule sending (optional, your local time)
                                <Input
                                  type="datetime-local"
                                  value={scheduledAt}
                                  onChange={(e) => setScheduledAt(e.target.value)}
                                />
                              </label>
                              {scheduledAt ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setScheduledAt("")}
                                >
                                  Send immediately instead
                                </Button>
                              ) : (
                                <p className="text-xs text-muted-foreground">
                                  Invitations will be sent immediately after confirmation.
                                </p>
                              )}
                            </div>
                          )}
                          <label className="grid gap-1 text-sm">
                            Expiration warning (days before)
                            <Input
                              type="number"
                              min={0}
                              max={30}
                              value={settings.expirationWarningDays || 0}
                              onChange={(e) =>
                                patch({ expirationWarningDays: Number(e.target.value) })
                              }
                            />
                          </label>
                          {deliveryIssues.map((issue) => (
                            <p key={issue} role="alert" className="text-sm text-amber-700">
                              {issue}
                            </p>
                          ))}
                        </div>
                        <div className="rounded-xl border p-4 space-y-3">
                          <h3 className="font-semibold">Notifications & completion</h3>
                          <label className="flex gap-2 items-center text-sm">
                            <input
                              type="checkbox"
                              checked={!!settings.attachCompletedPdf}
                              onChange={(e) => patch({ attachCompletedPdf: e.target.checked })}
                            />{" "}
                            Attach completed PDF to email (up to 12 MB; SMS gets a secure link)
                          </label>
                          <label className="flex gap-2 items-center text-sm">
                            <input
                              type="checkbox"
                              checked={settings.notifyNext}
                              onChange={(e) => patch({ notifyNext: e.target.checked })}
                              disabled={!settings.ordered}
                            />{" "}
                            Notify next signer when their turn begins (selected delivery methods)
                          </label>
                          <label className="flex gap-2 items-center text-sm">
                            <input
                              type="checkbox"
                              checked={settings.notifyComplete}
                              onChange={(e) => patch({ notifyComplete: e.target.checked })}
                            />{" "}
                            Notify all signers when completed (selected delivery methods)
                          </label>
                          <p className="text-xs text-muted-foreground">
                            Automatic reminders and expiration warnings follow each signer’s
                            selected delivery method. Completion certificate is generated for every
                            completed request. Public download links remain available for 30 days
                            after completion.
                          </p>
                        </div>
                      </fieldset>
                    </>
                  )}
                  {section === "review" && (
                    <>
                      {blockers.length > 0 ? (
                        <div className="studio-setup-review-alert">
                          <strong className="flex items-center gap-2">
                            <AlertCircle size={18} /> Needs attention
                          </strong>
                          <ul>
                            {blockers.map((b, i) => (
                              <li key={i}>
                                <button
                                  type="button"
                                  onClick={() => navigate(b.section)}
                                  disabled={busy}
                                >
                                  {b.message}
                                  <ArrowRight size={14} />
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <div className="studio-setup-ready">
                          <CheckCircle2 size={19} />
                          <span>
                            {loading && !editTemplate
                              ? "Loading recipient details…"
                              : editTemplate
                                ? "Template is ready to save."
                                : "Agreement is ready to send."}
                          </span>
                        </div>
                      )}
                      <div className="studio-setup-review-grid">
                        <section className="studio-setup-review-card">
                          <div className="studio-setup-review-title">
                            <h3>Agreement</h3>
                            <Button
                              variant="ghost"
                              size="sm"
                              type="button"
                              onClick={() => navigate("agreement")}
                              disabled={busy}
                            >
                              Edit
                            </Button>
                          </div>
                          <p className="font-medium break-words">
                            {editTemplate ? templateTitle : title}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {editTemplate
                              ? replacementPdf
                                ? "Replacement: " + replacementPdf.name
                                : "Current template PDF"
                              : selectedCase
                                ? selectedCase.number +
                                  (selectedCase.clientName ? " · " + selectedCase.clientName : "")
                                : "Standalone agreement"}
                          </p>
                        </section>
                        <section className="studio-setup-review-card">
                          <div className="studio-setup-review-title">
                            <h3>Signing fields</h3>
                            <Button
                              variant="ghost"
                              size="sm"
                              type="button"
                              onClick={() => navigate("fields")}
                              disabled={busy}
                            >
                              Edit
                            </Button>
                          </div>
                          <p className="font-medium">
                            {assignedCount} of {fields.length} assigned
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {fields.filter((f) => (f.kind ?? "signature") === "signature").length}{" "}
                            signature fields ·{" "}
                            {
                              fields.filter((f) => customField(f.kind) && !ruleFor(f).required)
                                .length
                            }{" "}
                            optional
                          </p>
                        </section>
                      </div>
                      <section className="studio-setup-review-card">
                        <div className="studio-setup-review-title">
                          <h3>
                            {editTemplate ? "Signer roles" : "Recipients"} ·{" "}
                            {settings.ordered ? "In sequence" : "Simultaneous"}
                          </h3>
                          <Button
                            variant="ghost"
                            size="sm"
                            type="button"
                            onClick={() => navigate("signers")}
                            disabled={busy}
                          >
                            Edit
                          </Button>
                        </div>
                        <div className="divide-y">
                          {recipients.map((r, i) => (
                            <div key={r.key} className="studio-setup-review-person">
                              <span className="studio-setup-person-number">
                                {settings.ordered ? i + 1 : <Users size={15} />}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="font-medium break-words">{titleFor(r, i)}</p>
                                {!editTemplate && (
                                  <p className="text-xs text-muted-foreground break-all">
                                    {identityFor(r)}
                                    {" · " + deliveryLabel(r.deliveryMethod)}
                                    {usesEmail(r.deliveryMethod) &&
                                    r.email &&
                                    r.email !== identityFor(r)
                                      ? " · " + r.email
                                      : ""}
                                    {usesSms(r.deliveryMethod) &&
                                    r.phone &&
                                    r.phone !== identityFor(r)
                                      ? " · " + (normalizeUSPhone(r.phone) || r.phone)
                                      : ""}
                                  </p>
                                )}
                                <p className="text-xs text-muted-foreground">
                                  {fields
                                    .filter((f) => assigned(f) === r.key)
                                    .map((f) => f.name)
                                    .join(", ") || "No assigned fields"}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                      <section className="studio-setup-review-card">
                        <div className="studio-setup-review-title">
                          <h3>Delivery</h3>
                          <Button
                            variant="ghost"
                            size="sm"
                            type="button"
                            onClick={() => navigate("delivery")}
                            disabled={busy}
                          >
                            Edit
                          </Button>
                        </div>
                        <dl className="studio-setup-review-definition">
                          {!editTemplate && (
                            <>
                              <dt>Send</dt>
                              <dd>
                                {scheduledAt && Number.isFinite(new Date(scheduledAt).getTime())
                                  ? new Date(scheduledAt).toLocaleString() + " (local time)"
                                  : "Immediately after confirmation"}
                              </dd>
                            </>
                          )}
                          <dt>Deadline</dt>
                          <dd>{settings.expirationDays} days</dd>
                          <dt>Reminders</dt>
                          <dd>
                            {settings.reminderDays === 0
                              ? "Off"
                              : settings.reminderDays === 1
                                ? "Daily"
                                : "Every " + settings.reminderDays + " days"}
                          </dd>
                          <dt>Expiration warning</dt>
                          <dd>{warningDays ? warningDays + " day(s) before" : "Off"}</dd>
                          <dt>Next signer notification</dt>
                          <dd>{settings.ordered && settings.notifyNext ? "On" : "Off"}</dd>
                          <dt>Completion notification</dt>
                          <dd>{settings.notifyComplete ? "On" : "Off"}</dd>
                          <dt>Completed PDF attachment</dt>
                          <dd>{settings.attachCompletedPdf ? "On (up to 12 MB)" : "Off"}</dd>
                        </dl>
                        <div className="studio-setup-email-preview">
                          <p className="text-xs text-muted-foreground">Invitation email</p>
                          <p className="font-medium text-sm break-words">
                            {settings.emailSubject.trim() ||
                              "Signature requested: " + (editTemplate ? templateTitle : title)}
                          </p>
                          {settings.emailMessage.trim() && (
                            <p className="text-sm whitespace-pre-wrap break-words mt-1">
                              {settings.emailMessage}
                            </p>
                          )}
                        </div>
                      </section>
                      {!sent && (
                        <fieldset disabled={busy} className="space-y-2 rounded-xl border p-3">
                          {editTemplate ? (
                            <h3 className="font-semibold">Template details</h3>
                          ) : (
                            <label className="flex items-center gap-2 text-sm font-medium">
                              <input
                                type="checkbox"
                                checked={savingTemplate}
                                onChange={(e) => setSavingTemplate(e.target.checked)}
                              />{" "}
                              Save as reusable signing template
                            </label>
                          )}
                          {savingTemplate && (
                            <>
                              <p className="text-xs text-muted-foreground">
                                Stores the PDF, role labels, field assignments and settings for all
                                authorized Studio users. The related case, recipient accounts and
                                email addresses and phone numbers are not stored in the template.
                                Use a blank document with no private client information.
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <Input
                                  aria-label="Template name"
                                  className="min-w-0 flex-1"
                                  value={templateName}
                                  placeholder="Template name"
                                  maxLength={150}
                                  onChange={(e) => {
                                    setTemplateName(e.target.value);
                                    setTemplateSaved(false);
                                  }}
                                />
                                {!editTemplate && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    disabled={
                                      !fieldsValid ||
                                      !rolesValid ||
                                      !settingsValid ||
                                      !templateName.trim() ||
                                      !templateTitle.trim() ||
                                      templateSaved
                                    }
                                    onClick={() => void saveTemplate()}
                                  >
                                    <Save size={16} /> {templateSaved ? "Saved" : "Save"}
                                  </Button>
                                )}
                              </div>
                              {!rolesValid && (
                                <p className="text-xs text-amber-700">
                                  Use a unique role label for every signer.{" "}
                                  <button
                                    type="button"
                                    className="underline"
                                    onClick={() => navigate("signers")}
                                  >
                                    Edit roles
                                  </button>
                                </p>
                              )}
                            </>
                          )}
                        </fieldset>
                      )}

                      <p className="text-xs text-muted-foreground">
                        Private links authorize assigned fields only. These are electronic signature
                        marks with consent and an audit record, not certificate-backed digital
                        signatures.
                      </p>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="studio-setup-bottom">
            {notice && !sent && (
              <p
                role={error ? "alert" : "status"}
                className={
                  "studio-setup-notice rounded-lg p-3 text-sm " +
                  (error ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800")
                }
              >
                {notice}
              </p>
            )}
            <footer className="studio-setup-footer">
              <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
                {sent || (editTemplate && templateSaved) ? "Done" : "Close"}
              </Button>
              <div className="studio-setup-footer-actions">
                {!sent && currentIndex > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => navigate(sections[currentIndex - 1].id)}
                  >
                    <ArrowLeft size={16} /> Back
                  </Button>
                )}
                {!sent && section !== "review" && (
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => navigate(sections[currentIndex + 1].id)}
                  >
                    Continue <ArrowRight size={16} />
                  </Button>
                )}
                {!sent && !editTemplate && section === "review" && (
                  <Button type="submit" disabled={!valid || busy}>
                    {scheduledAt ? <Clock size={16} /> : <Send size={16} />}{" "}
                    {busy
                      ? "Working…"
                      : scheduledAt
                        ? "Schedule agreement"
                        : `Send to ${recipients.length} signer(s)`}
                  </Button>
                )}
                {!sent && editTemplate && section === "review" && (
                  <Button
                    type="button"
                    disabled={
                      !fieldsValid ||
                      !rolesValid ||
                      !settingsValid ||
                      !templateName.trim() ||
                      !templateTitle.trim() ||
                      busy ||
                      templateSaved
                    }
                    onClick={() => void saveTemplate()}
                  >
                    <Save size={16} />{" "}
                    {busy ? "Saving…" : templateSaved ? "Template saved" : "Save template"}
                  </Button>
                )}
              </div>
            </footer>
          </div>
        </form>
      </StudioDialogContent>
    </Dialog>
  );
}
