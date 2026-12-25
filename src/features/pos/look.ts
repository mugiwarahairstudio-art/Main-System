import { buttonClass } from "@/components/ui";
import { cn } from "@/lib/cn";

/** The POS side of the look it shares with the admin dashboard: white panels, hairline borders, one solid button per screen. */
export const PANEL = "rounded-xl border border-line bg-surface";

const BUTTONS = {
  /** The one main action on a screen. */
  primary: "bg-ink text-white hover:bg-ink/88",
  outline: "border border-ink/15 bg-surface text-ink hover:bg-ink/5",
  /** The chosen one of several options. */
  chosen: "border border-ink bg-ink/6 text-ink",
  ghost: "text-ink-soft hover:bg-ink/5 hover:text-ink",
  danger: "bg-danger text-white hover:bg-danger/88",
};
export type ButtonLook = keyof typeof BUTTONS;

export const posButton = (look: ButtonLook = "primary", className?: string) =>
  buttonClass(look === "chosen" ? "outline" : look, "md", cn("min-h-12 rounded-xl", BUTTONS[look], className));

export const SALE_STATUS = {
  open: { label: "Unpaid", className: "bg-amber-100 text-amber-900" },
  paid: { label: "Paid", className: "bg-emerald-100 text-emerald-900" },
  refunded: { label: "Refunded", className: "bg-red-100 text-red-900" },
  void: { label: "Cancelled", className: "bg-ink/6 text-ink-soft" },
};
