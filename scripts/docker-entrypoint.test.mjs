import assert from "node:assert/strict";
import { test } from "node:test";
import { spawn } from "node:child_process";
import {
  API_PORT,
  DEFAULT_STORAGE_DIR,
  canonicalStorageDir,
  commandFor,
  processSpecs,
  resolveInvocation,
  serviceEnv,
  startServices,
  waitForTcp,
  webPortFrom,
} from "./docker-entrypoint.mjs";

function fakeProcess() {
  const handlers = new Map();
  const processFake = {
    exitCode: null,
    signalCode: null,
    killed: null,
    on(event, handler) {
      const list = handlers.get(event) ?? [];
      list.push(handler);
      handlers.set(event, list);
      return processFake;
    },
    once(event, handler) {
      const wrapped = (...args) => {
        const list = handlers.get(event) ?? [];
        handlers.set(
          event,
          list.filter((item) => item !== wrapped),
        );
        handler(...args);
      };
      return processFake.on(event, wrapped);
    },
    emit(event, ...args) {
      for (const handler of [...(handlers.get(event) ?? [])]) {
        handler(...args);
      }
    },
    kill(signal) {
      processFake.killed = signal;
      processFake.signalCode = signal;
      processFake.emit("exit", null, signal);
    },
  };
  return processFake;
}

test("web and api receive different ports", () => {
  const env = { PORT: "8080", API_LISTEN_HOST: "127.0.0.1", PATH: "/usr/bin" };
  assert.equal(serviceEnv(env, "web").PORT, "8080");
  assert.equal(serviceEnv(env, "api").PORT, "4000");
  assert.equal(serviceEnv(env, "api").API_LISTEN_HOST, "127.0.0.1");
  assert.equal(env.PORT, "8080");
  assert.equal(webPortFrom({}), "3000");
});

test("PORT 4000 is reserved for the API", () => {
  assert.throws(() => webPortFrom({ PORT: "4000" }), /other than 4000/);
  assert.throws(() => webPortFrom({ PORT: "nope" }), /other than 4000/);
});

test("resolveInvocation distinguishes start, migrate, and exec", () => {
  assert.deepEqual(resolveInvocation([]), { action: "start" });
  assert.deepEqual(resolveInvocation(["start"]), { action: "start" });
  assert.deepEqual(resolveInvocation(["migrate"]), { action: "migrate" });
  assert.deepEqual(resolveInvocation(["print-storage"]), { action: "print-storage" });
  assert.deepEqual(resolveInvocation(["npm", "run", "db:seed"]), {
    action: "exec",
    command: "npm",
    args: ["run", "db:seed"],
  });
});

function storageFilesystem(paths) {
  const known = new Map(Object.entries(paths));
  return {
    exists(candidate) {
      return known.has(candidate);
    },
    realpath(candidate) {
      const resolved = known.get(candidate);
      if (!resolved) {
        throw new Error(`missing ${candidate}`);
      }
      return resolved;
    },
  };
}

test("storage paths that resolve under /tmp are rejected before use", () => {
  const filesystem = storageFilesystem({
    "/": "/",
    "/var": "/var",
    "/tmp": "/tmp",
    "/var/link": "/tmp",
  });
  assert.equal(canonicalStorageDir("", filesystem), DEFAULT_STORAGE_DIR);
  assert.equal(canonicalStorageDir("/var/lib/kubo", filesystem), "/var/lib/kubo");
  for (const disguised of ["//tmp/kubo-review", "/var/../tmp/kubo-review", "/tmp", "/tmp/", "/tmp/kubo", "/", "relative", "/var/link/data"]) {
    assert.throws(() => canonicalStorageDir(disguised, filesystem), /outside \/tmp/);
  }
});

test("migrate runs the database workspace script", () => {
  const env = { DATABASE_URL: "postgresql://example" };
  assert.deepEqual(commandFor("migrate", env), {
    command: "npm",
    args: ["run", "migrate", "--workspace", "@kubo-maker/database"],
    env,
  });
});

test("next listens on all interfaces and the selected web port", () => {
  const specs = processSpecs({ PORT: "8080" });
  assert.equal(specs.api.env.PORT, String(API_PORT));
  assert.deepEqual(specs.web.args.slice(-4), ["-H", "0.0.0.0", "-p", "8080"]);
  assert.match(specs.api.args[0], /apps\/api\/dist\/main\.js$/);
  assert.match(specs.web.args[1], /^start$/);
});

test("waitForTcp resolves after the probe succeeds", async () => {
  let calls = 0;
  await waitForTcp({
    host: "127.0.0.1",
    port: API_PORT,
    timeoutMs: 1_000,
    pollMs: 1,
    isStopped: () => false,
    sleep: async () => {},
    probe: async () => {
      calls += 1;
      return calls === 2;
    },
  });
  assert.equal(calls, 2);
});

test("waitForTcp reports timeout and early exit", async () => {
  let clock = 0;
  await assert.rejects(
    () =>
      waitForTcp({
        host: "127.0.0.1",
        port: API_PORT,
        timeoutMs: 50,
        pollMs: 1,
        isStopped: () => false,
        sleep: async () => {},
        now: () => {
          const current = clock;
          clock += 40;
          return current;
        },
        probe: async () => false,
      }),
    /Timed out waiting for 127\.0\.0\.1:4000/,
  );

  await assert.rejects(
    () =>
      waitForTcp({
        host: "127.0.0.1",
        port: API_PORT,
        timeoutMs: 1_000,
        pollMs: 1,
        isStopped: () => true,
        sleep: async () => {},
        probe: async () => false,
      }),
    /exited before 127\.0\.0\.1:4000/,
  );
});

test("startServices does not start web when the API never listens", async () => {
  const spawned = [];
  const api = fakeProcess();
  const errors = [];
  const code = await startServices({
    env: { PORT: "3000" },
    signals: [],
    reportError: (message) => errors.push(message),
    spawnChild(spec) {
      spawned.push(spec);
      return api;
    },
    waitForTcpFn: async () => {
      throw new Error("Timed out waiting for 127.0.0.1:4000");
    },
  });

  assert.equal(code, 1);
  assert.equal(spawned.length, 1);
  assert.equal(spawned[0].env.PORT, "4000");
  assert.equal(api.killed, "SIGTERM");
  assert.match(errors[0], /Timed out/);
});

test("startServices returns the API status when it exits before listening", async () => {
  const api = fakeProcess();
  let spawned = 0;
  const code = await startServices({
    env: {},
    signals: [],
    reportError: () => {},
    spawnChild() {
      spawned += 1;
      return api;
    },
    waitForTcpFn: async ({ isStopped }) => {
      api.emit("exit", 2, null);
      if (isStopped()) {
        throw new Error("Process exited before 127.0.0.1:4000 accepted connections");
      }
    },
  });

  assert.equal(code, 2);
  assert.equal(spawned, 1);
  assert.equal(api.killed, null);
});

test("exec forwards SIGTERM to the child", async () => {
  const entry = spawn(process.execPath, [
    new URL("./docker-entrypoint.mjs", import.meta.url).pathname,
    process.execPath,
    "-e",
    "process.on('SIGTERM', () => process.exit(0)); setTimeout(() => process.exit(2), 3000);",
  ], { stdio: "ignore" });
  await new Promise((resolve) => setTimeout(resolve, 300));
  entry.kill("SIGTERM");
  const code = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      entry.kill("SIGKILL");
      reject(new Error("entrypoint did not exit after SIGTERM"));
    }, 2000);
    entry.once("exit", (exitCode) => {
      clearTimeout(timer);
      resolve(exitCode);
    });
  });
  assert.equal(code, 0);
});

test("startServices stops the API when web exits", async () => {
  const processes = [fakeProcess(), fakeProcess()];
  let index = 0;
  const pending = startServices({
    env: {},
    signals: [],
    spawnChild() {
      const child = processes[index];
      index += 1;
      return child;
    },
    waitForTcpFn: async () => {},
  });

  await new Promise((resolve) => setImmediate(resolve));
  processes[1].emit("exit", 7, null);
  assert.equal(await pending, 7);
  assert.equal(processes[0].killed, "SIGTERM");
});
