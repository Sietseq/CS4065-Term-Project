import type { Ref } from "react";
import type { VacationDraft } from "@contoso/shared";
import { Icon } from "./Icon";
import { RequestFlowLayout } from "./RequestFlowLayout";
import { attrs, colleagueName, dateLabel } from "./utils";

interface RequestReviewProps {
  draft: VacationDraft;
  days: number;
  available: number;
  isEditing: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  onBack: () => void;
  onEdit: () => void;
  onSubmit: () => void;
}

export function RequestReview({ draft, days, available, isEditing, headingRef, onBack, onEdit, onSubmit }: RequestReviewProps) {
  return (
    <RequestFlowLayout phase="review" isEditing={isEditing} headingRef={headingRef} onBack={onBack}>
      <div className="review-heading">
        <span className="icon-tile"><Icon name="calendar" /></span>
        <div><h2>Vacation</h2><p>{days} {days === 1 ? "weekday" : "weekdays"} of leave</p></div>
      </div>
      <dl className="detail-grid">
        <div><dt>Start date</dt><dd>{dateLabel(draft.startDate)}</dd></div>
        <div><dt>End date</dt><dd>{dateLabel(draft.endDate)}</dd></div>
        <div><dt>Coverage colleague</dt><dd>{colleagueName(draft.coverageId)}</dd></div>
        <div><dt>Balance after this request</dt><dd>{available - days} days available</dd></div>
        <div className="full-width"><dt>Note</dt><dd className="preserve-text">{draft.note || "No note added."}</dd></div>
      </dl>
      <p className="review-note">
        Confirming {isEditing ? "updates" : "adds"} a pending request in this demo only.
        Nothing is sent to an employer.
      </p>
      <div className="form-actions">
        <button className="button button-secondary" {...attrs("vacation-review-edit")} onClick={onEdit}>Edit details</button>
        <button className="button button-primary" {...attrs("vacation-submit")} onClick={onSubmit}>
          {isEditing ? "Confirm changes" : "Confirm request"} <Icon name="check" size={17} />
        </button>
      </div>
    </RequestFlowLayout>
  );
}
