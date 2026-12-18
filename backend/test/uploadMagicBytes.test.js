import assert from "node:assert/strict";
import test from "node:test";
import { getMimeTypeFromMagicBytes } from "../src/middleware/uploadMiddleware.js";

test("detects JPEG, PNG, WEBP, and PDF file signatures", () => {
  assert.equal(
    getMimeTypeFromMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0])),
    "image/jpeg"
  );
  assert.equal(
    getMimeTypeFromMagicBytes(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    ),
    "image/png"
  );
  assert.equal(
    getMimeTypeFromMagicBytes(Buffer.from("RIFFxxxxWEBP", "ascii")),
    "image/webp"
  );
  assert.equal(
    getMimeTypeFromMagicBytes(Buffer.from("%PDF-1.7", "ascii")),
    "application/pdf"
  );
});

test("rejects files without an allowed signature", () => {
  assert.equal(
    getMimeTypeFromMagicBytes(Buffer.from("<html>not an image</html>")),
    null
  );
});
