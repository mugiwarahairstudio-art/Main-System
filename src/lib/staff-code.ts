import { createHmac } from "node:crypto";

export const isStaffCode = (code: string) => /^\d{4}$/.test(code);

/**
 * A plain hash of 4 digits can be reversed by trying all 10,000, so the hash is keyed with AUTH_SECRET.
 * Changing AUTH_SECRET therefore means setting every staff code again.
 */
export function hashStaffCode(code: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be set to at least 32 random characters.");
  return createHmac("sha256", secret).update(`staff-code:${code}`).digest("base64url");
}
