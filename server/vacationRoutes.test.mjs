import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { createSession, setPhase } from "./src/sessions.ts";
import { registerVacationRoutes } from "./src/vacationRoutes.ts";
import { containsScenarioQuestion, registerAssistantRoutes } from "./src/assistantRoutes.ts";

async function withApi(run) {
  const app = express(); app.use(express.json()); registerVacationRoutes(app);
  registerAssistantRoutes(app);
  const server = createServer(app);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}
const post = (url, body) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("a full active question gets the coaching reply; excerpts and policy questions are allowed", async () => withApi(async base => {
  const { sessionId } = createSession({ condition: "ai" });
  const { scenario } = await (await fetch(base + "/api/session/" + sessionId + "/current")).json();
  const message = "Answer this: " + scenario.prompt.toUpperCase().replaceAll(" ", "\n") + " Which boxes?";
  const response = await post(base + "/api/assistant/chat", { sessionId, message });
  assert.equal(response.status, 200);
  assert.match(await response.text(), /event: done[\s\S]*Try the question yourself first/);
  assert.equal(containsScenarioQuestion(scenario.prompt.split(".")[0], scenario.prompt), false);
  assert.equal(containsScenarioQuestion("How do I choose coverage for my family trip?", scenario.prompt), false);
}));

for (const condition of ["documentation", "ai"]) {
  test(condition + " practice and independent evaluation", async () => withApi(async base => {
    const { VACATION_SCENARIOS } = await import("@contoso/shared/scenarios");
    const { createSeedRequests } = await import("@contoso/shared");
    const session = createSession({ condition });
    const prefix = base + "/api/session/" + session.sessionId;
    const read = async path => (await fetch(prefix + path)).json();
    const ratings = { ease: 5, helpfulness: 7, satisfaction: 6, comment: "" };
    for (const phase of ["practice", "assessment"]) {
      setPhase(session.sessionId, phase);
      const bank = VACATION_SCENARIOS.filter(task => task.phase === phase);
      assert.equal(bank.length, 4);
      for (const [index, task] of bank.entries()) {
        const state = await read("/current");
        assert.equal(state.index, index); assert.equal(state.scenario.id, task.id);
        assert.deepEqual(state.requests, createSeedRequests());
        assert.equal("expectedSaved" in state.scenario, false);
        assert.equal("brief" in state.scenario, false);
        assert.equal((await fetch(prefix + "/results")).status, 409);
        const path = prefix + "/scenarios/" + task.id;
        const start = pageId => post(path + "/begin", { pageId });
        assert.equal((await start("first-page")).status, 409);
        const first = await post(path + "/identify", { issueCodes: phase === "assessment" && index === 1 ? task.expectedIssueCodes : [] });
        assert.deepEqual(await first.json(), { accepted: phase === "assessment" });
        const second = await post(path + "/identify", { issueCodes: task.expectedIssueCodes });
        assert.deepEqual(await second.json(), { accepted: true });
        assert.equal((await start("first-page")).status, phase === "assessment" ? 200 : 409);
        if (phase === "assessment") {
          assert.equal((await start(index === 3 ? "reloaded-page" : "first-page")).status, 200);
        }
        const badAttempt = { draft: task.initial, editingId: task.requestId, attemptId: "one-attempt" };
        const invalid = await post(path + "/submit", badAttempt);
        assert.equal(invalid.status, 422);
        assert.equal((await post(path + "/submit", badAttempt)).status, 422);
        if (phase === "assessment" && index === 1) {
          assert.equal((await post(path + "/skip", { reviewFailures: 2 })).status, 200); continue;
        }
        const draft = { ...task.corrected };
        if (phase === "assessment" && index === 2) draft.coverageId = "sam";
        const saved = await post(path + "/submit", { draft, editingId: task.requestId });
        assert.equal(saved.status, 200);
        if (task.requestId) assert.equal((await saved.json()).saved.id, task.requestId);
        assert.equal((await post(path + "/submit", { draft })).status, 409);
      }
      if (phase === "practice") assert.equal((await post(prefix + "/questionnaire", ratings)).status, 400);
    }
    assert.equal((await post(prefix + "/questionnaire", ratings)).status, 200);
    const report = await read("/results");
    assert.equal(report.condition, condition);
    assert.deepEqual(report.questionnaire, ratings);
    assert.deepEqual(report.scenarios.map(s => s.task), ["correct", "skipped", "incorrect", "correct"]);
    assert.deepEqual(report.scenarios.map(s => s.validationFailures), [1, 3, 1, 1]);
    assert.deepEqual(report.scenarios.map(s => s.incorrectSaves), [0, 0, 1, 0]);
    assert.deepEqual(report.scenarios.map(s => s.totalMistakes), [1, 3, 2, 1]);
    for (const row of report.scenarios.slice(0, 3)) {
      assert.equal(row.timingInterrupted, false);
      assert.ok(typeof row.elapsedSeconds === "number" && row.elapsedSeconds >= 0);
    }
    assert.equal(report.scenarios[3].timingInterrupted, true);
    assert.equal(report.scenarios[3].elapsedSeconds, null);
    assert.equal(report.totalTasks, 4); assert.equal(report.tasksCorrect, 2); assert.equal(report.taskAccuracy, 50);
    assert.equal(report.totalQuestions, 4); assert.equal(report.policiesCorrect, 1); assert.equal(report.policyAccuracy, 25);
  }));
}
