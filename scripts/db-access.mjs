import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function useDockerCompose() {
  if (process.env.KUBO_DB_MODE === "tcp") return false;
  if (process.env.KUBO_DB_MODE === "compose") return true;
  return process.env.CI !== "true";
}

function tcpEnv() {
  return {
    host: process.env.KUBO_DB_HOST ?? "127.0.0.1",
    port: process.env.KUBO_DB_PORT ?? "5433",
    user: process.env.KUBO_DB_USER ?? "kubo_maker",
    password: process.env.KUBO_DB_PASSWORD ?? "kubo_maker_local_only",
  };
}

export function assertSafeDatabaseName(name) {
  if (!name || !/^[a-zA-Z0-9_]+$/.test(name)) {
    throw new Error("A valid database name is required.");
  }
}

export function dumpDatabase(database) {
  assertSafeDatabaseName(database);
  if (useDockerCompose()) {
    return execFileSync(
      "docker",
      ["compose", "exec", "-T", "db", "pg_dump", "-U", "kubo_maker", "-Fc", database],
      { cwd: repoRoot, encoding: "buffer", maxBuffer: 1024 * 1024 * 512 },
    );
  }

  const { host, port, user, password } = tcpEnv();
  return execFileSync("pg_dump", ["-h", host, "-p", port, "-U", user, "-Fc", database], {
    encoding: "buffer",
    maxBuffer: 1024 * 1024 * 512,
    env: { ...process.env, PGPASSWORD: password },
  });
}

export function runSql(database, sql) {
  assertSafeDatabaseName(database);
  if (useDockerCompose()) {
    execFileSync(
      "docker",
      ["compose", "exec", "-T", "db", "psql", "-U", "kubo_maker", "-d", database, "-v", "ON_ERROR_STOP=1", "-c", sql],
      { cwd: repoRoot, stdio: "inherit" },
    );
    return;
  }

  const { host, port, user, password } = tcpEnv();
  execFileSync("psql", ["-h", host, "-p", port, "-U", user, "-d", database, "-v", "ON_ERROR_STOP=1", "-c", sql], {
    stdio: "inherit",
    env: { ...process.env, PGPASSWORD: password },
  });
}

export function restoreDump(database, dump) {
  assertSafeDatabaseName(database);
  if (useDockerCompose()) {
    execFileSync(
      "docker",
      ["compose", "exec", "-T", "db", "pg_restore", "-U", "kubo_maker", "-d", database, "--clean", "--if-exists"],
      { cwd: repoRoot, input: dump, stdio: ["pipe", "inherit", "inherit"], maxBuffer: 1024 * 1024 * 512 },
    );
    return;
  }

  const { host, port, user, password } = tcpEnv();
  execFileSync(
    "pg_restore",
    ["-h", host, "-p", port, "-U", user, "-d", database, "--clean", "--if-exists"],
    {
      input: dump,
      stdio: ["pipe", "inherit", "inherit"],
      maxBuffer: 1024 * 1024 * 512,
      env: { ...process.env, PGPASSWORD: password },
    },
  );
}
