import { useState } from "react";
import { attrs } from "../vacation/utils";
import { fetchResults, sendRatings, type Results } from "./scenarioApi";

const labels = [
  "Strongly disagree",
  "Disagree",
  "Somewhat disagree",
  "Neither agree nor disagree",
  "Somewhat agree",
  "Agree",
  "Strongly agree",
];
const questions = {
  ease: "The vacation request portal was easy to use.",
  helpfulness: "My assigned onboarding support was helpful.",
  satisfaction: "Overall, I was satisfied with the onboarding experience.",
};
export function EvaluationEnd({
  id,
  surveyed,
}: {
  id: string;
  surveyed: boolean;
}) {
  const [done, setDone] = useState(surveyed);
  const [report, setReport] = useState<Results>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="card scenario-card">
      {!done ? (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            setBusy(true);
            setError("");
            try {
              await sendRatings(id, {
                ease: Number(values.get("ease")),
                helpfulness: Number(values.get("helpfulness")),
                satisfaction: Number(values.get("satisfaction")),
                comment: String(values.get("comment") ?? ""),
              });
              setDone(true);
            } catch {
              setError(
                "Your questionnaire could not be confirmed. Please retry.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <h1>Onboarding questionnaire</h1>
          {Object.entries(questions).map(([key, question]) => (
            <p key={key}>
              <label>
                {question}
                <br />
                <select
                  required
                  defaultValue=""
                  name={key}
                  {...attrs("rating-" + key)}
                >
                  <option value="" disabled>
                    Select a response
                  </option>
                  {labels.map((label, i) => (
                    <option key={label} value={i + 1}>
                      {i + 1} — {label}
                    </option>
                  ))}
                </select>
              </label>
            </p>
          ))}
          <label>
            What did you find helpful or difficult? (optional)
            <br />
            <textarea
              name="comment"
              maxLength={2000}
              {...attrs("rating-comment")}
            />
          </label>
          <p>
            <button disabled={busy} {...attrs("survey-submit")}>
              Submit questionnaire
            </button>
          </p>
        </form>
      ) : !report ? (
        <>
          <h1>Evaluation complete</h1>
          <p>Thank you. Please hand the portal back to the researcher.</p>
          <button
            {...attrs("researcher-results")}
            onClick={async () => {
              try {
                setReport(await fetchResults(id));
                setError("");
              } catch {
                setError("Results could not be loaded. Please retry.");
              }
            }}
          >
            Open researcher results
          </button>
        </>
      ) : (
        <>
          <h1>Evaluation results</h1>
          <p>
            {report.participantId} · {report.condition}
          </p>
          <p>
            Task accuracy: {report.tasksCorrect} of {report.totalTasks} (
            {report.taskAccuracy}%)
          </p>
          <p>
            Policy identification accuracy: {report.policiesCorrect} of{" "}
            {report.totalQuestions} ({report.policyAccuracy}%)
          </p>
          <table>
            <thead>
              <tr>
                <th>Scenario</th>
                <th>Portal task</th>
                <th>Policy answer</th>
                <th>Time (seconds)</th>
                <th>Validation failures</th>
                <th>Incorrect saves</th>
                <th>Total mistakes</th>
              </tr>
            </thead>
            <tbody>
              {report.scenarios.map((row) => (
                <tr key={row.id}>
                  <th>{row.id}</th>
                  <td>{row.task}</td>
                  <td>{row.policyCorrect ? "Correct" : "Incorrect"}</td>
                  <td>{row.timingInterrupted ? "Interrupted" : row.elapsedSeconds}</td>
                  <td>{row.validationFailures}</td>
                  <td>{row.incorrectSaves}</td>
                  <td>{row.totalMistakes}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <a
            href={"/api/session/" + encodeURIComponent(id) + "/results"}
            download={report.participantId + ".json"}
            {...attrs("results-download")}
          >
            Download results and questionnaire (JSON)
          </a>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
