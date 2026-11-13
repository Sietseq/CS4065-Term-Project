import type { ReactNode } from "react";
import { EMPLOYEE, STUDY_POLICY } from "@contoso/shared";
import type { VacationPortalController } from "../hooks/useVacationPortal";
import { Brand } from "./vacation/Brand";
import { Icon } from "./vacation/Icon";
import { attrs, dateLabel } from "./vacation/utils";
import type { StudySessionHandle } from "./assistant/useStudySession";

interface VacationPortalProps {
  portal: VacationPortalController;
  onExit: () => void;
  /**
   * Optional study-condition panel rendered beside the workflow, such as the AI companion. Only the
   * AI-learning page passes one, so the workflow itself stays identical in every mode.
   */
  companion?: ReactNode;
  sessionStatus?: StudySessionHandle;
  children: ReactNode;
}

/** Shared navigation and shell; page-specific experiences can add their own content. */
export function VacationPortal({ portal, onExit, companion, sessionStatus, children }: VacationPortalProps) {
  const { view, navigate, notice, dismissNotice } = portal;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand dark />
        <nav aria-label="Main navigation">
          <button className={view === "dashboard" ? "nav-item active" : "nav-item"}
            {...attrs("nav-dashboard")} aria-current={view === "dashboard" ? "page" : undefined}
            onClick={() => navigate("dashboard")}>
            <Icon name="grid" /> Overview
          </button>
          <button className={view !== "dashboard" ? "nav-item active" : "nav-item"}
            {...attrs("nav-vacation-requests")} aria-current={view !== "dashboard" ? "page" : undefined}
            onClick={() => navigate("requests")}>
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
          {sessionStatus?.error && <p role="alert">Study session unavailable: {sessionStatus.error}</p>}
          {sessionStatus && !sessionStatus.error && !sessionStatus.sessionId && <p role="status">Setting up study session…</p>}
          {notice && (
            <div className="success-banner" role="status">
              <Icon name="check" />
              <span>{notice}</span>
              <button aria-label="Dismiss confirmation" {...attrs("vacation-dismiss-success")}
                onClick={dismissNotice}>×</button>
            </div>
          )}
          {children}
          <footer className="portal-footer">Fictional data. Changes reset on refresh.</footer>
        </main>
      </div>
      {companion}
    </div>
  );
}
