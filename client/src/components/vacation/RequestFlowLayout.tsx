import type { ReactNode, Ref } from "react";
import { attrs } from "./utils";

type Phase = "form" | "review";

interface RequestFlowLayoutProps {
  phase: Phase;
  isEditing: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  onBack: () => void;
  children: ReactNode;
}

/** Shared heading and progress indicator for the edit/create and review screens. */
export function RequestFlowLayout({ phase, isEditing, headingRef, onBack, children }: RequestFlowLayoutProps) {
  return (
    <>
      <button className="back-link" {...attrs("vacation-form-back")} onClick={onBack}>
        ← {phase === "review" ? "Back to details" : isEditing ? "Back to details" : "Back to requests"}
      </button>
      <div className="page-heading">
        <h1 tabIndex={-1} ref={headingRef}>
          {phase === "review" ? "Review your request" : isEditing ? "Edit vacation request" : "Request vacation"}
        </h1>
        <p>{phase === "review" ? "Take a moment to check everything before confirming." : "Let us know when you will be away."}</p>
      </div>
      <ol className="form-steps" aria-label="Request progress">
        <li aria-current={phase === "form" ? "step" : undefined}><span>1</span>Request details</li>
        <li aria-current={phase === "review" ? "step" : undefined}><span>2</span>Review &amp; confirm</li>
      </ol>
      <section className="card form-card">{children}</section>
    </>
  );
}
