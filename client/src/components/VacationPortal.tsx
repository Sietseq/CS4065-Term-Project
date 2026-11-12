import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ORGANIZATION_NAME, EMPLOYEE, COLLEAGUES, STUDY_POLICY,
  createSeedRequests, validateVacation, saveVacation, countWeekdays, reservedDays,
  type VacationDraft, type VacationRequest, type RequestStatus, type ValidationIssue,
} from "@contoso/shared";

type View = "dashboard" | "requests" | "details" | "form" | "review";

const attrs = (id: string, action = id) => ({
  "data-testid": id,
  "data-action": action,
});

const statusLabel = (status: RequestStatus) =>
  status.charAt(0).toUpperCase() + status.slice(1);

const dateLabel = (date: string) =>
  new Intl.DateTimeFormat("en", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z"));

const colleagueName = (id: string) =>
  COLLEAGUES.find(colleague => colleague.id === id)?.name ?? "Not selected";

const blankDraft = (): VacationDraft => ({
  startDate: "", endDate: "", coverageId: "", note: "",
});

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M7 3v4m10-4v4M3 11h18m-13 4h2m4 0h2" />
      </>
    ),
    book: (
      <path d="M12 5v16M3 3h5a4 4 0 0 1 4 2 4 4 0 0 1 4-2h5v16h-5a4 4 0 0 0-4 2 4 4 0 0 0-4-2H3Z" />
    ),
    spark: (
      <>
        <path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z" />
        <path d="M20 2v4m-2-2h4" />
      </>
    ),
    check: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="3" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    plus: <path d="M12 5v14M5 12h14" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    exit: <path d="M9 4H4v16h5m4-8h8m-4-4 4 4-4 4" />,
    leaf: (
      <>
        <path d="M20 4C7 2 2 9 5 16s16 4 15-12Z" />
        <path d="M4 21 15 10" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <div className={"brand " + (dark ? "brand-dark" : "")}>
      <span className="brand-mark">
        <Icon name="grid" size={23} />
      </span>
      <span>
        {ORGANIZATION_NAME}
        <small>People & workplace</small>
      </span>
    </div>
  );
}
function Status({ status }: { status: RequestStatus }) {
  return (
    <span className={"status status-" + status}>
      <span aria-hidden="true">●</span>
      {statusLabel(status)}
    </span>
  );
}

function RequestTable({ requests: items, filter = "all", onView }: {
  requests: VacationRequest[];
  filter?: "all" | RequestStatus;
  onView: (request: VacationRequest) => void;
}) {
    if (!items.length)
      return (
        <div className="empty-state">
          <Icon name="calendar" size={32} />
          <h3>No {filter === "all" ? "" : filter + " "}requests yet</h3>
          <p>Your vacation requests will appear here.</p>
        </div>
      );
    return (
      <div className="table-scroll">
        <table>
          <caption className="sr-only">Vacation requests</caption>
          <thead>
            <tr>
              <th scope="col">Leave type</th>
              <th scope="col">Dates</th>
              <th scope="col">Days</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((request) => (
              <tr key={request.id}>
                <td>
                  <span className="leave-cell">
                    <span className="mini-icon">
                      <Icon name="leaf" size={17} />
                    </span>
                    <span>
                      Vacation
                      <small>
                        {colleagueName(request.coverageId)} · Coverage
                      </small>
                    </span>
                  </span>
                </td>
                <td>
                  {dateLabel(request.startDate)}
                  <small>to {dateLabel(request.endDate)}</small>
                </td>
                <td>{countWeekdays(request.startDate, request.endDate)}</td>
                <td>
                  <Status status={request.status} />
                </td>
                <td>
                  <button
                    className="text-button"
                    {...attrs("vacation-view-" + request.id, "vacation-view")}
                    onClick={() => onView(request)}
                    aria-label={
                      "View vacation starting " + dateLabel(request.startDate)
                    }
                  >
                    View
                    <Icon name="arrow" size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

export function VacationPortal({ onExit }: { onExit: () => void }) {
  const [view, setView] = useState<View>("dashboard");
  const [requests, setRequests] =
    useState<VacationRequest[]>(createSeedRequests);
  const [filter, setFilter] = useState<"all" | RequestStatus>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string>();
  const [draft, setDraft] = useState<VacationDraft>(blankDraft);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [notice, setNotice] = useState("");
  const [changed, setChanged] = useState(false);
  const [draftChanged, setDraftChanged] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const errors = useRef<HTMLDivElement>(null);
  const dirty = changed || draftChanged;

  useEffect(() => {
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  function Dashboard() {
    return (
      <>
            <div className="page-heading heading-with-action">
              <h1 tabIndex={-1} ref={heading}>Overview</h1>
              <button className="button button-primary" {...attrs("vacation-create")} onClick={() => startForm()}>
                <Icon name="plus" size={18} /> Request vacation
              </button>
            </div>
            <section className="balance-grid" aria-label="Leave balances">
              <article className="balance-card balance-featured">
                <div><span>Available leave</span><Icon name="leaf" /></div>
                <p className="balance-number">{available}<span>days</span></p>
              </article>
              <article className="balance-card">
                <div><span>Reserved leave</span><Icon name="clock" /></div>
                <p className="balance-number">{reserved}<span>days</span></p>
              </article>
              <article className="balance-card">
                <div><span>Annual allowance</span><Icon name="calendar" /></div>
                <p className="balance-number">{STUDY_POLICY.annualAllowance}<span>days</span></p>
              </article>
            </section>
            <section className="card requests-card">
              <div className="section-heading">
                <h2>Recent requests</h2>
                <button className="text-button" {...attrs("vacation-view-all")} onClick={() => navigate("requests")}>
                  View all <Icon name="arrow" size={16} />
                </button>
              </div>
              <RequestTable requests={requests.slice(0, 4)} onView={openRequest} />
            </section>
          </>
    );
  }

  function RequestList() {
    return (
      <>
            <div className="page-heading heading-with-action">
              <div>
                <h1 tabIndex={-1} ref={heading}>
                  Vacation requests
                </h1>
                <p>All your time off, in one place.</p>
              </div>
              <button
                className="button button-primary"
                {...attrs("vacation-create")}
                onClick={() => startForm()}
              >
                <Icon name="plus" size={18} />
                Request vacation
              </button>
            </div>
            <section className="card requests-card">
              <div
                className="filter-bar"
                role="group"
                aria-label="Filter requests by status"
              >
                {(
                  ["all", "pending", "approved", "rejected"] as const
                ).map((status) => (
                  <button
                    key={status}
                    className={
                      filter === status ? "filter active" : "filter"
                    }
                    aria-pressed={filter === status}
                    {...attrs(
                      "vacation-filter-" + status,
                      "vacation-filter",
                    )}
                    onClick={() => setFilter(status)}
                  >
                    {status === "all"
                      ? "All requests"
                      : statusLabel(status)}
                    <span>
                      {
                        requests.filter(
                          (request) =>
                            status === "all" ||
                            request.status === status,
                        ).length
                      }
                    </span>
                  </button>
                ))}
              </div>
              <RequestTable
        requests={requests.filter(request => filter === "all" || request.status === filter)}
        filter={filter}
        onView={openRequest}
      />
            </section>
          </>
    );
  }

  function RequestDetails() {
    return (
      <>
            <button
              className="back-link"
              {...attrs("vacation-back-to-list")}
              onClick={() => navigate("requests")}
            >
              ← Back to requests
            </button>
            <div className="page-heading heading-with-action">
              <div>
                <h1 tabIndex={-1} ref={heading}>
                  Vacation request
                </h1>
                <p>
                  {dateLabel(selected.startDate)} –{" "}
                  {dateLabel(selected.endDate)}
                </p>
              </div>
              <Status status={selected.status} />
            </div>
            <section className="card detail-card">
              <h2>Request details</h2>
              <dl className="detail-grid">
                <div>
                  <dt>Start date</dt>
                  <dd>{dateLabel(selected.startDate)}</dd>
                </div>
                <div>
                  <dt>End date</dt>
                  <dd>{dateLabel(selected.endDate)}</dd>
                </div>
                <div>
                  <dt>Leave days</dt>
                  <dd>
                    {countWeekdays(
                      selected.startDate,
                      selected.endDate,
                    )}{" "}
                    weekdays
                  </dd>
                </div>
                <div>
                  <dt>Coverage colleague</dt>
                  <dd>{colleagueName(selected.coverageId)}</dd>
                </div>
                <div className="full-width">
                  <dt>Note</dt>
                  <dd className="preserve-text">
                    {selected.note || "No note added."}
                  </dd>
                </div>
                <div className="full-width">
                  <dt>Request identifier</dt>
                  <dd className="request-id">{selected.id}</dd>
                </div>
              </dl>
              {selected.status === "pending" ? (
                <button
                  className="button button-primary"
                  {...attrs("vacation-edit")}
                  onClick={() => startForm(selected)}
                >
                  Edit request
                  <Icon name="arrow" size={16} />
                </button>
              ) : (
                <p className="muted">
                  This {selected.status} request cannot be edited.
                </p>
              )}
            </section>
          </>
    );
  }

  function RequestForm() {
    return (
      <>
            <button
              className="back-link"
              {...attrs("vacation-form-back")}
              onClick={() =>
                view === "review"
                  ? setView("form")
                  : navigate(editingId ? "details" : "requests")
              }
            >
              ←{" "}
              {view === "review" || editingId
                ? "Back to details"
                : "Back to requests"}
            </button>
            <div className="page-heading">
              <h1 tabIndex={-1} ref={heading}>
                {view === "review"
                  ? "Review your request"
                  : editingId
                    ? "Edit vacation request"
                    : "Request vacation"}
              </h1>
              <p>
                {view === "review"
                  ? "Take a moment to check everything before confirming."
                  : "Let us know when you will be away."}
              </p>
            </div>
            <ol className="form-steps" aria-label="Request progress">
              <li aria-current={view === "form" ? "step" : undefined}>
                <span>1</span>Request details
              </li>
              <li aria-current={view === "review" ? "step" : undefined}>
                <span>2</span>Review & confirm
              </li>
            </ol>
            <section className="card form-card">
              {view === "form" ? (
                <form noValidate onSubmit={review}>
                  {issues.length > 0 && (
                    <div
                      className="error-summary"
                      role="alert"
                      tabIndex={-1}
                      ref={errors}
                    >
                      <h2>Check your request</h2>
                      <ul>
                        {issues.map((issue) => (
                          <li key={issue.field + issue.code}>
                            {issue.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="form-section-heading">
                    <h2>Vacation details</h2>
                    <span>{formAvailable} days available</span>
                  </div>
                  <div className="field">
                    <label htmlFor="leave-type">Leave type</label>
                    <select
                      id="leave-type"
                      {...attrs("vacation-leave-type")}
                      defaultValue="vacation"
                    >
                      <option value="vacation">Vacation</option>
                    </select>
                  </div>
                  <div className="date-fields">
                    <div className="field">
                      <label htmlFor="start-date">
                        Start date <span>(required)</span>
                      </label>
                      <input
                        id="start-date"
                        type="date"
                        required
                        value={draft.startDate}
                        {...attrs("vacation-start-date")}
                        {...errorProps("startDate")}
                        onChange={(event) =>
                          updateDraft("startDate", event.target.value)
                        }
                      />
                      {fieldIssues("startDate")}
                    </div>
                    <div className="field">
                      <label htmlFor="end-date">
                        End date <span>(required)</span>
                      </label>
                      <input
                        id="end-date"
                        type="date"
                        required
                        value={draft.endDate}
                        {...attrs("vacation-end-date")}
                        {...errorProps("endDate")}
                        onChange={(event) =>
                          updateDraft("endDate", event.target.value)
                        }
                      />
                      {fieldIssues("endDate")}
                    </div>
                  </div>
                  <div className="days-preview" aria-live="polite">
                    <Icon name="calendar" size={18} />
                    <span>
                      {days
                        ? days +
                          (days === 1 ? " weekday" : " weekdays") +
                          " of leave selected"
                        : "Select your dates to calculate leave days"}
                    </span>
                  </div>
                  <div className="field">
                    <label htmlFor="coverage">
                      Coverage colleague <span>(required)</span>
                    </label>
                    <select
                      id="coverage"
                      required
                      value={draft.coverageId}
                      {...attrs("vacation-coverage")}
                      {...errorProps("coverageId")}
                      onChange={(event) =>
                        updateDraft("coverageId", event.target.value)
                      }
                    >
                      <option value="">Select a colleague</option>
                      {COLLEAGUES.map((colleague) => (
                        <option key={colleague.id} value={colleague.id}>
                          {colleague.name}
                        </option>
                      ))}
                    </select>
                    {fieldIssues("coverageId")}
                  </div>
                  <div className="field">
                    <label htmlFor="request-note">
                      Note <span>(optional)</span>
                    </label>
                    <textarea
                      id="request-note"
                      rows={3}
                      maxLength={1000}
                      value={draft.note}
                      {...attrs("vacation-note")}
                      onChange={(event) =>
                        updateDraft("note", event.target.value)
                      }
                      placeholder="Anything your team should know?"
                    />
                    <p className="field-hint">
                      Use fictional information only.
                    </p>
                  </div>
                  <div className="form-actions">
                    <button
                      type="button"
                      className="button button-secondary"
                      {...attrs("vacation-cancel")}
                      onClick={() =>
                        navigate(editingId ? "details" : "requests")
                      }
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="button button-primary"
                      {...attrs("vacation-review")}
                    >
                      Review request
                      <Icon name="arrow" size={17} />
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="review-heading">
                    <span className="icon-tile">
                      <Icon name="calendar" />
                    </span>
                    <div>
                      <h2>Vacation</h2>
                      <p>
                        {days} {days === 1 ? "weekday" : "weekdays"} of
                        leave
                      </p>
                    </div>
                  </div>
                  <dl className="detail-grid">
                    <div>
                      <dt>Start date</dt>
                      <dd>{dateLabel(draft.startDate)}</dd>
                    </div>
                    <div>
                      <dt>End date</dt>
                      <dd>{dateLabel(draft.endDate)}</dd>
                    </div>
                    <div>
                      <dt>Coverage colleague</dt>
                      <dd>{colleagueName(draft.coverageId)}</dd>
                    </div>
                    <div>
                      <dt>Balance after this request</dt>
                      <dd>{formAvailable - days} days available</dd>
                    </div>
                    <div className="full-width">
                      <dt>Note</dt>
                      <dd className="preserve-text">
                        {draft.note || "No note added."}
                      </dd>
                    </div>
                  </dl>
                  <p className="review-note">
                    Confirming {editingId ? "updates" : "adds"} a
                    pending request in this demo only. Nothing is sent
                    to an employer.
                  </p>
                  <div className="form-actions">
                    <button
                      className="button button-secondary"
                      {...attrs("vacation-review-edit")}
                      onClick={() => setView("form")}
                    >
                      Edit details
                    </button>
                    <button
                      className="button button-primary"
                      {...attrs("vacation-submit")}
                      onClick={confirmRequest}
                    >
                      {editingId
                        ? "Confirm changes"
                        : "Confirm request"}
                      <Icon name="check" size={17} />
                    </button>
                  </div>
                </>
              )}
            </section>
          </>
    );
  }
  }, [dirty]);

  useEffect(() => {
    heading.current?.focus();
  }, [view]);

  useEffect(() => {
    if (issues.length) errors.current?.focus();
  }, [issues]);

  function navigate(next: View) {
    if (draftChanged && !window.confirm("Discard your unfinished request?"))
      return;
    setDraftChanged(false);
    setIssues([]);
    setView(next);
  }
  function startForm(request?: VacationRequest) {
    setEditingId(request?.id);
    setDraft(
      request
        ? {
            startDate: request.startDate,
            endDate: request.endDate,
            coverageId: request.coverageId,
            note: request.note,
          }
        : blankDraft(),
    );
    setIssues([]);
    setNotice("");
    setDraftChanged(false);
    setView("form");
  }
  function updateDraft(field: keyof VacationDraft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setDraftChanged(true);
    setIssues([]);
  }
  function review(event: FormEvent) {
    event.preventDefault();
    const next = validateVacation(draft, requests, editingId);
    setIssues(next);
    if (!next.length) setView("review");
  }
  function confirmRequest() {
    const result = saveVacation(
      requests,
      draft,
      "VAC-" + crypto.randomUUID(),
      editingId,
    );
    setIssues(result.issues);
    if (result.issues.length) {
      setView("form");
      return;
    }
    setRequests(result.requests);
    setChanged(true);
    setDraftChanged(false);
    setView("requests");
    setFilter("all");
    setNotice(
      editingId
        ? "Request updated in this demo. Its status is still pending."
        : "Request added to this demo with pending status.",
    );
  }
  const reserved = reservedDays(requests),
    available = STUDY_POLICY.annualAllowance - reserved;
  const selected = requests.find((request) => request.id === selectedId);
  const days = countWeekdays(draft.startDate, draft.endDate);
  const formAvailable =
    STUDY_POLICY.annualAllowance - reservedDays(requests, editingId);

  function openRequest(request: VacationRequest) {
    setSelectedId(request.id);
    navigate("details");
  }

  function fieldIssues(field: ValidationIssue["field"]) {
    const matching = issues.filter((issue) => issue.field === field);
    return matching.length ? (
      <p id={field + "-error"} className="field-error">
        {matching.map((issue) => issue.message).join(" ")}
      </p>
    ) : null;
  }
  function errorProps(field: ValidationIssue["field"]) {
    return issues.some((issue) => issue.field === field)
      ? { "aria-invalid": true as const, "aria-describedby": field + "-error" }
      : {};
  }

  return (
<div className="app-shell">
      <aside className="sidebar">
        <Brand dark />
        <nav aria-label="Main navigation">
          <button
            className={view === "dashboard" ? "nav-item active" : "nav-item"}
            {...attrs("nav-dashboard")}
            aria-current={view === "dashboard" ? "page" : undefined}
            onClick={() => navigate("dashboard")}
          >
            <Icon name="grid" /> Overview
          </button>
          <button
            className={view !== "dashboard" ? "nav-item active" : "nav-item"}
            {...attrs("nav-vacation-requests")}
            aria-current={view !== "dashboard" ? "page" : undefined}
            onClick={() => navigate("requests")}
          >
            <Icon name="calendar" /> Vacation requests
          </button>
        </nav>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span className="breadcrumb">My workspace <span>/</span> Time off</span>
          <div className="topbar-actions">
            <button className="exit-button" {...attrs("mode-exit")} onClick={onExit}>
              <Icon name="exit" size={17} /> Exit to mode selection
            </button>
            <span className="avatar" aria-label={EMPLOYEE.name}>{EMPLOYEE.initials}</span>
          </div>
        </header>
        <div className="context-bar">
          <span>Study reference date: <strong>{dateLabel(STUDY_POLICY.referenceDate)}</strong></span>
        </div>
        <main className="portal-main">
          
          {notice && (
            <div className="success-banner" role="status">
              <Icon name="check" />
              <span>{notice}</span>
              <button
                aria-label="Dismiss confirmation"
                {...attrs("vacation-dismiss-success")}
                onClick={() => setNotice("")}
              >
                ×
              </button>
            </div>
          )}
          {view === "dashboard" && <Dashboard />}
          {view === "requests" && <RequestList />}
          {view === "details" && selected && <RequestDetails />}
          {(view === "form" || view === "review") && <RequestForm />}

          <footer className="portal-footer">Fictional data. Changes reset on refresh.</footer>
        </main>
      </div>
    </div>
  );
}
