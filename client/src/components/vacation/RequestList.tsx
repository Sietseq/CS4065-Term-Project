import type { Ref } from "react";
import type { VacationRequest } from "@contoso/shared";
import type { RequestFilter } from "../../hooks/useVacationPortal";
import { Icon } from "./Icon";
import { RequestTable } from "./RequestTable";
import { attrs, statusLabel } from "./utils";

interface RequestListProps {
  requests: VacationRequest[];
  filter: RequestFilter;
  onFilterChange: (filter: RequestFilter) => void;
  onCreate: () => void;
  onViewRequest: (request: VacationRequest) => void;
  headingRef: Ref<HTMLHeadingElement>;
}

const filters: RequestFilter[] = ["all", "pending", "approved", "rejected"];

export function RequestList({ requests, filter, onFilterChange, onCreate, onViewRequest, headingRef }: RequestListProps) {
  const filtered = requests.filter((request) => filter === "all" || request.status === filter);

  return (
    <>
      <div className="page-heading heading-with-action">
        <div><h1 tabIndex={-1} ref={headingRef}>Vacation requests</h1><p>All your time off, in one place.</p></div>
        <button className="button button-primary" {...attrs("vacation-create")} onClick={onCreate}>
          <Icon name="plus" size={18} /> Request vacation
        </button>
      </div>
      <section className="card requests-card">
        <div className="filter-bar" role="group" aria-label="Filter requests by status">
          {filters.map((status) => (
            <button key={status} className={filter === status ? "filter active" : "filter"}
              aria-pressed={filter === status} {...attrs("vacation-filter-" + status, "vacation-filter")}
              onClick={() => onFilterChange(status)}>
              {status === "all" ? "All requests" : statusLabel(status)}
              <span>{requests.filter((request) => status === "all" || request.status === status).length}</span>
            </button>
          ))}
        </div>
        <RequestTable requests={filtered} filter={filter} onView={onViewRequest} />
      </section>
    </>
  );
}
