import { z } from "zod";

export type ActionState = { ok?: boolean; error?: string; message?: string };
export type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Accepts 150000, 150.000 or 150,000. Refuses anything ambiguous instead of guessing. */
export const rupiah = z
  .string()
  .trim()
  .transform((s) => s.replace(/^rp\.?\s*/i, ""))
  .refine((s) => /^\d+$/.test(s) || /^\d{1,3}([.,]\d{3})+$/.test(s), "Enter a whole rupiah amount, such as 150000")
  .transform((s) => Number(s.replace(/[.,]/g, "")))
  .refine((n) => n <= 2_000_000_000, "That amount is too large");

export const text = (label: string, max = 200) => z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);
export const optionalText = (max = 2000) =>
  z.string().trim().max(max, "That text is too long").optional().transform((s) => (s ? s : null));
export const checkbox = z.string().optional().transform((v) => v === "on");
export const optionalId = z.union([z.literal(""), z.uuid()]).optional().transform((v) => (v ? v : null));

export class UserError extends Error {}

function hasCode(e: unknown, code: string): boolean {
  for (let x = e as { code?: string; cause?: unknown } | undefined, i = 0; x && i < 5; x = x.cause as typeof x, i++) {
    if (x.code === code) return true;
  }
  return false;
}
/** Turns validation and database errors into a sentence the person can act on. */
export function toState(e: unknown): ActionState {
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? "Check the form and try again" };
  if (e instanceof UserError) return { error: e.message };
  if (hasCode(e, "23P01")) return { error: "That stylist already has a booking at that time." };
  if (hasCode(e, "23505")) return { error: "Something with that name, email or code already exists." };
  console.error("[admin] action failed", e);
  return { error: "That could not be saved. Please try again." };
}
