import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { createSession, setPhase } from "./src/sessions.ts";
import { registerVacationRoutes } from "./src/vacationRoutes.ts";

async function withApi(run) {
  const app = express(); app.use(express.json()); registerVacationRoutes(app);
  const server = createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}
const post = (url, body) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("public scenario state hides answers, issue submissions gate forms, and create is server-confirmed", async () => {
  await withApi(async base => {
    const session = createSession({ condition: "documentation" });
    const prefix = `${base}/api/session/${session.sessionId}`;
    let task = await (await fetch(`${prefix}/scenarios/practice-create-v1`)).json();
    assert.equal(task.scenario.id, "practice-create-v1");
    assert.equal("expectedIssueCodes" in task.scenario, false);
    assert.equal("corrected" in task, false);
    assert.equal(task.identified, false);
    let response = await post(`${prefix}/scenarios/practice-create-v1/submit`, { draft: { startDate: "2026-11-09", endDate: "2026-11-10", coverageId: "jordan", note: "" } });
    assert.equal(response.status, 409);
    response = await post(`${prefix}/scenarios/practice-create-v1/identify`, { issueCodes: ["NOTICE"] });
    assert.deepEqual(await response.json(), { correct: false });
    response = await post(`${prefix}/scenarios/practice-create-v1/identify`, { issueCodes: ["COVERAGE", "NOTICE"] });
    assert.equal((await response.json()).correct, true);
    task = await (await fetch(`${prefix}/scenarios/practice-create-v1`)).json();
    assert.deepEqual(task.corrected, { startDate: "2026-11-09", endDate: "2026-11-10", coverageId: "jordan", note: "" });
    response = await post(`${prefix}/scenarios/practice-create-v1/submit`, { draft: { startDate: "2026-11-16", endDate: "2026-11-17", coverageId: "sam", note: "" } });
    const mismatch = await response.json();
    assert.equal(response.status, 422); assert.equal(mismatch.code, "TASK_MISMATCH");
    const unchanged = await (await fetch(`${prefix}/requests`)).json(); assert.equal(unchanged.requests.length, 3);
    response = await post(`${prefix}/scenarios/practice-create-v1/submit`, { draft: task.corrected });
    const saved = await response.json();
    assert.equal(saved.taskCompleted, true); assert.equal(saved.saved.status, "pending");
    const list = await (await fetch(`${prefix}/requests`)).json(); assert.equal(list.requests[0].id, saved.saved.id);
  });
});

test("server validates forms and preserves pending edit identity", async () => {
  await withApi(async base => {
    const session = createSession({ condition: "ai" }); const prefix = `${base}/api/session/${session.sessionId}`;
    await post(`${prefix}/scenarios/practice-edit-v1/identify`, { issueCodes: ["OVERLAP"] });
    let response = await post(`${prefix}/scenarios/practice-edit-v1/submit`, { draft: { startDate: "2026-11-22", endDate: "2026-11-26", coverageId: "jordan", note: "A week away with family." } });
    assert.equal(response.status, 422);
    response = await post(`${prefix}/scenarios/practice-edit-v1/submit`, { draft: { startDate: "2026-11-16", endDate: "2026-11-17", coverageId: "jordan", note: "A week away with family." } });
    assert.equal(response.status, 422); assert.equal((await response.json()).code, "TASK_MISMATCH");
    const unchanged = await (await fetch(`${prefix}/requests`)).json();
    assert.equal(unchanged.requests.find(request => request.id === "VAC-1043").startDate, "2026-12-07");
    response = await post(`${prefix}/scenarios/practice-edit-v1/submit`, { draft: { startDate: "2026-11-16", endDate: "2026-11-20", coverageId: "jordan", note: "A week away with family." } });
    const result = await response.json(); assert.equal(result.taskCompleted, true);
    assert.equal(result.saved.id, "VAC-1043"); assert.equal(result.saved.status, "pending");
    assert.equal(result.requests.filter(request => request.id === "VAC-1043").length, 1);
  });
});

test("assessment scenarios require the server session to be in assessment", async () => {
  await withApi(async base => {
    const session = createSession({ condition: "documentation" });
    const url = `${base}/api/session/${session.sessionId}/scenarios/assessment-create-v1/identify`;
    assert.equal((await post(url, { issueCodes: ["NOTICE", "COVERAGE"] })).status, 409);
    setPhase(session.sessionId, "assessment");
    assert.equal((await (await post(url, { issueCodes: ["NOTICE", "COVERAGE"] })).json()).correct, true);
  });
});
test("each phase supports the create task followed by the pending edit task", async () => {
  await withApi(async base => {
    for (const phase of ["practice", "assessment"]) {
      const session = createSession({ condition: "documentation" });
      if (phase === "assessment") setPhase(session.sessionId, phase);
      const prefix = `${base}/api/session/${session.sessionId}`;
      const createId = `${phase}-create-v1`;
      const editId = `${phase}-edit-v1`;
      const answerCreate = await post(`${prefix}/scenarios/${createId}/identify`, { issueCodes: ["NOTICE", "COVERAGE"] });
      assert.equal((await answerCreate.json()).correct, true);
      const createTask = await (await fetch(`${prefix}/scenarios/${createId}`)).json();
      const createResult = await (await post(`${prefix}/scenarios/${createId}/submit`, { draft: createTask.corrected })).json();
      assert.equal(createResult.taskCompleted, true);

      const answerEdit = await post(`${prefix}/scenarios/${editId}/identify`, { issueCodes: ["OVERLAP"] });
      assert.equal((await answerEdit.json()).correct, true);
      const editTask = await (await fetch(`${prefix}/scenarios/${editId}`)).json();
      const editResult = await (await post(`${prefix}/scenarios/${editId}/submit`, { draft: editTask.corrected })).json();
      assert.equal(editResult.taskCompleted, true);
      assert.equal(editResult.saved.id, "VAC-1043");
    }
  });
});