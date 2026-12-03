import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { Test } from "@nestjs/testing";

const require = createRequire(import.meta.url);
let app;
let storageDir;

before(async () => {
  storageDir = await mkdtemp(path.join(tmpdir(), "kubo-health-"));
  process.env.KUBO_STORAGE_DIR = storageDir;
  const { AppModule } = require("../dist/app.module.js");
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  app = moduleRef.createNestApplication();
  app.setGlobalPrefix("api/v1");
  await app.listen(0, "127.0.0.1");
});

after(async () => {
  await app?.close();
  if (storageDir) {
    await rm(storageDir, { recursive: true, force: true });
  }
});

test("GET /api/v1/health returns an ok status", async () => {
  const response = await fetch(`${await app.getUrl()}/api/v1/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});
