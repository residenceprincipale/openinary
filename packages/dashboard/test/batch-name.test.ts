import assert from "node:assert/strict";
import { test } from "node:test";

import { batchName } from "../src/v31/assets/format";

test("numbers a series and keeps each extension", () => {
  const r = { mode: "number", prefix: "shoot", start: 1, digits: 3 } as const;
  assert.equal(batchName("IMG_8812.JPG", 0, r), "shoot_001.JPG");
  assert.equal(batchName("clip.mp4", 11, r), "shoot_012.mp4");
  assert.equal(batchName("README", 0, { ...r, prefix: "" }), "001");
});

test("find and replace touches the base name only", () => {
  const r = { mode: "replace", find: "jpg", replace: "x" } as const;
  assert.equal(batchName("jpg-jpg.jpg", 0, r), "x-x.jpg");
  assert.equal(batchName("a.png", 0, { ...r, find: "" }), "a.png");
});

test("adds text before or after the base name", () => {
  assert.equal(batchName("a.b.webp", 0, { mode: "add", text: "v2-", before: true }), "v2-a.b.webp");
  assert.equal(batchName(".env", 0, { mode: "add", text: "-old", before: false }), ".env-old");
});
