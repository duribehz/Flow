import { Err, Ok, type Result } from "oxide.ts";

const MAX_NAME_LENGTH = 200;
const MAX_PHONE_LENGTH = 30;
const EMAIL = /^[^\s@]+@[^\s@]+$/;

/** Someone the business buys articles from. */
export type Supplier = {
  id: string;
  name: string;
  phoneNumber: string | null;
  email: string | null;
};

export type NewSupplier = Omit<Supplier, "id">;

/** As it arrives: contact details may be left out, which means none. */
export type SupplierData = {
  name: string;
  phoneNumber?: string | null;
  email?: string | null;
};

// Rules: a supplier has a name of 1 to 200 characters; a phone, if any, of 1 to 30; an email,
// if any, that looks like one. Text is trimmed and the email lowercased.

export class InvalidSupplierNameError extends Error {
  readonly code = "INVALID_SUPPLIER_NAME";
  readonly kind = "invalid";
  constructor() {
    super(`Supplier name must have between 1 and ${MAX_NAME_LENGTH} characters`);
  }
}

export class InvalidSupplierPhoneError extends Error {
  readonly code = "INVALID_SUPPLIER_PHONE";
  readonly kind = "invalid";
  constructor() {
    super(`Supplier phone number must have between 1 and ${MAX_PHONE_LENGTH} characters`);
  }
}

export class InvalidSupplierEmailError extends Error {
  readonly code = "INVALID_SUPPLIER_EMAIL";
  readonly kind = "invalid";
  constructor() {
    super("Supplier email is not a valid email address");
  }
}

export type SupplierRuleError =
  | InvalidSupplierNameError
  | InvalidSupplierPhoneError
  | InvalidSupplierEmailError;

export function createSupplier(data: SupplierData): Result<NewSupplier, SupplierRuleError> {
  const name = data.name.trim();
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) {
    return Err(new InvalidSupplierNameError());
  }

  const phoneNumber = data.phoneNumber?.trim() || null;
  if (phoneNumber !== null && phoneNumber.length > MAX_PHONE_LENGTH) {
    return Err(new InvalidSupplierPhoneError());
  }

  const email = data.email?.trim().toLowerCase() || null;
  if (email !== null && !EMAIL.test(email)) return Err(new InvalidSupplierEmailError());

  return Ok({ name, phoneNumber, email });
}
