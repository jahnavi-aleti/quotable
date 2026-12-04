import assert from "node:assert/strict";
import test from "node:test";
import { parseFeedbackCsv } from "./parse-feedback-csv.ts";

const header = "id,text,date,rating,source,user_type";

test("accepts a valid row and keeps optional fields empty", () => {
  const result = parseFeedbackCsv(
    `${header}\nm1,"The button just spins.",2026-11-02,,app store,\n`,
  );

  assert.equal(result.fileError, null);
  assert.equal(result.accepted.length, 1);
  assert.equal(result.rejected.length, 0);
  assert.deepEqual(result.accepted[0], {
    row: 2,
    id: "m1",
    text: "The button just spins.",
    date: "2026-11-02",
    rating: null,
    source: "app store",
    userType: null,
  });
});

test("skips empty rows and rejects invalid ones", () => {
  const result = parseFeedbackCsv(
    [
      header,
      "m1,Charged twice,2026-11-03,1,support,shopper",
      ",,,,,",
      "m1,Duplicate id,2026-11-04,2,support,shopper",
      "m2,Bad day,2026-02-31,2,support,shopper",
      "m3,Bad score,2026-11-05,9,support,shopper",
      ",Missing id,2026-11-06,3,support,",
      "m4,Missing source,2026-11-06,3,,",
    ].join("\n"),
  );

  assert.equal(result.skippedEmpty, 1);
  assert.equal(result.accepted.length, 1);
  assert.equal(result.accepted[0].id, "m1");
  assert.deepEqual(
    result.rejected.map((row) => row.reason),
    [
      "duplicate id in this file",
      "date must be YYYY-MM-DD",
      "rating must be a whole number from 1 to 5",
      "id is required",
      "source is required",
    ],
  );
});

test("rejects a file that is missing a required column", () => {
  const result = parseFeedbackCsv("id,text,date\nm1,Hello,2026-11-02\n");
  assert.equal(result.fileError, "Missing required column: source.");
  assert.equal(result.accepted.length, 0);
});
