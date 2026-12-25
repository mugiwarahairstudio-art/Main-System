import { pgErrorCode } from "@/db";
import { ImportFileError } from "@/features/import/read-file";
import { optionsSchema, runImport } from "@/features/import/run";
import { getSession } from "@/lib/auth";

export const maxDuration = 60;

/** Vercel refuses request bodies above 4.5 MB. The screen checks the file size first; this is the backstop. */
const MAX_BYTES = 4_400_000;

const problem = (error: string, status: number) => Response.json({ error }, { status });

/** Previews an import, or saves it when `commit` is "1". A route rather than an action because actions cap files at 1 MB. */
export async function POST(request: Request) {
  // Answers with JSON instead of requireRole's redirect, because the caller is fetch().
  const session = await getSession();
  if (!session) return problem("You are signed out. Sign in again, then retry.", 401);
  // Imports can touch every location, so they need an owner who isn't limited to one.
  if (session.role !== "owner" || session.locationId) return problem("Only the owner can import data.", 403);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return problem("Choose a file first.", 400);
  if (file.size > MAX_BYTES) return problem("This file is too large. Export it in smaller periods, such as one year at a time.", 413);
  let raw: unknown;
  try {
    raw = JSON.parse(String(form?.get("options")));
  } catch {
    raw = null;
  }
  const options = optionsSchema.safeParse(raw);
  if (!options.success) return problem("Something in the import settings is not valid. Reload the page and try again.", 400);

  try {
    const result = await runImport({
      fileName: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
      options: options.data,
      commit: form?.get("commit") === "1",
      userId: session.userId,
    });
    return Response.json(result);
  } catch (error) {
    if (error instanceof ImportFileError) return problem(error.message, 422);
    console.error("Import failed", error);
    if (pgErrorCode(error) === "23505") return problem("Some of these were added by someone else just now. Nothing was saved. Try again.", 409);
    return problem("The import failed and nothing was saved. Try again.", 500);
  }
}
