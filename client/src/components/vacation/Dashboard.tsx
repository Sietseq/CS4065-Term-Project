import { STUDY_POLICY, type VacationRequest } from "@contoso/shared";
import type { Ref } from "react";
import { Icon } from "./Icon";
import { RequestTable } from "./RequestTable";
import { attrs } from "./utils";

interface DashboardProps {
  requests: VacationRequest[];
  reserved: number;
  available: number;
  headingRef: Ref<HTMLHeadingElement>;
  onCreate: () => void;
  onViewAll: () => void;
  onViewRequest: (request: VacationRequest) => void;
}

export function Dashboard({ requests, reserved, available, headingRef, onCreate, onViewAll, onViewRequest }: DashboardProps) {
  return (
    <>
      <div className="page-heading heading-with-action">
        <h1 tabIndex={-1} ref={headingRef}>Overview</h1>
        <button className="button button-primary" {...attrs("vacation-create")} onClick={onCreate}>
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
          <button className="text-button" {...attrs("vacation-view-all")} onClick={onViewAll}>
            View all <Icon name="arrow" size={16} />
          </button>
        </div>
        <RequestTable requests={requests.slice(0, 4)} onView={onViewRequest} />
      </section>
    </>
  );
}
