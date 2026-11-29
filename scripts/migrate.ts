import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import postgres from "postgres";

const connectionString =
  process.env.DATABASE_URL ?? process.env.LOVABLE_DB_MIGRATION_URL ?? "";

if (!connectionString) {
  console.error(
    "Missing DATABASE_URL or LOVABLE_DB_MIGRATION_URL environment variable.",
  );
  process.exit(1);
}

const migrationsDir = resolve(process.cwd(), "drizzle", "migrations");

async function main() {
  const sql = postgres(connectionString, { max: 1 });
  try {
    await sql`
      CREATE TABLE IF NOT EXISTS public._workos_migrations (
        tag text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `;

    const appliedRows = await sql<{ tag: string }[]>`
      SELECT tag FROM public._workos_migrations
    `;
    const applied = new Set(appliedRows.map((row) => row.tag));

    const entries = await readdir(migrationsDir, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b));

    let count = 0;
    for (const file of files) {
      if (applied.has(file)) {
        console.log(`[skip] ${file} (already applied)`);
        continue;
      }
      const fullPath = join(migrationsDir, file);
      const content = await readFile(fullPath, "utf8");
      console.log(`[apply] ${file}...`);
      await sql.begin(async (tx) => {
        await tx.unsafe(content);
        await tx`
          INSERT INTO public._workos_migrations (tag) VALUES (${file})
        `;
      });
      count += 1;
      console.log(`[done] ${file}`);
    }

    console.log(
      count === 0
        ? "Database is already up to date."
        : `Applied ${count} migration(s) successfully.`,
    );
  } finally {
    await sql.end();
  }
}

main().catch((error) => {
  console.error("Migration failed:", error);
  process.exit(1);
});
