// One set of form rules, used by the /app forms and repeated by the API (build-spec §8).

export type SignUpFields = { firstName: string; lastName: string; email: string; phone: string; company: string };
export type SignUpErrors = Partial<Record<keyof SignUpFields, string>>;
export type OrderErrors = Partial<Record<"customerId" | "productId" | "quantity", string>>;

export const NAME_MAX = 80;
export const COMPANY_MAX = 120;
export const QTY_MIN = 1;
export const QTY_MAX = 50;

// Plain x@y.tld shape: no spaces, one @, a dot in the domain part, text after it.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const PHONE_SHAPE = /^\+[1-9]\d{7,14}$/;

export const MSG = {
  firstRequired: "First name is required",
  firstLong: `First name can be up to ${NAME_MAX} characters`,
  lastRequired: "Last name is required",
  lastLong: `Last name can be up to ${NAME_MAX} characters`,
  emailRequired: "Email is required",
  emailShape: "Enter a valid email address",
  emailSample: "Use a sample email ending in @example.com. This demo never takes real addresses.",
  emailTaken: "An account with this email already exists.",
  phone: "Enter the phone in international format, like +447700900123",
  companyLong: `Company can be up to ${COMPANY_MAX} characters`,
  quantity: `Quantity must be a whole number from ${QTY_MIN} to ${QTY_MAX}`,
  customer: "Choose a customer",
  product: "Choose a product",
} as const;

export function isEmailShape(email: string): boolean {
  return EMAIL_SHAPE.test(email);
}

export function normalisePhone(phone: string): string {
  return phone.replace(/\s+/g, "");
}

/** Email rule shared by sign-up and the "Save and resend" fix. Returns an error or null. */
export function emailError(raw: string): string | null {
  const email = raw.trim();
  if (!email) return MSG.emailRequired;
  if (!isEmailShape(email)) return MSG.emailShape;
  if (!email.toLowerCase().endsWith("@example.com")) return MSG.emailSample;
  return null;
}

export function cleanSignUp(input: Partial<Record<keyof SignUpFields, unknown>>): { fields: SignUpFields; errors: SignUpErrors } {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const fields: SignUpFields = {
    firstName: str(input.firstName).trim(),
    lastName: str(input.lastName).trim(),
    email: str(input.email).trim(),
    phone: normalisePhone(str(input.phone)),
    company: str(input.company).trim(),
  };
  const errors: SignUpErrors = {};
  if (!fields.firstName) errors.firstName = MSG.firstRequired;
  else if (fields.firstName.length > NAME_MAX) errors.firstName = MSG.firstLong;
  if (!fields.lastName) errors.lastName = MSG.lastRequired;
  else if (fields.lastName.length > NAME_MAX) errors.lastName = MSG.lastLong;
  const e = emailError(fields.email);
  if (e) errors.email = e;
  if (fields.phone && !PHONE_SHAPE.test(fields.phone)) errors.phone = MSG.phone;
  if (fields.company.length > COMPANY_MAX) errors.company = MSG.companyLong;
  return { fields, errors };
}

/** Quantity must be a whole number 1..50. Accepts a number or the raw text of the field. */
export function parseQuantity(raw: unknown): number | null {
  let text: string;
  if (typeof raw === "number") text = String(raw);
  else if (typeof raw === "string") text = raw.trim();
  else return null;
  if (!/^\d{1,2}$/.test(text)) return null;
  const n = Number(text);
  return n >= QTY_MIN && n <= QTY_MAX ? n : null;
}
