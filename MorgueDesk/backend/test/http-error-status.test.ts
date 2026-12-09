import test from "node:test";
import assert from "node:assert/strict";
import { getHttpErrorStatus } from "../src/lib/http-error-status.js";

test("keeps valid HTTP error status codes", () => {
  assert.equal(getHttpErrorStatus({ status: 400 }), 400);
  assert.equal(getHttpErrorStatus({ statusCode: 404 }), 404);
});

test("falls back to 500 for symbolic or invalid status values", () => {
  assert.equal(getHttpErrorStatus({ status: "INTERNAL_SERVER_ERROR", statusCode: 500 }), 500);
  assert.equal(getHttpErrorStatus({ status: "INTERNAL_SERVER_ERROR" }), 500);
  assert.equal(getHttpErrorStatus({ status: 200 }), 500);
  assert.equal(getHttpErrorStatus(null), 500);
});

test("maps multipart upload limits to client error statuses", () => {
  assert.equal(getHttpErrorStatus({ name: "MulterError", code: "LIMIT_FILE_SIZE" }), 413);
  assert.equal(getHttpErrorStatus({ name: "MulterError", code: "LIMIT_UNEXPECTED_FILE" }), 400);
});

test("maps database constraint and missing file error codes", () => {
  assert.equal(getHttpErrorStatus({ code: "ENOENT" }), 404);
  assert.equal(getHttpErrorStatus({ code: "23505" }), 409);
  assert.equal(getHttpErrorStatus({ cause: { code: "23505" } }), 409);
  assert.equal(getHttpErrorStatus({ cause: { code: "22P02" } }), 400);
  assert.equal(getHttpErrorStatus({ cause: { code: "23503" } }), 400);
});
