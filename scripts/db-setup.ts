/**
 * Applies migrations, then fills empty tables. Safe to run repeatedly.
 * Vercel runs it before every build; `npm run dev` runs it before the dev server.
 */
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";

async function main() {
  const local = !process.env.VERCEL && !process.env.CI;
  if (local && !existsSync(".env.local")) {
    writeFileSync(
      ".env.local",
      `AUTH_SECRET=${randomBytes(32).toString("hex")}\nOWNER_EMAIL=owner@example.com\nOWNER_PASSWORD=${randomBytes(9).toString("base64url")}\n`,
      { mode: 0o600 },
    );
    console.log("Created .env.local with a random secret and a local owner login.");
  }
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");

  const { databaseUrl, db, PGLITE_DIR } = await import("../src/db");
  const { seed } = await import("../src/db/seed");
  const url = databaseUrl();
  if (!url && process.env.VERCEL) {
    console.warn("DATABASE_URL is not set: skipping database setup. The site will show a 'booking opens soon' state.");
    return;
  }
  const migrationsFolder = "drizzle";
  if (url) {
    // Migrations need a direct connection; poolers can break them.
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const direct = process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING || url;
    const client = postgres(direct, { max: 1, onnotice: () => {} });
    await migrate(drizzle(client), { migrationsFolder });
    await client.end();
  } else {
    mkdirSync(PGLITE_DIR, { recursive: true });
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(db as unknown as Parameters<typeof migrate>[0], { migrationsFolder });
  }
  await seed();
  console.log("Database ready.");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
