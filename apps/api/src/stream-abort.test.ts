import { strict as assert } from "node:assert";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { serve } from "@hono/node-server";
import { Hono } from "hono";

// Originals are proxied straight from S3 (serveOriginal). A browser that
// drops a video request mid-body must cancel that stream: otherwise the S3
// socket under it stays checked out, and after `maxSockets` (50) dropped
// requests every file request queues forever (nginx 504s). @hono/node-server
// < 1.19 only cancelled on a write error, never on a client that left while
// the response was waiting for "drain"; and every 1.x returned without
// cancelling when the client had already left before the handler resolved
// (a fast click-through: the browser drops the video while the API is still
// waiting on S3). 2.x cancels in both cases.
test("a client leaving mid-body cancels the response stream", async () => {
  let cancelled!: () => void;
  const cancel = new Promise<void>((resolve) => {
    cancelled = resolve;
  });

  const app = new Hono();
  app.get("/video", (c) => {
    // an endless body, like a large object: fills the socket buffer fast
    const chunk = new Uint8Array(64 * 1024);
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(chunk);
      },
      cancel() {
        cancelled();
      },
    });
    return c.body(stream, 200, { "Content-Type": "video/mp4" });
  });

  const server = serve({ fetch: app.fetch, port: 0 });
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;

  try {
    await new Promise<void>((resolve, reject) => {
      const req = request({ port, path: "/video" }, (res) => {
        // take one chunk, then stop reading (backpressure) and leave
        res.once("data", () => {
          res.pause();
          setTimeout(() => {
            req.destroy();
            resolve();
          }, 100);
        });
      });
      req.on("error", () => {});
      req.once("error", reject);
      req.end();
    });

    const timeout = new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 2000));
    assert.notEqual(await Promise.race([cancel.then(() => "cancelled" as const), timeout]), "timeout");
  } finally {
    server.close();
  }
});

test("a client gone before the handler resolves cancels the response stream", async () => {
  let cancelled!: () => void;
  const cancel = new Promise<void>((resolve) => {
    cancelled = resolve;
  });
  let clientGone!: () => void;
  const gone = new Promise<void>((resolve) => {
    clientGone = resolve;
  });

  const app = new Hono();
  app.get("/video", async (c) => {
    // the S3 GetObject round trip: the stream exists, the client leaves meanwhile
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(64 * 1024));
      },
      cancel() {
        cancelled();
      },
    });
    await gone;
    await new Promise((resolve) => setTimeout(resolve, 50));
    return c.body(stream, 200, { "Content-Type": "video/mp4" });
  });

  const server = serve({ fetch: app.fetch, port: 0 });
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;

  try {
    const req = request({ port, path: "/video" });
    req.on("error", () => {});
    req.end();
    setTimeout(() => {
      req.destroy();
      clientGone();
    }, 100);

    const timeout = new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 2000));
    assert.notEqual(await Promise.race([cancel.then(() => "cancelled" as const), timeout]), "timeout");
  } finally {
    server.close();
  }
});
