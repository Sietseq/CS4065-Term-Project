import test from "node:test";
import assert from "node:assert/strict";
import { calendarDay, countWeekdays, validateVacation, reservedDays, saveVacation, createSeedRequests, STUDY_POLICY } from "./src/policy.ts";

const draft = (overrides = {}) => ({ startDate: "2026-11-16", endDate: "2026-11-18", coverageId: "jordan", note: "", ...overrides });
const codes = (value, requests = [], editingId, policy) => validateVacation(value, requests, editingId, policy).map(issue => issue.code);

test("date-only arithmetic handles invalid dates, DST, leap day, and year boundaries", () => {
  assert.equal(calendarDay("2026-02-30"), null);
  assert.equal(calendarDay("2026-2-03"), null);
  assert.notEqual(calendarDay("2028-02-29"), null);
  assert.equal(countWeekdays("2026-10-30", "2026-11-02"), 2);
  assert.equal(countWeekdays("2026-12-31", "2027-01-04"), 3);
  assert.equal(countWeekdays("2028-02-28", "2028-03-01"), 3);
  assert.equal(countWeekdays("2026-11-07", "2026-11-08"), 0);
  assert.equal(countWeekdays("2026-11-09", "2026-11-08"), 0);
  assert.equal(countWeekdays("bad", "2026-11-08"), 0);
});
test("notice boundary is inclusive and reference date is configurable", () => {
  assert.ok(codes(draft({ startDate: "2026-11-06" })).includes("NOTICE"));
  assert.ok(!codes(draft({ startDate: "2026-11-07" })).includes("NOTICE"));
  assert.ok(codes(draft(), [], undefined, { ...STUDY_POLICY, referenceDate: "2026-11-12" }).includes("NOTICE"));
});
test("invalid and reversed dates, weekend-only periods, and invalid coverage are rejected", () => {
  assert.ok(codes(draft({ startDate: "" })).includes("DATE"));
  assert.ok(codes(draft({ endDate: "2026-11-15" })).includes("ORDER"));
  assert.ok(codes(draft({ startDate: "2026-11-07", endDate: "2026-11-08" })).includes("WEEKDAYS"));
  for (const coverageId of ["", "alex", "unknown"]) assert.ok(codes(draft({ coverageId })).includes("COVERAGE"));
});
test("overlap is inclusive, includes weekends, and ignores rejected requests", () => {
  const seed = createSeedRequests();
  assert.deepEqual(codes(draft(), seed), []);
  assert.ok(codes(draft({ startDate: "2026-11-25", endDate: "2026-11-26" }), seed).includes("OVERLAP"));
  const weekend = [{ ...draft({ startDate: "2026-11-13", endDate: "2026-11-16" }), id: "weekend", status: "pending" }];
  assert.ok(codes(draft({ startDate: "2026-11-15", endDate: "2026-11-17" }), weekend).includes("OVERLAP"));
});
test("balance permits exact remaining days but rejects one day more", () => {
  const requests = [{ ...draft({ startDate: "2026-12-01", endDate: "2026-12-30" }), id: "reserved", status: "approved" }];
  assert.equal(reservedDays(requests), 22);
  assert.deepEqual(codes(draft(), requests), []);
  assert.ok(codes(draft({ endDate: "2026-11-19" }), requests).includes("BALANCE"));
  assert.equal(reservedDays(createSeedRequests()), 8);
});
test("editing excludes original balance and overlap while preserving identity and pending status", () => {
  const original = { ...draft({ startDate: "2026-11-09", endDate: "2026-12-11" }), id: "original", status: "pending" };
  assert.equal(reservedDays([original]), 25);
  const result = saveVacation([original], { ...original, endDate: "2026-12-10" }, "ignored", "original");
  assert.deepEqual(result.issues, []);
  assert.equal(result.requests[0].id, "original");
  assert.equal(result.requests[0].status, "pending");
  assert.equal(reservedDays(result.requests), 24);
  assert.equal(original.endDate, "2026-12-11");
});
test("approved, rejected, and missing requests cannot be edited", () => {
  for (const id of ["VAC-1042", "VAC-1041", "missing"]) {
    const seed = createSeedRequests(), result = saveVacation(seed, draft(), "ignored", id);
    assert.ok(result.issues.some(issue => issue.code === "NOT_EDITABLE"));
    assert.equal(result.requests, seed);
  }
});
test("create, review validation, and edit form a repeatable in-memory flow", () => {
  const seed = createSeedRequests(), created = saveVacation(seed, draft(), "VAC-new");
  assert.deepEqual(created.issues, []);
  assert.equal(created.requests.length, 4);
  assert.equal(reservedDays(created.requests), 11);
  const edited = saveVacation(created.requests, draft({ endDate: "2026-11-19" }), "ignored", "VAC-new");
  assert.deepEqual(edited.issues, []);
  assert.equal(edited.requests.length, 4);
  assert.equal(reservedDays(edited.requests), 12);
  assert.equal(edited.requests.find(request => request.id === "VAC-new").endDate, "2026-11-19");
  const invalid = saveVacation(edited.requests, draft({ startDate: "2026-11-23", endDate: "2026-11-25" }), "bad");
  assert.equal(invalid.requests, edited.requests);
  assert.ok(invalid.issues.some(issue => issue.code === "OVERLAP"));
  assert.deepEqual(createSeedRequests(), seed);
});

import { VACATION_SCENARIOS, scenarioIssuesAreCorrect } from "./src/scenarios.ts";

test("scenario issue scoring requires an exact match and permits retries", () => {
  const scenario = VACATION_SCENARIOS.find(item => item.id === "practice-create-v1");
  assert.ok(scenario);
  assert.equal(scenarioIssuesAreCorrect(scenario, ["NOTICE"]), false);
  assert.equal(scenarioIssuesAreCorrect(scenario, ["NOTICE", "COVERAGE", "BALANCE"]), false);
  assert.equal(scenarioIssuesAreCorrect(scenario, ["COVERAGE", "NOTICE"]), true);
  assert.equal(scenarioIssuesAreCorrect(scenario, ["NOTICE", "NOTICE", "COVERAGE"]), false);
});

test("scenario definitions cover both modes and phases with valid corrected details", () => {
  assert.equal(VACATION_SCENARIOS.length, 4);
  assert.deepEqual(new Set(VACATION_SCENARIOS.map(item => item.mode)), new Set(["create", "edit"]));
  assert.deepEqual(new Set(VACATION_SCENARIOS.map(item => item.phase)), new Set(["practice", "assessment"]));
  for (const scenario of VACATION_SCENARIOS) {
    const seed = createSeedRequests();
    const editId = scenario.mode === "edit" ? scenario.requestId : undefined;
    assert.ok(editId === undefined || seed.some(request => request.id === editId && request.status === "pending"));
    assert.deepEqual(validateVacation(scenario.initial, seed, editId).map(issue => issue.code).sort(), [...scenario.expectedIssueCodes].sort());
    assert.deepEqual(validateVacation(scenario.corrected, seed, editId), []);
    assert.deepEqual([scenario.expectedSaved.startDate, scenario.expectedSaved.endDate, scenario.expectedSaved.coverageId, scenario.expectedSaved.status], [scenario.corrected.startDate, scenario.corrected.endDate, scenario.corrected.coverageId, 'pending']);
  }
});

test("create and edit scenarios can be completed sequentially in both phases", () => {
  for (const phase of ["practice", "assessment"]) {
    const create = VACATION_SCENARIOS.find(item => item.phase === phase && item.mode === "create");
    const edit = VACATION_SCENARIOS.find(item => item.phase === phase && item.mode === "edit");
    assert.ok(create && edit?.requestId);
    const created = saveVacation(createSeedRequests(), create.corrected, "VAC-created-task");
    assert.deepEqual(created.issues, []);
    const edited = saveVacation(created.requests, edit.corrected, "ignored", edit.requestId);
    assert.deepEqual(edited.issues, []);
    assert.equal(edited.requests.find(request => request.id === edit.requestId).startDate, edit.corrected.startDate);
  }
});
test("scenario questions state the reference date and relevant request context explicitly", () => {
  for (const scenario of VACATION_SCENARIOS) {
    assert.ok(scenario.prompt.includes("November 2, 2026"));
    if (scenario.mode === "create") {
      assert.ok(scenario.prompt.includes("17 days available"));
      assert.ok(scenario.prompt.includes("Alex Morgan"));
    } else {
      assert.ok(scenario.prompt.includes("VAC-1043 is pending for December 7-11, 2026"));
      assert.ok(scenario.prompt.includes("VAC-1042 is approved for November 23-25"));
      assert.ok(scenario.prompt.includes("VAC-1041 is rejected for November 16-17"));
      assert.ok(scenario.prompt.includes("15 days"));
      assert.ok(scenario.prompt.includes("20 days available for the replacement"));
      assert.ok(scenario.prompt.includes("Jordan Lee"));
    }
  }
});