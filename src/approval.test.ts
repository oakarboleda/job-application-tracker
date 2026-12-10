import assert from "node:assert/strict";
import { test } from "node:test";
import { isApproved, isHidden } from "./approval.js";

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

test("hidden status is recognized and never approved", () => {
  for (const value of ["hidden", "Hidden", "archived", "do not use", "don't use"]) {
    assert.equal(isHidden(value), true, value);
    assert.equal(isApproved(value), false, value);
  }
  assert.equal(isHidden("approved"), false);
  assert.equal(isHidden(""), false);
});
