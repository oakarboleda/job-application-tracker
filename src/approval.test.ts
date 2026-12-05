import assert from "node:assert/strict";
import { test } from "node:test";
import { isApproved } from "./approval.js";

test("approval fails closed for non-approved states", () => {
  for (const value of [
    "",
    " ",
    "Review",
    "Draft",
    "Source-supported",
    "Approval pending",
    "Not approved",
    "pending",
    "no",
    "false",
    "FALSE",
  ]) {
    assert.equal(isApproved(value), false, value);
  }
});

test("approval accepts explicit Yes and Approved", () => {
  assert.equal(isApproved("Yes"), true);
  assert.equal(isApproved("yes"), true);
  assert.equal(isApproved("Approved"), true);
  assert.equal(isApproved(" approved "), true);
});

test("approval accepts Google Sheets checkbox TRUE", () => {
  assert.equal(isApproved("true"), true);
  assert.equal(isApproved("TRUE"), true);
  assert.equal(isApproved(" True "), true);
});
