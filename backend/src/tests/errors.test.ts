import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getHttpStatus, HttpError } from "../errors";

describe("HTTP error status mapping", () => {
  it("uses explicit application status codes", () => {
    assert.equal(getHttpStatus(new HttpError(404, "Not found")), 404);
  });

  it("maps Prisma conflicts and missing related records", () => {
    assert.equal(getHttpStatus({ code: "P2002" }), 409);
    assert.equal(getHttpStatus({ code: "P2003" }), 404);
    assert.equal(getHttpStatus({ code: "P2025" }), 404);
  });

  it("maps provider outages and hides unknown errors as server failures", () => {
    assert.equal(getHttpStatus({ status: 503 }), 503);
    assert.equal(getHttpStatus({ status: 400 }), 400);
    assert.equal(getHttpStatus(new Error("internal")), 500);
  });
});
