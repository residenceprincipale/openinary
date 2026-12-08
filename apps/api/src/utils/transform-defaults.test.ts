import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "openinary-defaults-"));
process.env.DATA_DIR = dir;
const { CONFIG_PATH, getTransformDefaults } = await import("./transform-defaults");

test("nothing saved: the engine keeps its own per-format defaults", () => {
  assert.deepEqual(getTransformDefaults(), {});
});

test("saved settings apply, and only those", () => {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify({ image: { quality: 70 } }));
  const d = getTransformDefaults();
  assert.equal(d.image?.quality, 70);
  assert.equal(d.image?.crop, undefined);
  assert.equal(d.video?.autoDownscale, undefined);
  fs.rmSync(dir, { recursive: true, force: true });
});
