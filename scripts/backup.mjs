#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertSafeDatabaseName, dumpDatabase } from "./db-access.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const thisFile = fileURLToPath(import.meta.url);

function parseArgs(argv) {
  const options = {
    database: process.env.KUBO_BACKUP_DATABASE ?? "kubo_maker",
    storageDir: process.env.KUBO_STORAGE_DIR,
    outputDir: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--database") {
      options.database = argv[++index];
    } else if (arg === "--storage-dir") {
      options.storageDir = argv[++index];
    } else if (arg === "--output-dir") {
      options.outputDir = argv[++index];
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  assertSafeDatabaseName(options.database);
  if (!options.storageDir?.trim()) {
    throw new Error("--storage-dir or KUBO_STORAGE_DIR is required.");
  }
  if (!options.outputDir?.trim()) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    options.outputDir = path.join(repoRoot, "backups", stamp);
  }

  return options;
}

export async function createBackup(options) {
  assertSafeDatabaseName(options.database);
  const outputDir = path.resolve(options.outputDir);
  const dumpPath = path.join(outputDir, "database.dump");
  const storageArchive = path.join(outputDir, "storage.tar");
  const manifestPath = path.join(outputDir, "manifest.json");
  const storageDir = path.resolve(options.storageDir);

  await mkdir(outputDir, { recursive: true });
  await access(storageDir);

  await writeFile(dumpPath, dumpDatabase(options.database));
  execFileSync("tar", ["-cf", storageArchive, "-C", storageDir, "."], { cwd: repoRoot, stdio: "inherit" });

  const manifest = {
    createdAt: new Date().toISOString(),
    database: options.database,
    storageDir,
    files: {
      database: "database.dump",
      storage: "storage.tar",
    },
  };
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  return { outputDir, dumpPath, storageArchive, manifestPath, manifest };
}

function isMain() {
  return process.argv[1] && path.resolve(process.argv[1]) === thisFile;
}

if (isMain()) {
  createBackup(parseArgs(process.argv.slice(2)))
    .then((result) => {
      process.stdout.write(`${result.outputDir}\n`);
    })
    .catch((error) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    });
}
