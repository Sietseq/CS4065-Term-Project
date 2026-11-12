import type { FormEvent, Ref } from "react";
import { COLLEAGUES, type VacationDraft, type ValidationIssue } from "@contoso/shared";
import { Icon } from "./Icon";
import { RequestFlowLayout } from "./RequestFlowLayout";
import { attrs } from "./utils";

interface RequestFormProps {
  draft: VacationDraft;
  issues: ValidationIssue[];
  days: number;
  available: number;
  isEditing: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  errorsRef: Ref<HTMLDivElement>;
  onChange: (field: keyof VacationDraft, value: string) => void;
  onReview: (event: FormEvent<HTMLFormElement>) => void;
  onBack: () => void;
  onCancel: () => void;
}

export function RequestForm({ draft, issues, days, available, isEditing, headingRef, errorsRef, onChange, onReview, onBack, onCancel }: RequestFormProps) {
  function fieldIssues(field: ValidationIssue["field"]) {
    const matching = issues.filter((issue) => issue.field === field);
    return matching.length ? (
      <p id={field + "-error"} className="field-error">{matching.map((issue) => issue.message).join(" ")}</p>
    ) : null;
  }
  function errorProps(field: ValidationIssue["field"]) {
    return issues.some((issue) => issue.field === field)
      ? { "aria-invalid": true as const, "aria-describedby": field + "-error" }
      : {};
  }

  return (
    <RequestFlowLayout phase="form" isEditing={isEditing} headingRef={headingRef} onBack={onBack}>
      <form noValidate onSubmit={onReview}>
        {issues.length > 0 && (
          <div className="error-summary" role="alert" tabIndex={-1} ref={errorsRef}>
            <h2>Check your request</h2>
            <ul>{issues.map((issue) => <li key={issue.field + issue.code}>{issue.message}</li>)}</ul>
          </div>
        )}
        <div className="form-section-heading"><h2>Vacation details</h2><span>{available} days available</span></div>
        <div className="field">
          <label htmlFor="leave-type">Leave type</label>
          <select id="leave-type" {...attrs("vacation-leave-type")} defaultValue="vacation">
            <option value="vacation">Vacation</option>
          </select>
        </div>
        <div className="date-fields">
          <div className="field">
            <label htmlFor="start-date">Start date <span>(required)</span></label>
            <input id="start-date" type="date" required value={draft.startDate}
              {...attrs("vacation-start-date")} {...errorProps("startDate")}
              onChange={(event) => onChange("startDate", event.target.value)} />
            {fieldIssues("startDate")}
          </div>
          <div className="field">
            <label htmlFor="end-date">End date <span>(required)</span></label>
            <input id="end-date" type="date" required value={draft.endDate}
              {...attrs("vacation-end-date")} {...errorProps("endDate")}
              onChange={(event) => onChange("endDate", event.target.value)} />
            {fieldIssues("endDate")}
          </div>
        </div>
        <div className="days-preview" aria-live="polite">
          <Icon name="calendar" size={18} />
          <span>{days ? days + (days === 1 ? " weekday" : " weekdays") + " of leave selected" : "Select your dates to calculate leave days"}</span>
        </div>
        <div className="field">
          <label htmlFor="coverage">Coverage colleague <span>(required)</span></label>
          <select id="coverage" required value={draft.coverageId}
            {...attrs("vacation-coverage")} {...errorProps("coverageId")}
            onChange={(event) => onChange("coverageId", event.target.value)}>
            <option value="">Select a colleague</option>
            {COLLEAGUES.map((colleague) => <option key={colleague.id} value={colleague.id}>{colleague.name}</option>)}
          </select>
          {fieldIssues("coverageId")}
        </div>
        <div className="field">
          <label htmlFor="request-note">Note <span>(optional)</span></label>
          <textarea id="request-note" rows={3} maxLength={1000} value={draft.note}
            {...attrs("vacation-note")}
            onChange={(event) => onChange("note", event.target.value)}
            placeholder="Anything your team should know?" />
          <p className="field-hint">Use fictional information only.</p>
        </div>
        <div className="form-actions">
          <button type="button" className="button button-secondary" {...attrs("vacation-cancel")} onClick={onCancel}>Cancel</button>
          <button type="submit" className="button button-primary" {...attrs("vacation-review")}>Review request <Icon name="arrow" size={17} /></button>
        </div>
      </form>
    </RequestFlowLayout>
  );
}
