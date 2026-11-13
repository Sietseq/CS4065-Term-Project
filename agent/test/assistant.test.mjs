import test from "node:test";
import assert from "node:assert/strict";
import { AIMessage, fakeModel } from "langchain";
import { createSeedRequests } from "@contoso/shared";
import { AssessmentAssistanceError, createAssistant } from "../src/assistant.ts";
import { loadAgentConfig } from "../src/config.ts";
import { createTools } from "../src/tools.ts";

const config = (overrides = {}) => ({ ...loadAgentConfig({}), ...overrides });

/** A retriever with fixed results, so tests never load an embedding model or touch the disk. */
function stubRetriever(hits = [{ id: "policy#dates", source: "Vacation policy", heading: "Plan your time off", text: "Start at least 5 calendar days after the reference date.", score: 0.81 }]) {
  const remembered = [];
  return {
    backend: "json",
    remembered,
    async search() { return hits; },
    async remember(record) { remembered.push(record); },
    async count() { return hits.length; },
    async close() {},
  };
}

const collect = async stream => {
  const events = [];
  for await (const event of stream) events.push(event);
  return events;
};

const state = () => ({
  screen: "form",
  draft: { startDate: "2026-12-07", endDate: "2026-12-11", coverageId: "" },
  requests: createSeedRequests(),
  lastValidationCodes: ["OVERLAP"],
});

test("assistance is refused during assessment and never reaches the model", async () => {
  const model = fakeModel().respond(new AIMessage("this must not be sent"));
  const assistant = await createAssistant({ config: config(), model, retriever: stubRetriever() });
  const request = { sessionId: "s1", phase: "assessment", trigger: "question", message: "what is the notice period?", history: [] };

  await assert.rejects(() => assistant.reply(request), AssessmentAssistanceError);
  await assert.rejects(() => collect(assistant.stream(request)), AssessmentAssistanceError);
  assert.equal(model.callCount, 0, "the model must not be called for an assessment session");
  await assistant.close();
});

test("assessment is refused even when no provider is configured", async () => {
  // Regression: a credential pre-flight check once ran before the phase check, so an assessment
  // request reported "no API key" instead of refusing assistance. The phase decision must not
  // depend on configuration.
  const previous = process.env;
  const noKeys = { ...process.env };
  delete noKeys.OPENAI_API_KEY;
  delete noKeys.ANTHROPIC_API_KEY;
  delete noKeys.GOOGLE_API_KEY;
  delete noKeys.GEMINI_API_KEY;
  process.env = noKeys;
  try {
    // No model injected, so the credential path is live; the retriever stub keeps it offline.
    const assistant = await createAssistant({ config: config(), retriever: stubRetriever() });
    await assert.rejects(
      () => assistant.reply({ sessionId: "s0", phase: "assessment", trigger: "question", message: "help", history: [] }),
      AssessmentAssistanceError,
    );
    await assistant.close();
  } finally {
    process.env = previous;
  }
});

test("the assistant has no tool that can change a request", () => {
  const tools = createTools({ retriever: stubRetriever(), state: state(), topK: 4, collector: { record() {} } });
  const names = tools.map(tool => tool.name).sort();
  assert.deepEqual(names, ["check_dates", "explain_validation_error", "get_leave_summary", "search_onboarding_docs"]);
  for (const name of names) {
    assert.doesNotMatch(name, /submit|save|create|update|edit|delete|cancel|approve/,
      `"${name}" sounds like it mutates state; the assistant must be explanation-only`);
  }
});

test("check_dates previews validation without saving and says so", async () => {
  const tools = createTools({ retriever: stubRetriever(), state: state(), topK: 4, collector: { record() {} } });
  const checkDates = tools.find(tool => tool.name === "check_dates");

  // These dates overlap the pending seed request VAC-1043 (2026-12-07..2026-12-11).
  const overlapping = await checkDates.invoke({ startDate: "2026-12-08", endDate: "2026-12-09", coverageId: "jordan" });
  assert.match(overlapping, /rejected/i);
  assert.match(overlapping, /OVERLAP/);
  assert.match(overlapping, /nothing has been submitted/i);

  const fine = await checkDates.invoke({ startDate: "2027-01-11", endDate: "2027-01-15", coverageId: "jordan" });
  assert.match(fine, /accepted/i);
  assert.match(fine, /5/, "should report the number of leave days");

  // The seed scenario is unchanged: the tool is a pure preview.
  assert.deepEqual(createSeedRequests().map(request => request.id), ["VAC-1043", "VAC-1042", "VAC-1041"]);
});

test("the agent path streams tokens, reports tool use, and returns citations", async () => {
  const model = fakeModel()
    .respondWithTools([{ name: "search_onboarding_docs", args: { query: "notice period" } }])
    .respond(new AIMessage("Your start date has to be at least five calendar days after 2 November 2026."));
  const assistant = await createAssistant({ config: config({ mode: "agent" }), model, retriever: stubRetriever() });

  const events = await collect(assistant.stream({
    sessionId: "s2", phase: "practice", trigger: "question", message: "how much notice do I need?", history: [], state: state(),
  }));

  const done = events.at(-1);
  assert.equal(done.type, "done");
  assert.match(done.reply.text, /five calendar days/);
  assert.ok(events.some(event => event.type === "token"), "no tokens were streamed");
  assert.deepEqual(done.reply.toolsUsed, ["search_onboarding_docs"]);
  assert.deepEqual(done.reply.citations.map(citation => citation.id), ["policy#dates"]);
  assert.equal(done.reply.mode, "agent");
  assert.equal(done.reply.fallback, false);
  assert.ok(done.reply.latencyMs >= 0);
  await assistant.close();
});

test("the chain path answers in one model call with pre-retrieved citations", async () => {
  const model = fakeModel().respond(new AIMessage("Pick a colleague other than yourself in the coverage field."));
  const assistant = await createAssistant({ config: config({ mode: "chain" }), model, retriever: stubRetriever() });

  const reply = await assistant.reply({
    sessionId: "s3", phase: "practice", trigger: "question", message: "who can cover for me?", history: [], state: state(),
  });

  assert.equal(model.callCount, 1, "chain mode must make exactly one model call");
  assert.equal(reply.mode, "chain");
  assert.deepEqual(reply.toolsUsed, []);
  assert.deepEqual(reply.citations.map(citation => citation.id), ["policy#dates"]);
  // Chain mode puts the retrieved passages in the system prompt.
  const [messages] = model.calls.at(0).messages ? [model.calls.at(0).messages] : [model.calls.at(0)];
  const system = JSON.stringify(messages);
  assert.match(system, /Handbook passages retrieved/);
  await assistant.close();
});

test("participant text is bounded and stripped of control characters before it reaches the model", async () => {
  const model = fakeModel().respond(new AIMessage("ok"));
  const assistant = await createAssistant({ config: config({ mode: "chain" }), model, retriever: stubRetriever() });

  await assistant.reply({
    sessionId: "s4",
    phase: "practice",
    trigger: "question",
    message: `${"x".repeat(5_000)}\u0007\u0000 tail`,
    history: [],
  });

  const sent = JSON.stringify(model.calls.at(0));
  const longest = sent.match(/x+/g).sort((a, b) => b.length - a.length)[0];
  assert.equal(longest.length, 2_000, "message should be truncated to the 2000 character bound");
  assert.doesNotMatch(sent, /\u0007|\u0000/, "control characters must be stripped");
  await assistant.close();
});

test("only the configured number of recent turns is replayed", async () => {
  const model = fakeModel().respond(new AIMessage("ok"));
  const assistant = await createAssistant({ config: config({ mode: "chain", historyTurns: 2 }), model, retriever: stubRetriever() });

  await assistant.reply({
    sessionId: "s5",
    phase: "practice",
    trigger: "question",
    message: "and now?",
    history: [
      { role: "user", content: "OLDEST-TURN" },
      { role: "assistant", content: "middle answer" },
      { role: "user", content: "NEWEST-TURN" },
    ],
  });

  const sent = JSON.stringify(model.calls.at(0));
  assert.doesNotMatch(sent, /OLDEST-TURN/, "history should be bounded to the configured number of turns");
  assert.match(sent, /NEWEST-TURN/);
});

test("automatic hints carry an instruction even though the participant typed nothing", async () => {
  const model = fakeModel().respond(new AIMessage("Change your start date."));
  const assistant = await createAssistant({ config: config({ mode: "chain" }), model, retriever: stubRetriever() });

  await assistant.reply({
    sessionId: "s6", phase: "practice", trigger: "error_hint", message: "", history: [], state: state(),
  });

  const sent = JSON.stringify(model.calls.at(0));
  assert.match(sent, /failed validation with: OVERLAP/);
  assert.match(sent, /triggered automatically/);
  await assistant.close();
});

test("conversation memory is off unless deliberately configured", async () => {
  const offRetriever = stubRetriever();
  const off = await createAssistant({ config: config({ mode: "chain" }), model: fakeModel().respond(new AIMessage("a")), retriever: offRetriever });
  await off.reply({ sessionId: "s7", phase: "practice", trigger: "question", message: "hello", history: [] });
  assert.equal(offRetriever.remembered.length, 0, "conversations must not be stored by default");

  const onRetriever = stubRetriever();
  const on = await createAssistant({
    config: config({ mode: "chain", conversationMemory: true }),
    model: fakeModel().respond(new AIMessage("b")),
    retriever: onRetriever,
  });
  await on.reply({ sessionId: "s8", phase: "practice", trigger: "question", message: "hello", history: [] });
  assert.equal(onRetriever.remembered.length, 1);
  assert.match(onRetriever.remembered[0].id, /^s8:/);
});
