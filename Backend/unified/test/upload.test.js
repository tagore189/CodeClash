import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { uploadImage } from "../src/middleware/upload.js";

async function runImageValidation(bytes, mimeType) {
  const filePath = path.join(os.tmpdir(), `codeclash-upload-${randomUUID()}.bin`);
  await writeFile(filePath, bytes);
  const response = {
    locals: { requestId: "test-request" },
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let nextCalled = false;
  const middleware = uploadImage("image")[1];
  await middleware({
    file: { path: filePath, mimetype: mimeType, size: bytes.length },
  }, response, () => { nextCalled = true; });
  return { filePath, response, nextCalled };
}

test("image upload validation accepts matching bounded raster headers", async () => {
  const png = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
  png.writeUInt32BE(1, 16);
  png.writeUInt32BE(1, 20);
  const result = await runImageValidation(png, "image/png");
  assert.equal(result.nextCalled, true);
  assert.equal(result.response.statusCode, 200);
  await unlink(result.filePath);
});

test("image upload validation rejects spoofed image MIME types and removes the file", async () => {
  const result = await runImageValidation(Buffer.from("<svg onload=alert(1)>"), "image/png");
  assert.equal(result.nextCalled, false);
  assert.equal(result.response.statusCode, 400);
  assert.equal(result.response.body.requestId, "test-request");
  await assert.rejects(() => unlink(result.filePath), { code: "ENOENT" });
});
