export type StudioDeliveryMethod = "email" | "sms" | "both";
export type StudioDeliveryAvailability = { email: boolean; sms: boolean };
export type StudioDeliveryContact = {
  email: string;
  phone: string;
  deliveryMethod: StudioDeliveryMethod;
  smsConsent: boolean;
};
export const defaultDeliveryAvailability: StudioDeliveryAvailability = { email: true, sms: false };
export const usesEmail = (method: StudioDeliveryMethod) => method !== "sms";
export const usesSms = (method: StudioDeliveryMethod) => method !== "email";
export const deliveryLabel = (method: StudioDeliveryMethod) =>
  method === "both" ? "Email + SMS" : method === "sms" ? "SMS" : "Email";
export const validDeliveryEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
export function normalizeUSPhone(value: string | null | undefined): string | null {
  const raw = String(value ?? "").trim();
  if (!raw || !/^\+?[\d().\s-]+$/.test(raw)) return null;
  const digits = raw.replace(/\D/g, "");
  if (raw.startsWith("+") && !(digits.length === 11 && digits.startsWith("1"))) return null;
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(national) ? "+1" + national : null;
}
export const formattedContactPhone = (value: string | null | undefined) =>
  normalizeUSPhone(value) || value || "";
export function deliveryContactError(
  contact: StudioDeliveryContact,
  available: StudioDeliveryAvailability,
): string {
  const method = contact.deliveryMethod;
  if (usesEmail(method) && !available.email) return "Email delivery is not configured.";
  if (usesSms(method) && !available.sms) return "SMS delivery is not configured.";
  if ((usesEmail(method) || contact.email.trim()) && !validDeliveryEmail(contact.email))
    return "Enter a valid email address.";
  if (usesSms(method) && !normalizeUSPhone(contact.phone))
    return "Enter a valid US-format phone number.";
  if (usesSms(method) && !contact.smsConsent) return "Confirm consent to receive signing texts.";
  return "";
}
export function deliveryPayload(c: StudioDeliveryContact) {
  return {
    email: c.email.trim(),
    phone: normalizeUSPhone(c.phone) || c.phone.trim(),
    deliveryMethod: c.deliveryMethod,
    smsConsent: usesSms(c.deliveryMethod) && c.smsConsent,
  };
}
