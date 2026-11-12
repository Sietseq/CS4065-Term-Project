import type { Ref } from "react";
import { countWeekdays, type VacationRequest } from "@contoso/shared";
import { Icon } from "./Icon";
import { StatusBadge } from "./StatusBadge";
import { attrs, colleagueName, dateLabel } from "./utils";

interface RequestDetailsProps {
  request: VacationRequest;
  headingRef: Ref<HTMLHeadingElement>;
  onBack: () => void;
  onEdit: () => void;
}

export function RequestDetails({ request, headingRef, onBack, onEdit }: RequestDetailsProps) {
  return (
    <>
      <button className="back-link" {...attrs("vacation-back-to-list")} onClick={onBack}>← Back to requests</button>
      <div className="page-heading heading-with-action">
        <div>
          <h1 tabIndex={-1} ref={headingRef}>Vacation request</h1>
          <p>{dateLabel(request.startDate)} – {dateLabel(request.endDate)}</p>
        </div>
        <StatusBadge status={request.status} />
      </div>
      <section className="card detail-card">
        <h2>Request details</h2>
        <dl className="detail-grid">
          <div><dt>Start date</dt><dd>{dateLabel(request.startDate)}</dd></div>
          <div><dt>End date</dt><dd>{dateLabel(request.endDate)}</dd></div>
          <div><dt>Leave days</dt><dd>{countWeekdays(request.startDate, request.endDate)} weekdays</dd></div>
          <div><dt>Coverage colleague</dt><dd>{colleagueName(request.coverageId)}</dd></div>
          <div className="full-width"><dt>Note</dt><dd className="preserve-text">{request.note || "No note added."}</dd></div>
          <div className="full-width"><dt>Request identifier</dt><dd className="request-id">{request.id}</dd></div>
        </dl>
        {request.status === "pending" ? (
          <button className="button button-primary" {...attrs("vacation-edit")} onClick={onEdit}>
            Edit request <Icon name="arrow" size={16} />
          </button>
        ) : <p className="muted">This {request.status} request cannot be edited.</p>}
      </section>
    </>
  );
}
