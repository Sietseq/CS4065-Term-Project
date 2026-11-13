/**
 * Renders assistant text as markdown.
 *
 * The model is told it may use light markdown, and without this the panel showed raw syntax such as
 * `**Review request**` to participants.
 *
 * The element set is deliberately narrow. Assistant output is shaped by text the participant typed,
 * so this is treated as untrusted content:
 *
 *  - Raw HTML is never rendered. `react-markdown` ignores it unless `rehype-raw` is added, and it
 *    is not added.
 *  - Links render as plain text rather than anchors. A clickable destination produced by a model is
 *    both a distraction mid-task and an avoidable injection vector, and the assistant has no
 *    legitimate reason to send a participant elsewhere.
 *  - Images are dropped for the same reason.
 *  - Headings collapse to emphasised text, because a chat bubble should not contain an `<h1>`.
 */
import Markdown from "react-markdown";
import type { Components } from "react-markdown";

/** Headings, links, and images are neutralised; everything else renders normally. */
const components: Components = {
  h1: ({ children }) => <p className="assistant-md-heading">{children}</p>,
  h2: ({ children }) => <p className="assistant-md-heading">{children}</p>,
  h3: ({ children }) => <p className="assistant-md-heading">{children}</p>,
  h4: ({ children }) => <p className="assistant-md-heading">{children}</p>,
  h5: ({ children }) => <p className="assistant-md-heading">{children}</p>,
  h6: ({ children }) => <p className="assistant-md-heading">{children}</p>,
  // Keep the link's text, drop its destination.
  a: ({ children }) => <span>{children}</span>,
  img: () => null,
  hr: () => null,
  table: ({ children }) => <div className="assistant-md-table">{children}</div>,
};

export function MarkdownText({ text }: { text: string }) {
  return (
    <div className="assistant-md">
      <Markdown components={components} skipHtml>
        {text}
      </Markdown>
    </div>
  );
}

/**
 * Participant text, rendered exactly as typed.
 *
 * Their own words are never treated as markdown: a participant who types `**five**` should see
 * `**five**` back, both because it is what they wrote and because the transcript should match what
 * the study recorded.
 */
export function PlainText({ text }: { text: string }) {
  return <span className="assistant-plain">{text}</span>;
}
