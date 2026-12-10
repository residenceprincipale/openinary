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

test("saving keeps only the settings the engine reads", async () => {
  const { DEFAULT_CONFIG, mergeConfig } = await import("./transform-defaults");
  const merged = mergeConfig(DEFAULT_CONFIG, {
    image: { quality: 70 },
    branding: { title: "x" },
    video: { autoDownscale: false, format: "webm" },
  } as never);
  assert.deepEqual(merged, {
    image: { quality: 70, crop: null, gravity: null },
    video: { quality: 60, autoDownscale: false },
  });
});
