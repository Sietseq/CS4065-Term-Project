import { useEffect, useState } from "react";
import type { StudyPhase } from "@contoso/shared";
import type { VacationPortalController } from "../../hooks/useVacationPortal";
import { VacationScreens } from "../vacation/VacationScreens";
import { attrs } from "../vacation/utils";
import {
  beginEvaluationTask,
  fetchScenarioState,
  skipScenario,
  submitScenarioAnswer,
  type ScenarioTaskState,
} from "./scenarioApi";
import { EvaluationEnd } from "./EvaluationEnd";

export function ScenarioExperience({
  portal,
  sessionId,
  phase,
}: {
  portal: VacationPortalController;
  sessionId: string | null;
  phase: StudyPhase;
}) {
  const [state, setState] = useState<ScenarioTaskState>();
  const [revision, setRevision] = useState(0);
  const [codes, setCodes] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const reload = () => setRevision((n) => n + 1);
  useEffect(() => {
    let active = true;
    if (!sessionId) return;
    setState(undefined);
    setMessage("");
    setCodes([]);
    void fetchScenarioState(sessionId)
      .then((next) => {
        if (active) {
          portal.resetScenario(next.requests);
          setState(next);
        }
      })
      .catch(() => {
        if (active) setMessage("Could not load your scenario.");
      });
    return () => {
      active = false;
    };
  }, [sessionId, revision]);
  const scenario = state?.scenario;
  const [timedTask, setTimedTask] = useState("");
  const assignmentId = state?.answered ? scenario?.id : undefined;
  useEffect(() => {
    if (phase !== "assessment" || !assignmentId || !sessionId) return;
    let active = true;
    const begin = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", begin);
      void beginEvaluationTask(sessionId, assignmentId).then(() => {
        if (active) setTimedTask(assignmentId);
      }).catch(() => {
        if (active) setMessage("Could not start the portal task. Refresh the scenario to retry.");
      });
    };
    document.addEventListener("visibilitychange", begin);
    begin();
    return () => { active = false; document.removeEventListener("visibilitychange", begin); };
  }, [phase, sessionId, assignmentId]);
  const portalReady = phase === "practice" || timedTask === assignmentId;
  async function act(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch {
      setMessage(
        "The server could not confirm this action. Refresh to check your progress.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!state || !sessionId)
    return (
      <section className="card">
        <p>{message || "Preparing your scenario…"}</p>
        {message && (
          <button {...attrs("scenario-reload")} onClick={reload}>
            Retry
          </button>
        )}
      </section>
    );
  if (!scenario)
    return phase === "assessment" ? (
      <EvaluationEnd id={sessionId} surveyed={state.surveyed} />
    ) : (
      <section className="card">
        <h1>Practice complete</h1>
        <a href="/" {...attrs("practice-home")}>
          Return home for evaluation
        </a>
      </section>
    );
  return (
    <>
      <section className="card scenario-card">
        <p>
          {phase === "assessment" ? "Evaluation" : "Practice"} {state.index + 1}{" "}
          of {state.total}
        </p>
        <h1>{scenario.title}</h1>
        {portal.taskSubmission ? (
          <>
            <p>Request saved.</p>
            <button {...attrs("scenario-next")} onClick={reload}>
              Continue
            </button>
          </>
        ) : state.answered ? (
          <>
            <p>{scenario.brief}</p>
            {phase === "assessment" && (
              <button
                disabled={busy || !portalReady}
                {...attrs("scenario-skip")}
                onClick={() =>
                  void act(async () => {
                    await skipScenario(sessionId, scenario.id);
                    reload();
                  })
                }
              >
                Move on without saving
              </button>
            )}
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                const result = await submitScenarioAnswer(
                  sessionId,
                  scenario.id,
                  codes,
                );
                if (result.accepted) reload();
                else setMessage("Review the proposed request and try again.");
              });
            }}
          >
            {scenario.prompt.split("\n\n").map(paragraph => <p key={paragraph}>{paragraph}</p>)}
            <fieldset>
              <legend>Which vacation policies would this {scenario.mode === "edit" ? "change" : "request"} violate? Select all that apply.</legend>
              {scenario.issueChoices.map((issue) => (
                <label className="scenario-choice" key={issue.code}>
                  <input
                    type="checkbox"
                    {...attrs("scenario-issue-" + issue.code)}
                    checked={codes.includes(issue.code)}
                    onChange={(e) =>
                      setCodes(
                        e.target.checked
                          ? [...codes, issue.code]
                          : codes.filter((x) => x !== issue.code),
                      )
                    }
                  />
                  {issue.label}
                </label>
              ))}
            </fieldset>
            <button disabled={busy} {...attrs("scenario-identify-submit")}>
              Submit answer
            </button>
          </form>
        )}
        {message && (
          <p role="alert">
            {message}{" "}
            <button {...attrs("scenario-refresh")} onClick={reload}>
              Refresh scenario
            </button>
          </p>
        )}
      </section>
      {state.answered && portalReady && !portal.taskSubmission && (
        <VacationScreens portal={portal} scenarioId={scenario.id} />
      )}
    </>
  );
}
