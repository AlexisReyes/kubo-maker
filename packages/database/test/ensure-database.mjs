import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

function useDockerCompose() {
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
    adminDatabase: process.env.KUBO_DB_ADMIN_DATABASE ?? "kubo_maker",
  };
}

function tcpPsql(sql, database = tcpEnv().adminDatabase) {
  const { host, port, user, password } = tcpEnv();
  return execFileSync("psql", ["-h", host, "-p", port, "-U", user, "-d", database, "-tAc", sql], {
    encoding: "utf8",
    env: { ...process.env, PGPASSWORD: password },
  });
}

function composePsql(sql, database = "kubo_maker") {
  return execFileSync(
    "docker",
    ["compose", "exec", "-T", "db", "psql", "-U", "kubo_maker", "-d", database, "-tAc", sql],
    { cwd: repoRoot, encoding: "utf8" },
  );
}

export function ensureDatabase(name) {
  if (!/^[a-z0-9_]+$/.test(name)) {
    throw new Error("Invalid database name.");
  }

  const listed = useDockerCompose()
    ? composePsql(`SELECT 1 FROM pg_database WHERE datname = '${name}'`)
    : tcpPsql(`SELECT 1 FROM pg_database WHERE datname = '${name}'`);

  if (!listed.includes("1")) {
    if (useDockerCompose()) {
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
    } else {
      tcpPsql(`CREATE DATABASE ${name}`);
    }
  }
}

export function dbAccessMode() {
  return useDockerCompose() ? "compose" : "tcp";
}
