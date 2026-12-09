#!/usr/bin/env node
import { spawn } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const thisFile = fileURLToPath(import.meta.url);

// Nest reads PORT. Next reads PORT as well. Inside one container the API keeps
// the loopback port required by the production guard, and Next publishes the other.
export const API_PORT = 4000;
export const DEFAULT_WEB_PORT = 3000;
export const API_HOST = "127.0.0.1";
export const DEFAULT_STORAGE_DIR = "/var/lib/kubo-maker/production/storage";
const STORAGE_ERROR = "KUBO_STORAGE_DIR must be an absolute path outside /tmp";
const READY_TIMEOUT_MS = 60_000;
const READY_POLL_MS = 200;

export function webPortFrom(env) {
  const raw = env.PORT?.trim() ?? "";
  if (raw.length === 0) {
    return String(DEFAULT_WEB_PORT);
  }
  if (!/^[0-9]+$/.test(raw)) {
    throw new Error(`PORT must be a TCP port other than ${API_PORT}`);
  }
  const port = Number(raw);
  if (port < 1 || port > 65535 || port === API_PORT) {
    throw new Error(`PORT must be a TCP port other than ${API_PORT}`);
  }
  return String(port);
}

export function serviceEnv(env, role) {
  const webPort = webPortFrom(env);
  if (role === "api") {
    return { ...env, PORT: String(API_PORT) };
  }
  return { ...env, PORT: webPort };
}

export function resolveInvocation(argv) {
  const [command, ...args] = argv;
  if (!command || command === "start") {
    return { action: "start" };
  }
  if (command === "migrate") {
    return { action: "migrate" };
  }
  if (command === "print-storage") {
    return { action: "print-storage" };
  }
  return { action: "exec", command, args };
}

function normalizeAbsolute(input) {
  let normalized = path.posix.normalize(input);
  if (normalized !== "/" && normalized.endsWith("/")) {
    normalized = normalized.replace(/\/+$/, "");
  }
  normalized = normalized.replace(/^\/+/, "/");
  if (!normalized.startsWith("/")) {
    throw new Error(STORAGE_ERROR);
  }
  return normalized;
}

function isForbiddenStorage(canonical) {
  return canonical === "/" || canonical === "/tmp" || canonical.startsWith("/tmp/");
}

export function canonicalStorageDir(input, filesystem = { exists: existsSync, realpath: realpathSync }) {
  const raw = input?.trim() || DEFAULT_STORAGE_DIR;
  if (!raw.startsWith("/") || raw.includes("\0") || raw.includes("\n")) {
    throw new Error(STORAGE_ERROR);
  }

  const normalized = normalizeAbsolute(raw);
  let existing = normalized;
  while (!filesystem.exists(existing)) {
    const parent = path.posix.dirname(existing);
    if (parent === existing) {
      break;
    }
    existing = parent;
  }

  const suffix = path.posix.relative(existing, normalized);
  const canonical = normalizeAbsolute(path.posix.resolve(filesystem.realpath(existing), suffix));
  if (isForbiddenStorage(canonical)) {
    throw new Error(STORAGE_ERROR);
  }
  return canonical;
}

export function commandFor(action, env) {
  if (action === "migrate") {
    return {
      command: "npm",
      args: ["run", "migrate", "--workspace", "@kubo-maker/database"],
      env,
    };
  }
  return null;
}

export function processSpecs(env) {
  const apiEnv = serviceEnv(env, "api");
  const webEnv = serviceEnv(env, "web");
  return {
    api: {
      command: process.execPath,
      args: [path.join(repoRoot, "apps/api/dist/main.js")],
      env: apiEnv,
    },
    web: {
      command: process.execPath,
      args: [
        path.join(repoRoot, "node_modules/next/dist/bin/next"),
        "start",
        path.join(repoRoot, "apps/web"),
        "-H",
        "0.0.0.0",
        "-p",
        webEnv.PORT,
      ],
      env: webEnv,
    },
  };
}

export async function waitForTcp({
  host,
  port,
  timeoutMs,
  pollMs,
  isStopped,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  probe,
  now = Date.now,
}) {
  const started = now();
  while (!isStopped()) {
    if (await probe()) {
      return;
    }
    if (now() - started >= timeoutMs) {
      throw new Error(`Timed out waiting for ${host}:${port}`);
    }
    await sleep(pollMs);
  }
  throw new Error(`Process exited before ${host}:${port} accepted connections`);
}

function trackChild(child) {
  const state = { exited: false, code: 1, signal: null };
  child.once("error", () => {
    state.exited = true;
    state.code = 1;
  });
  child.once("exit", (code, signal) => {
    state.exited = true;
    state.code = code === null || code === undefined ? 1 : code;
    state.signal = signal ?? null;
  });
  return state;
}

function stopChild(child, state) {
  if (state.exited) {
    return;
  }
  try {
    child.kill("SIGTERM");
  } catch {
    state.exited = true;
    state.code = 1;
  }
}

function waitForExit(child, state) {
  if (state.exited) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    child.once("exit", () => resolve());
    child.once("error", () => resolve());
  });
}

export async function startServices({
  env,
  spawnChild,
  waitForTcpFn,
  signals = ["SIGTERM", "SIGINT"],
  reportError = (message) => {
    process.stderr.write(`${message}\n`);
  },
}) {
  const specs = processSpecs(env);
  const children = [];
  const states = [];
  let shuttingDown = false;
  let settle;
  const done = new Promise((resolve, reject) => {
    settle = { resolve, reject };
  });

  const requestShutdown = (code) => {
    if (shuttingDown) {
      return done;
    }
    shuttingDown = true;
    (async () => {
      try {
        for (const signal of signals) {
          process.removeListener(signal, onSignal);
        }
        for (let index = 0; index < children.length; index += 1) {
          stopChild(children[index], states[index]);
        }
        await Promise.all(children.map((child, index) => waitForExit(child, states[index])));
        settle.resolve(code);
      } catch (error) {
        settle.reject(error);
      }
    })();
    return done;
  };

  const onSignal = () => {
    requestShutdown(0);
  };
  for (const signal of signals) {
    process.on(signal, onSignal);
  }

  const api = spawnChild(specs.api);
  children.push(api);
  states.push(trackChild(api));

  try {
    await waitForTcpFn({
      host: API_HOST,
      port: API_PORT,
      isStopped: () => states[0].exited || shuttingDown,
    });
  } catch (error) {
    reportError(error instanceof Error ? error.message : String(error));
    return requestShutdown(states[0].exited ? states[0].code : 1);
  }

  if (states[0].exited || shuttingDown) {
    return requestShutdown(states[0].code);
  }

  const web = spawnChild(specs.web);
  children.push(web);
  states.push(trackChild(web));
  const onChildExit = (state) => {
    if (!shuttingDown) {
      requestShutdown(state.code);
    }
  };
  api.on("exit", () => onChildExit(states[0]));
  web.on("exit", () => onChildExit(states[1]));
  return done;
}

function spawnSpec(spec) {
  return spawn(spec.command, spec.args, {
    cwd: repoRoot,
    env: spec.env,
    stdio: "inherit",
  });
}

function runAndExit(spec) {
  const child = spawnSpec(spec);
  let finished = false;
  const stop = (signal) => {
    if (finished) {
      return;
    }
    try {
      child.kill(signal);
    } catch {
      // The child has already gone away.
    }
  };
  const onTerm = () => stop("SIGTERM");
  const onInt = () => stop("SIGINT");
  process.on("SIGTERM", onTerm);
  process.on("SIGINT", onInt);
  const finish = (code, signal) => {
    if (finished) {
      return;
    }
    finished = true;
    process.removeListener("SIGTERM", onTerm);
    process.removeListener("SIGINT", onInt);
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 1);
  };
  child.once("exit", (code, signal) => finish(code, signal));
  child.once("error", (error) => {
    process.stderr.write(`${error.message}\n`);
    finish(1, null);
  });
}

async function probeTcp(host, port) {
  const net = await import("node:net");
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const finish = (open) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(open);
    };
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

function isMain() {
  return process.argv[1] && path.resolve(process.argv[1]) === thisFile;
}

if (isMain()) {
  const invocation = resolveInvocation(process.argv.slice(2));
  if (invocation.action === "print-storage") {
    try {
      process.stdout.write(`${canonicalStorageDir(process.env.KUBO_STORAGE_DIR)}\n`);
    } catch (error) {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exit(1);
    }
  } else if (invocation.action === "exec") {
    runAndExit({
      command: invocation.command,
      args: invocation.args,
      env: process.env,
    });
  } else if (invocation.action === "migrate") {
    runAndExit(commandFor("migrate", process.env));
  } else {
    startServices({
      env: process.env,
      spawnChild: spawnSpec,
      waitForTcpFn: (options) =>
        waitForTcp({
          ...options,
          timeoutMs: READY_TIMEOUT_MS,
          pollMs: READY_POLL_MS,
          probe: () => probeTcp(options.host, options.port),
        }),
    })
      .then((code) => {
        process.exit(code);
      })
      .catch((error) => {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exit(1);
      });
  }
}
