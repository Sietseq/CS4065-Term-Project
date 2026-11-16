import { countWeekdays, type RequestStatus, type VacationRequest } from "@contoso/shared";
import { Icon } from "./Icon";
import { StatusBadge } from "./StatusBadge";
import { attrs, colleagueName, dateLabel } from "./utils";

interface RequestTableProps {
  requests: VacationRequest[];
  filter?: "all" | RequestStatus;
  onView: (request: VacationRequest) => void;
}

/** Shared by the dashboard's recent requests and the full requests page. */
export function RequestTable({ requests, filter = "all", onView }: RequestTableProps) {
  if (!requests.length) {
    return (
      <div className="empty-state">
        <Icon name="calendar" size={32} />
        <h3>No {filter === "all" ? "" : filter + " "}requests yet</h3>
        <p>Your vacation requests will appear here.</p>
      </div>
    );
  }

  return (
    <div className="table-scroll">
      <table>
        <caption className="sr-only">Vacation requests</caption>
        <thead><tr>
          <th scope="col">Leave type</th><th scope="col">Request ID</th><th scope="col">Dates</th>
          <th scope="col">Days</th><th scope="col">Status</th>
          <th scope="col"><span className="sr-only">Actions</span></th>
        </tr></thead>
        <tbody>
          {requests.map((request) => (
            <tr key={request.id}>
              <td>
                <span className="leave-cell">
                  <span className="mini-icon"><Icon name="leaf" size={17} /></span>
                  <span>Vacation<small>{colleagueName(request.coverageId)} · Coverage</small></span>
                </span>
              </td>
              <td className="request-id">{request.id}</td>
              <td>{dateLabel(request.startDate)}<small>to {dateLabel(request.endDate)}</small></td>
              <td>{countWeekdays(request.startDate, request.endDate)}</td>
              <td><StatusBadge status={request.status} /></td>
              <td>
                <button className="text-button" {...attrs("vacation-view-" + request.id, "vacation-view")}
                  onClick={() => onView(request)}
                  aria-label={"View vacation starting " + dateLabel(request.startDate)}>
                  View <Icon name="arrow" size={15} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
