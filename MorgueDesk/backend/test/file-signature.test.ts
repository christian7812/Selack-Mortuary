import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { hasValidFileSignature } from "../src/lib/file-signature.js";

test("hasValidFileSignature validates PDF, PNG, and JPEG magic bytes and rejects mismatches", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "morguedesk-sig-"));
  try {
    const pdfPath = path.join(dir, "doc.pdf");
    const pngPath = path.join(dir, "img.png");
    const jpgPath = path.join(dir, "img.jpg");
    const shortPath = path.join(dir, "short.bin");

    await writeFile(pdfPath, Buffer.from("%PDF-1.7\n"));
    await writeFile(pngPath, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]));
    await writeFile(jpgPath, Buffer.from([255, 216, 255, 224]));
    await writeFile(shortPath, Buffer.from("hi"));

    assert.equal(await hasValidFileSignature(pdfPath, "application/pdf"), true);
    assert.equal(await hasValidFileSignature(pngPath, "image/png"), true);
    assert.equal(await hasValidFileSignature(jpgPath, "image/jpeg"), true);

    assert.equal(await hasValidFileSignature(pdfPath, "image/png"), false);
    assert.equal(await hasValidFileSignature(pngPath, "application/pdf"), false);
    assert.equal(await hasValidFileSignature(shortPath, "application/pdf"), false);
    assert.equal(await hasValidFileSignature(jpgPath, "image/gif"), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
