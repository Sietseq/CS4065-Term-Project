import Markdown from "react-markdown";
import handbook from "../../../docs/onboarding-handbook.md?raw";
import { attrs } from "./vacation/utils";

/** The handbook shown alongside the shared workflow in documentation practice. */
export function DocumentationPanel() {
  return (
    <aside className="companion documentation-panel" aria-label="Contoso time-off handbook" {...attrs("documentation-panel")}>
      <header className="companion-header">
        <h2>Contoso time-off handbook</h2>
        <p>Fictional onboarding guidance for using the vacation request portal.</p>
      </header>
      <div className="documentation-scroll" tabIndex={0} aria-label="Handbook content">
        <article className="documentation-content">
          <Markdown skipHtml>{handbook}</Markdown>
        </article>
      </div>
    </aside>
  );
}
