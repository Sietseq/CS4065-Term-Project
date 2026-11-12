import { DocumentLearning } from "./DocumentLearning";
import { AILearning } from "./AILearning";
import { Assessment } from "./Assessment";

export function App() {
  const path = window.location.pathname.replace(/\/$/, "");
  const exit = () => window.location.assign("/");

  if (path === "/standard") return <DocumentLearning onExit={exit} />;
  if (path === "/assisted") return <AILearning onExit={exit} />;
  if (path === "/assessment") return <Assessment onExit={exit} />;

  return (
    <main className="mode-selection" aria-label="Choose a mode">
      <button
        className="button button-primary"
        data-testid="mode-start-standard"
        data-action="mode-start"
        onClick={() => window.location.assign("/standard")}
      >
        Document learning
      </button>
      <button
        className="button button-primary"
        data-testid="mode-start-assisted"
        data-action="mode-start"
        onClick={() => window.location.assign("/assisted")}
      >
        AI learning
      </button>
      <button
        className="button button-primary"
        data-testid="mode-start-assessment"
        data-action="mode-start"
        onClick={() => window.location.assign("/assessment")}
      >
        Assessment
      </button>
    </main>
  );
}
