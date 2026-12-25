# Mugiwara Hair Studio

One Next.js app: the public website with online booking, the admin dashboard (`/admin`) and the point of sale (`/pos`).

## Run it on your computer

```bash
npm install
npm run dev
```

With no `DATABASE_URL`, it uses an embedded database in `.data/`. The first run creates `.env.local` with a local
owner login; read the email and password there, then sign in at `/login`.

## Put it live on Vercel

1. Push this folder to a GitHub repository and import it in Vercel.
2. In the Vercel project, open Storage and add a Postgres database (Neon). It sets `DATABASE_URL`.
3. In Settings, Environment Variables, add `AUTH_SECRET` (from `openssl rand -hex 32`), `OWNER_EMAIL` and
   `OWNER_PASSWORD` (10 characters or more).
4. Redeploy. Each deploy updates the database tables and creates the owner login if there are no users.
   After your first sign-in, remove `OWNER_PASSWORD` from Vercel.

## Signing in

- **Owner and managers** use a password for the dashboard. Set it under Logins in the dashboard.
- **Staff** use a 4-digit code for the POS, also set under Logins. Codes only work on devices an owner or manager has
  approved: open the POS address on the device and sign in once with a password. Remove a lost device under Logins.
- Changing `AUTH_SECRET` signs everyone out and clears the approved devices, and staff codes must be set again.

## Replace the placeholders

| What | Where |
|---|---|
| Addresses, phones, hours, services, prices, team | Admin dashboard |
| Photos | Put files in `public/photos/`, then name them in `src/content/photos.ts` |
| Website wording, Instagram, preview notice | `src/content/site.ts` |
| Colours and font | `src/app/globals.css`, `src/app/layout.tsx` |

Set `preview: false` in `src/content/site.ts` when the real details are in. Until then the site shows a sample
notice and asks search engines not to list it.

## For developers

- Database tables: `src/db/schema.ts`. After changing it run `npm run db:generate` and commit the new file in `drizzle/`.
- Create bookings only through `src/lib/booking.ts`. The database itself refuses overlapping bookings.
- Money is whole rupiah. Times are stored as instants and shown in Bali time through `src/lib/time.ts`.
- Every admin page, action and route calls `requireRole()` first; the POS uses `requirePos()`. A 4-digit staff code only
  ever passes `requirePos()`.
- `src/proxy.ts` sends each address to its part of the app: `pos.` has the POS and dashboard, `www.` the public website.
  The two host names are in `src/lib/hosts.ts`.
- `npm run typecheck`, `npm run lint`, `npm run build`.
