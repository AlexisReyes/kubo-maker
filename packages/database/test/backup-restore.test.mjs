import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { createBackup } from "../../../scripts/backup.mjs";
import { useDockerCompose } from "../../../scripts/db-access.mjs";
import { restoreBackup } from "../../../scripts/restore.mjs";
import { ensureDatabase } from "./ensure-database.mjs";

const databaseName = "kubo_maker_restore_drill";
const probeNote = "restore-drill-marker";
const probeFileContents = "storage-probe-v1\n";

let scratchDir;

function sql(database, statement) {
  if (useDockerCompose()) {
    return execFileSync(
      "docker",
      ["compose", "exec", "-T", "db", "psql", "-U", "kubo_maker", "-d", database, "-v", "ON_ERROR_STOP=1", "-tAc", statement],
      {
        cwd: new URL("../../..", import.meta.url),
        encoding: "utf8",
      },
    ).trim();
  }

  return execFileSync(
    "psql",
    [
      "-h",
      process.env.KUBO_DB_HOST ?? "127.0.0.1",
      "-p",
      process.env.KUBO_DB_PORT ?? "5433",
      "-U",
      process.env.KUBO_DB_USER ?? "kubo_maker",
      "-d",
      database,
      "-v",
      "ON_ERROR_STOP=1",
      "-tAc",
      statement,
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        PGPASSWORD: process.env.KUBO_DB_PASSWORD ?? "kubo_maker_local_only",
      },
    },
  ).trim();
}

after(async () => {
  if (scratchDir) {
    await rm(scratchDir, { recursive: true, force: true });
  }
});

test("backup and restore recover the database row and storage file", async () => {
  ensureDatabase(databaseName);
  scratchDir = await mkdtemp(path.join(tmpdir(), "kubo-backup-"));
  const storageDir = path.join(scratchDir, "storage");
  const backupDir = path.join(scratchDir, "backup");
  await mkdir(storageDir, { recursive: true });
  await writeFile(path.join(storageDir, "probe.txt"), probeFileContents);

  sql(databaseName, "DROP TABLE IF EXISTS restore_probe;");
  sql(databaseName, "CREATE TABLE restore_probe (id integer PRIMARY KEY, note text NOT NULL);");
  sql(databaseName, `INSERT INTO restore_probe (id, note) VALUES (1, '${probeNote}');`);
  assert.equal(sql(databaseName, "SELECT note FROM restore_probe WHERE id = 1;"), probeNote);

  const backup = await createBackup({
    database: databaseName,
    storageDir,
    outputDir: backupDir,
  });
  assert.equal(backup.manifest.database, databaseName);

  sql(databaseName, "DROP TABLE restore_probe;");
  await rm(path.join(storageDir, "probe.txt"), { force: true });
  assert.equal(sql(databaseName, "SELECT to_regclass('public.restore_probe');"), "");

  await restoreBackup({
    database: databaseName,
    backupDir,
    storageDir,
  });

  assert.equal(sql(databaseName, "SELECT note FROM restore_probe WHERE id = 1;"), probeNote);
  assert.equal(await readFile(path.join(storageDir, "probe.txt"), "utf8"), probeFileContents);
});

test("restore refuses the primary database without an explicit allow flag", async () => {
  await assert.rejects(
    () =>
      restoreBackup({
        database: "kubo_maker",
        backupDir: "/tmp",
        storageDir: "/tmp",
        allowPrimary: false,
      }),
    /--allow-primary/,
  );
});
