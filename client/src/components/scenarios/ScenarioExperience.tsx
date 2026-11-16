import { useEffect, useState, type FormEvent } from "react";
import type { StudyPhase, VacationDraft } from "@contoso/shared";
import type { VacationPortalController } from "../../hooks/useVacationPortal";
import { VacationScreens } from "../vacation/VacationScreens";
import { attrs, dateLabel, colleagueName } from "../vacation/utils";
import {
  fetchScenarioState,
  submitScenarioAnswer,
  type ScenarioTaskState,
} from "./scenarioApi";

const SCENARIO_IDS: Record<StudyPhase, string[]> = {
  practice: ["practice-create-v1", "practice-edit-v1"],
  assessment: ["assessment-create-v1", "assessment-edit-v1"],
};

export function ScenarioExperience({
  portal,
  sessionId,
  phase,
}: {
  portal: VacationPortalController;
  sessionId: string | null;
  phase: StudyPhase;
}) {
  const ids = SCENARIO_IDS[phase];
  const [taskIndex, setTaskIndex] = useState(0);
  const scenarioId = ids[taskIndex];
  const [task, setTask] = useState<ScenarioTaskState | null>(null);
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [answerMessage, setAnswerMessage] = useState("");
  const [workflowStarted, setWorkflowStarted] = useState(false);

  useEffect(() => {
    let active = true;
    setTask(null);
    setSelectedCodes([]);
    setAnswerMessage("");
    setWorkflowStarted(false);
    if (!sessionId || !scenarioId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    void fetchScenarioState(sessionId, scenarioId)
      .then((value) => {
        if (!active) return;
        setTask(value);
        if (value.identified) {
          setWorkflowStarted(true);
          portal.navigate("dashboard");
        }
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not load this scenario.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId, scenarioId]);

  function continueToNext() {
    portal.clearTaskSubmission();
    setTaskIndex((index) => index + 1);
  }
  if (!sessionId)
    return (
      <section className="card scenario-card" aria-live="polite">
        <h1>Preparing your study task</h1>
        <p>The task will appear when the study session is ready.</p>
      </section>
    );
  if (taskIndex >= ids.length)
    return (
      <section
        className="card scenario-card"
        data-testid="scenario-all-complete"
      >
        <h1>Assigned scenarios complete</h1>
        <p>
          You have completed the new-request and pending-edit scenarios for this
          phase.
        </p>
      </section>
    );
  if (loading)
    return (
      <section className="card scenario-card" aria-live="polite">
        <h1>Loading scenario</h1>
      </section>
    );
  if (error || !task)
    return (
      <section className="card scenario-card">
        <h1>Scenario unavailable</h1>
        <p role="alert">
          {error || "The server did not return this scenario."}
        </p>
        <button
          className="button button-secondary"
          {...attrs("scenario-retry-load")}
          onClick={() => {
            setLoading(true);
            setError("");
            void fetchScenarioState(sessionId, scenarioId)
              .then((value) => {
                setTask(value);
                if (value.identified) {
                  setWorkflowStarted(true);
                  portal.navigate("dashboard");
                }
              })
              .catch((reason) =>
                setError(
                  reason instanceof Error
                    ? reason.message
                    : "Could not load this scenario.",
                ),
              )
              .finally(() => setLoading(false));
          }}
        >
          Retry
        </button>
      </section>
    );

  const isComplete = task.completed || portal.taskSubmission === true;
  const submissionMismatch = portal.taskSubmission === false;
  if (isComplete || submissionMismatch)
    return (
      <section
        className="card scenario-card"
        data-testid="scenario-result"
        aria-live="polite"
      >
        <h1>{isComplete ? "Task complete" : "Request saved"}</h1>
        <p>
          {isComplete
            ? "The server confirmed the expected request state."
            : "The request was saved, but it did not match the task target. This task is recorded as incomplete."}
        </p>
        <button
          className="button button-primary"
          {...attrs("scenario-next")}
          onClick={continueToNext}
        >
          {taskIndex + 1 < ids.length
            ? "Continue to next scenario"
            : "Finish scenarios"}
        </button>
      </section>
    );

  if (workflowStarted && task.corrected)
    return (
      <>
        <section
          className="card scenario-card scenario-guidance"
          data-testid="scenario-corrected"
        >
          <p className="scenario-step">Step 2 of 2</p>
          <h1>Corrected request information</h1>
          <p>
            Use these details to complete the{" "}
            {task.scenario.mode === "edit"
              ? "pending request edit"
              : "new request"}{" "}
            from the portal.
          </p>
          <dl className="detail-grid scenario-details">
            <div>
              <dt>Start date</dt>
              <dd>{dateLabel(task.corrected.startDate)}</dd>
            </div>
            <div>
              <dt>End date</dt>
              <dd>{dateLabel(task.corrected.endDate)}</dd>
            </div>
            <div>
              <dt>Coverage colleague</dt>
              <dd>{colleagueName(task.corrected.coverageId)}</dd>
            </div>
            {task.scenario.mode === "edit" && (
              <div>
                <dt>Request</dt>
                <dd>{task.scenario.requestId}</dd>
              </div>
            )}
          </dl>
          <p>
            {task.scenario.mode === "edit"
              ? `Open Vacation requests, find ${task.scenario.requestId}, and choose Edit details.`
              : "Select Vacation request from the portal to start a new request."}
          </p>
          {portal.requestError && <p role="alert">{portal.requestError}</p>}
        </section>
        <VacationScreens portal={portal} scenarioId={scenarioId} />
      </>
    );

  async function identify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setAnswerMessage("");
    try {
      const result = await submitScenarioAnswer(
        sessionId!,
        scenarioId,
        selectedCodes,
      );
      if (!result.correct || !result.corrected) {
        setAnswerMessage(
          "That selection is not correct yet. Review the information and try again.",
        );
        return;
      }
      setTask((current) =>
        current
          ? {
              ...current,
              identified: true,
              corrected: result.corrected as VacationDraft,
            }
          : current,
      );
      setSelectedCodes([]);
      setWorkflowStarted(true);
      portal.navigate("dashboard");
    } catch (reason) {
      setAnswerMessage(
        reason instanceof Error
          ? reason.message
          : "Your answer could not be submitted. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card scenario-card" data-testid="scenario-identify">
      <p className="scenario-step">Step 1 of 2</p>
      <h1>{task.scenario.title}</h1>
      <p>{task.scenario.prompt}</p>
      <form onSubmit={identify}>
        <fieldset className="scenario-choices">
          <legend>Select every rule this request violates</legend>
          {task.scenario.issueChoices.map((issue) => (
            <label className="scenario-choice" key={issue.code}>
              <input
                type="checkbox"
                data-testid={`scenario-issue-${issue.code}`}
                data-action="scenario-issue-select"
                checked={selectedCodes.includes(issue.code)}
                onChange={(event) =>
                  setSelectedCodes((current) =>
                    event.target.checked
                      ? [...current, issue.code]
                      : current.filter((code) => code !== issue.code),
                  )
                }
              />
              <span>{issue.label}</span>
            </label>
          ))}
        </fieldset>
        {answerMessage && (
          <p role="alert" className="scenario-error">
            {answerMessage}
          </p>
        )}
        <div className="form-actions">
          <button
            type="submit"
            className="button button-primary"
            {...attrs("scenario-identify-submit")}
            disabled={busy}
          >
            {busy ? "Checking answer…" : "Submit answer"}
          </button>
        </div>
      </form>
    </section>
  );
}
