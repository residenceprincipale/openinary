import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

// The Docker images serve the static dashboard and the API behind one nginx.
// Any /api/* the API answers must reach it: past this catch-all the request
// would get the dashboard's files. Better Auth keeps its /api/auth prefix.
for (const conf of ["docker/nginx.conf", "docker/nginx.split.conf"]) {
  const nginx = read(conf);
  const block = (location: string) => {
    const start = nginx.indexOf(`location ${location} {`);
    return start < 0 ? "" : nginx.slice(start, nginx.indexOf("}", start));
  };

  test(`${conf} forwards /api/* to the API, /api/auth/* with its prefix`, () => {
    assert.match(block("/api/"), /proxy_pass http:\/\/api_backend\/;/);
    assert.match(block("/api/auth/"), /proxy_pass http:\/\/api_backend;/);
  });

  test(`${conf} serves index.html for dashboard pages and originals for the rest`, () => {
    const pages = new RegExp(nginx.match(/location ~ (\S+) \{\s+root \/app\/web;/)![1]);
    const routes = [...read("apps/web/src/router.tsx").matchAll(/(?:path: |page\(|toAssets\()"(\/[^"]*)"/g)].map((m) => m[1]);
    assert.ok(routes.length > 10);
    for (const route of routes) assert.match(route, pages);
    for (const original of ["/photos/a.jpg", "/a.jpg", "/setup.mp3"]) assert.doesNotMatch(original, pages);
    assert.match(block("/"), /try_files \$uri @api_raw;/);
    assert.match(block("/assets/"), /try_files \$uri @api_raw;/);
    assert.match(block("@api_raw"), /proxy_pass http:\/\/api_backend;/);
  });
}
