# Admin notes
Paths: `src/app/admin` (except `import`), `src/features/admin`. No npm packages added, no schema changes.
Built and tested with the website, POS and import together on Postgres 16. Look: /mnt/project-files/build/LOOK.md (white side nav, icons from lucide-react).
- Routes: /admin, bookings, bookings/new, customers, financials (+ /export CSV), sales, sales/[id], shifts, services, products, staff (+ time off),
  locations, team (logins), settings (tax and receipts). The nav links to /admin/import, /pos and /.
- `src/app/admin/layout.tsx` wraps /admin/import too and lets in owners and managers. The import page must check its own role; its link shows to owners only.
- Owner only: financials, expenses, locations, team, settings, commission percentages. Managers with a location see only that location.
- Refunds follow the POS rules: lock the location row first, a cash refund needs an open drawer, negative payment rows carry the open shiftId.
- Service, staff and location edits call revalidatePath("/", "layout") so the public site updates.
