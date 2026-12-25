"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ImportFileError } from "@/features/import/read-file";
import { undoImport } from "@/features/import/run";
import { requireRole } from "@/lib/auth";

export async function undoImportAction(batchId: string): Promise<{ message?: string; error?: string }> {
  const session = await requireRole("owner");
  if (session.locationId) return { error: "Only the owner can undo an import." };
  if (!z.uuid().safeParse(batchId).success) return { error: "This import was not found." };
  try {
    const { removed, kept } = await undoImport(batchId);
    revalidatePath("/admin", "layout");
    return { message: `Removed ${removed}.${kept ? ` Kept ${kept} that are already used in bookings or sales.` : ""}` };
  } catch (error) {
    if (error instanceof ImportFileError) return { error: error.message };
    console.error("Undo import failed", error);
    return { error: "The import could not be undone. Nothing was changed." };
  }
}
