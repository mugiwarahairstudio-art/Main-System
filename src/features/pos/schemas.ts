import { z } from "zod";
import { MAX_IDR } from "./calc";

const idr = z.number().int().min(0).max(MAX_IDR);

export const PAYMENT_METHODS = ["cash", "card", "qris", "transfer"] as const;
export type PayMethod = (typeof PAYMENT_METHODS)[number];

export const METHOD_LABEL: Record<string, string> = {
  cash: "Cash",
  card: "Card (ATM)",
  qris: "QRIS",
  transfer: "Bank transfer",
  other: "Other",
};

export const checkInput = z.object({
  /** Made on the device, so sending the same check twice can never create two sales. */
  saleId: z.uuid(),
  bookingId: z.uuid().nullable(),
  customerId: z.uuid().nullable(),
  lines: z
    .array(
      z.object({
        kind: z.enum(["service", "product"]),
        refId: z.uuid(),
        staffId: z.uuid().nullable(),
        qty: z.number().int().min(1).max(99),
      }),
    )
    .min(1, "Add at least one service or product")
    .max(60),
  discount: z.discriminatedUnion("type", [
    z.object({ type: z.literal("amount"), value: idr }),
    z.object({ type: z.literal("percent"), value: z.number().min(0).max(100) }),
  ]),
  tipIdr: idr,
  /** The total the cashier saw. The server refuses the check if its own total differs. */
  expectedTotalIdr: idr,
});
export type CheckInput = z.infer<typeof checkInput>;

export const paymentsInput = z
  .array(
    z.object({
      method: z.enum(PAYMENT_METHODS),
      amountIdr: z.number().int().min(1).max(MAX_IDR),
      tenderedIdr: z.number().int().min(1).max(MAX_IDR).nullable(),
      reference: z.string().trim().max(80).nullable(),
    }),
  )
  .max(10);
export type PaymentInput = z.infer<typeof paymentsInput>[number];

export const customerInput = z.object({
  name: z.string().trim().min(1, "Enter the client's name").max(120),
  phone: z.string().trim().max(40).optional(),
  email: z.union([z.literal(""), z.email("That email address does not look right")]).optional(),
});

export const cashAmount = idr;
export const refundMethod = z.enum(["original", "cash"]);
