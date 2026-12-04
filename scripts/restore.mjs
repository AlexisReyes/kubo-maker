#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { access, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertSafeDatabaseName, restoreDump, runSql } from "./db-access.mjs";

const thisFile = fileURLToPath(import.meta.url);
const PRIMARY_DATABASE = "kubo_maker";
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const options = {
    database: null,
    backupDir: null,
    storageDir: process.env.KUBO_STORAGE_DIR,
    allowPrimary: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--database") {
      options.database = argv[++index];
    } else if (arg === "--backup-dir") {
      options.backupDir = argv[++index];
    } else if (arg === "--storage-dir") {
      options.storageDir = argv[++index];
    } else if (arg === "--allow-primary") {
      options.allowPrimary = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  assertSafeDatabaseName(options.database);
  if (!options.backupDir?.trim()) {
    throw new Error("--backup-dir is required.");
  }
  if (!options.storageDir?.trim()) {
    throw new Error("--storage-dir or KUBO_STORAGE_DIR is required.");
  }

  return options;
}

export async function restoreBackup(options) {
  assertSafeDatabaseName(options.database);
  if (options.database === PRIMARY_DATABASE && !options.allowPrimary) {
    throw new Error(`Refusing to restore into ${PRIMARY_DATABASE} without --allow-primary.`);
  }

  const backupDir = path.resolve(options.backupDir);
  const dumpPath = path.join(backupDir, "database.dump");
  const storageArchive = path.join(backupDir, "storage.tar");
  const storageDir = path.resolve(options.storageDir);

  await access(dumpPath);
  await access(storageArchive);

  runSql(
    "postgres",
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${options.database}' AND pid <> pg_backend_pid();`,
  );
  runSql("postgres", `DROP DATABASE IF EXISTS ${options.database};`);
  runSql("postgres", `CREATE DATABASE ${options.database};`);

  const dump = await readFile(dumpPath);
  restoreDump(options.database, dump);

  await rm(storageDir, { recursive: true, force: true });
  await mkdir(storageDir, { recursive: true });
  // Archives are produced by scripts/backup.mjs in the same controlled flow.
  execFileSync("tar", ["-xf", storageArchive, "-C", storageDir], { cwd: repoRoot, stdio: "inherit" });

  return { database: options.database, storageDir, backupDir };
}

function isMain() {
  return process.argv[1] && path.resolve(process.argv[1]) === thisFile;
}

if (isMain()) {
  restoreBackup(parseArgs(process.argv.slice(2)))
    .then((result) => {
      process.stdout.write(`Restored ${result.database} and ${result.storageDir}\n`);
    })
    .catch((error) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    });
}
