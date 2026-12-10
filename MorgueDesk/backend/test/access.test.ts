import test from "node:test";
import assert from "node:assert/strict";
import { can, canAuthenticate, isRole } from "../src/lib/access.js";
test("the system exposes exactly Administrator and Staff roles", () => {
  assert.equal(isRole("Administrator"), true);
  assert.equal(isRole("Staff"), true);
  assert.equal(isRole("admin"), false);
  assert.equal(isRole("Superuser"), false);
  assert.equal(canAuthenticate(true, "Staff"), true);
  assert.equal(canAuthenticate(false, "Staff"), false);
  assert.equal(canAuthenticate(true, "Superuser"), false);
});
test("staff operational permissions do not include administrative actions", () => {
  assert.equal(can("Staff", "deceased:write"), true);
  assert.equal(can("Staff", "release:complete"), true);
  for (const action of ["deceased:delete", "employees:manage", "storage:manage", "release:manage", "reports:read", "audit:read", "backup:manage", "settings:manage"]) {
    assert.equal(can("Staff", action), false);
    assert.equal(can("Administrator", action), true);
  }
  assert.equal(can("Staff", "release:request"), false);
});
