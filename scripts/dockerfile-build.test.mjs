import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const dockerfile = readFileSync(new URL("../Dockerfile", import.meta.url), "utf8");

const NPM_CACHE_MOUNT = "--mount=type=cache,target=/root/.npm,sharing=locked";
const NEXT_CACHE_MOUNT = "--mount=type=cache,target=/app/apps/web/.next/cache,sharing=locked";
const REMOVE_NEXT_CACHE = "rm -rf apps/web/.next/cache";

function runInstructions(source) {
  const runs = [];
  let current = null;
  for (const line of source.split("\n")) {
    if (current) {
      current.push(line);
      if (!line.trimEnd().endsWith("\\")) {
        runs.push(current.join("\n"));
        current = null;
      }
      continue;
    }
    if (line.startsWith("RUN ")) {
      if (line.trimEnd().endsWith("\\")) {
        current = [line];
      } else {
        runs.push(line);
      }
    }
  }
  if (current) {
    runs.push(current.join("\n"));
  }
  return runs;
}

test("dependency and app builds reuse BuildKit caches", () => {
  const runs = runInstructions(dockerfile);
  const install = runs.find((run) => run.includes("npm ci"));
  const build = runs.find((run) => run.includes("npm run build"));
  assert.ok(install, "npm ci instruction");
  assert.ok(build, "npm run build instruction");
  assert.ok(install.includes(NPM_CACHE_MOUNT));
  assert.ok(build.includes(NPM_CACHE_MOUNT));
  assert.ok(build.includes(NEXT_CACHE_MOUNT));
  assert.equal(build.includes(REMOVE_NEXT_CACHE), false);
});

test("Next build cache is deleted in the build stage, outside the cache mount", () => {
  const runtimeStart = dockerfile.indexOf("FROM node:24-bookworm-slim AS runtime");
  assert.ok(runtimeStart > 0);
  const buildStage = dockerfile.slice(0, runtimeStart);
  const removal = runInstructions(buildStage).find((run) => run.includes(REMOVE_NEXT_CACHE));
  assert.ok(removal, "build stage removes .next/cache");
  assert.equal(removal.includes("--mount=type=cache"), false);
  assert.ok(buildStage.indexOf("npm run build") < buildStage.indexOf(REMOVE_NEXT_CACHE));
});
