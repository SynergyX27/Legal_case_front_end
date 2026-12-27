import { Input } from "@/components/ui/input";
import { Mail, MessageSquare } from "lucide-react";
import {
  deliveryContactError,
  formattedContactPhone,
  normalizeUSPhone,
  usesEmail,
  usesSms,
  validDeliveryEmail,
  type StudioDeliveryAvailability,
  type StudioDeliveryContact,
  type StudioDeliveryMethod,
} from "@/lib/studio-delivery";

export function StudioRecipientDelivery({
  contact,
  availability,
  onChange,
  account = false,
}: {
  contact: StudioDeliveryContact;
  availability: StudioDeliveryAvailability;
  onChange: (patch: Partial<StudioDeliveryContact>) => void;
  account?: boolean;
}) {
  const method = contact.deliveryMethod,
    sms = usesSms(method),
    email = usesEmail(method);
  const invalidPhone = !!contact.phone.trim() && !normalizeUSPhone(contact.phone);
  const invalidEmail = !!contact.email.trim() && !validDeliveryEmail(contact.email);
  const issue = deliveryContactError(contact, availability);
  return (
    <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
      <label className="grid gap-1 text-xs font-semibold">
        Delivery method
        <select
          className="h-10 w-full rounded-md border bg-background px-3 text-sm"
          value={method}
          onChange={(e) =>
            onChange({ deliveryMethod: e.target.value as StudioDeliveryMethod, smsConsent: false })
          }
        >
          <option value="email" disabled={!availability.email}>
            Email
          </option>
          <option value="sms" disabled={!availability.sms}>
            SMS
          </option>
          <option value="both" disabled={!availability.email || !availability.sms}>
            Email and SMS
          </option>
        </select>
      </label>
      {!availability.sms && (
        <p className="text-xs text-muted-foreground">
          SMS is unavailable until Twilio is enabled by the administrator.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 min-w-0">
          <label className="grid gap-1 text-xs font-medium">
            <span className="flex items-center gap-1">
              <Mail size={14} /> Email address {email ? "*" : ""}
            </span>
            <Input
              aria-label="Email address"
              type="email"
              autoComplete="email"
              maxLength={254}
              value={contact.email}
              placeholder="name@example.com"
              aria-invalid={invalidEmail || (email && !contact.email.trim())}
              onChange={(e) => onChange({ email: e.target.value })}
            />
          </label>
          {invalidEmail && <p className="text-xs text-amber-700">Enter a valid email address.</p>}
        </div>
        <div className="space-y-1 min-w-0">
          <label className="grid gap-1 text-xs font-medium">
            <span className="flex items-center gap-1">
              <MessageSquare size={14} /> Phone number (US) {sms ? "*" : ""}
            </span>
            <Input
              aria-label="Phone number (US)"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={80}
              value={contact.phone}
              placeholder="+1 212 555 0123"
              aria-invalid={sms && (!contact.phone.trim() || invalidPhone)}
              onChange={(e) => onChange({ phone: e.target.value, smsConsent: false })}
              onBlur={() => {
                const normal = formattedContactPhone(contact.phone);
                if (normal !== contact.phone) onChange({ phone: normal });
              }}
            />
          </label>
          {invalidPhone ? (
            <p className="text-xs text-amber-700">
              Use a valid US-format 10-digit number. Edit this number if needed.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Formats to +1 automatically when you leave the field.
            </p>
          )}
        </div>
      </div>
      {account && (
        <p className="text-xs text-muted-foreground">
          Contacts are copied from the account. Edits apply to this agreement only.
        </p>
      )}
      {sms && (
        <label className="flex items-start gap-2 text-xs">
          <input
            type="checkbox"
            className="mt-0.5 accent-primary"
            checked={contact.smsConsent}
            onChange={(e) => onChange({ smsConsent: e.target.checked })}
          />
          <span>
            I confirm this recipient agreed to receive RELMM signing texts and reminders at this
            number.
          </span>
        </label>
      )}
      {issue && <p className="text-xs text-amber-700">{issue}</p>}
    </div>
  );
}
