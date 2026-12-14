import assert from "node:assert/strict";
import test from "node:test";
import { messageFileFormat } from "../lib/message-files.ts";

test("message attachments use the allowed MIME type and canonical extension", () => {
  assert.deepEqual(messageFileFormat(new Blob(["fixture"], { type: "audio/ogg; codecs=opus" }), "audio"),
    { extension: "ogg", contentType: "audio/ogg" });
  assert.deepEqual(messageFileFormat(new Blob(["fixture"], { type: "application/pdf" }), "document"),
    { extension: "pdf", contentType: "application/octet-stream" });
  assert.equal(messageFileFormat(new Blob(["<svg/>"], { type: "image/svg+xml" }), "image").error,
    "This attachment format is not supported.");
  assert.equal(messageFileFormat(new Blob(["<html>"], { type: "text/html" }), "document").error,
    "This attachment format is not supported.");
});

test("message attachment size validation includes the exact Storage limit", () => {
  const limit = 50 * 1024 * 1024;
  assert.equal(messageFileFormat({ type: "video/mp4", size: 0 }, "video").error, "This attachment is empty.");
  assert.equal(messageFileFormat({ type: "video/mp4", size: limit }, "video").extension, "mp4");
  assert.equal(messageFileFormat({ type: "video/mp4", size: limit + 1 }, "video").error,
    "Attachments must be 50 MiB or smaller.");
});
