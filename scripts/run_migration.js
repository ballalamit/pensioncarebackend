const fs = require('fs');
const path = require('path');
const db = require('../src/config/db');

async function ensureMigrationsTable() {
  await db.query(`
    IF OBJECT_ID('dbo.schema_migrations', 'U') IS NULL
    BEGIN
        CREATE TABLE dbo.schema_migrations (
            migration_name VARCHAR(200) NOT NULL CONSTRAINT PK_schema_migrations PRIMARY KEY CLUSTERED,
            applied_at DATETIME2(0) NOT NULL CONSTRAINT DF_schema_migrations_applied_at DEFAULT (SYSDATETIME())
        );
    END
  `);
}

async function getAppliedMigrations() {
  await ensureMigrationsTable();
  const res = await db.query('SELECT migration_name FROM dbo.schema_migrations');
  return new Set((res.recordset || []).map((r) => r.migration_name));
}

async function runSqlFile(filePath) {
  const fullPath = path.resolve(filePath);
  const name = path.basename(fullPath);
  const rawSql = fs.readFileSync(fullPath, 'utf8');
  const sanitizedSql = rawSql.replace(/^\s*USE\s+\[[^\]]+\]\s*;?\s*$/gim, '');
  const batches = sanitizedSql
    .split(/^\s*GO\s*$/gim)
    .map((b) => b.trim())
    .filter(Boolean);

  console.info(`[Migration] Executing ${batches.length} batch(es) from ${name}...`);
  for (let i = 0; i < batches.length; i += 1) {
    await db.query(batches[i]);
  }
  await ensureMigrationsTable();
  await db.query(
    `IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE migration_name = @Name)
     INSERT INTO dbo.schema_migrations (migration_name) VALUES (@Name)`,
    { Name: name }
  );
  console.info(`[Migration] ${name} completed successfully.`);
}

async function main() {
  const arg = process.argv[2];
  try {
    if (arg) {
      await runSqlFile(arg);
      return;
    }

    const migrationsDir = path.join(__dirname, '..', 'migrations');
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const applied = await getAppliedMigrations();
    const pending = files.filter((f) => !applied.has(f));

    if (pending.length === 0) {
      console.info('[Migration] All migrations are already applied.');
      return;
    }

    for (const file of pending) {
      await runSqlFile(path.join(migrationsDir, file));
    }
  } finally {
    await db.closePool();
  }
}

main().catch((err) => {
  console.error('[Migration Failed]', err.message);
  process.exit(1);
});
