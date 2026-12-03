import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

export function ensureDatabase(name) {
  if (!/^[a-z0-9_]+$/.test(name)) {
    throw new Error("Invalid database name.");
  }

  const listed = execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "db",
      "psql",
      "-U",
      "kubo_maker",
      "-d",
      "kubo_maker",
      "-tAc",
      `SELECT 1 FROM pg_database WHERE datname = '${name}'`,
    ],
    { cwd: repoRoot, encoding: "utf8" },
  );

  if (!listed.includes("1")) {
    execFileSync(
      "docker",
      [
        "compose",
        "exec",
        "-T",
        "db",
        "psql",
        "-U",
        "kubo_maker",
        "-d",
        "kubo_maker",
        "-c",
        `CREATE DATABASE ${name}`,
      ],
      { cwd: repoRoot, stdio: "inherit" },
    );
  }
}
