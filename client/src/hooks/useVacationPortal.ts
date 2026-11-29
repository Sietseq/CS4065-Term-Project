import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  STUDY_POLICY, createSeedRequests, validateVacation,
  countWeekdays, reservedDays,
  type VacationDraft, type VacationRequest, type RequestStatus, type ValidationIssue,
} from "@contoso/shared";
import { countFailedReview, fetchSessionRequests, ScenarioApiError, submitScenarioForm } from "../components/scenarios/scenarioApi";
import { blankDraft } from "../components/vacation/utils";

export type VacationView = "dashboard" | "requests" | "details" | "form" | "review";
export type RequestFilter = "all" | RequestStatus;

export function useVacationPortal(sessionId: string | null, evaluation = false) {
  const [view, setView] = useState<VacationView>("dashboard");
  const [requests, setRequests] = useState<VacationRequest[]>(createSeedRequests);
  const [requestsLoaded, setRequestsLoaded] = useState(false);
  const [requestError, setRequestError] = useState("");
  const [filter, setFilter] = useState<RequestFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string>();
  const [draft, setDraft] = useState<VacationDraft>(blankDraft);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [notice, setNotice] = useState("");
  const [changed, setChanged] = useState(false);
  const [draftChanged, setDraftChanged] = useState(false);
  const [taskSubmission, setTaskSubmission] = useState<boolean | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    setRequestsLoaded(false);
    setRequestError("");
    if (!sessionId) return;
    void fetchSessionRequests(sessionId).then(value => {
      if (active) { setRequests(value); setRequestsLoaded(true); }
    }).catch(error => {
      if (active) { setRequestError(error instanceof Error ? error.message : "Could not load saved requests."); setRequestsLoaded(true); }
    });
    return () => { active = false; };
  }, [sessionId]);

  useEffect(() => {
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      if (changed || draftChanged) { event.preventDefault(); event.returnValue = ""; }
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [changed, draftChanged]);

  useEffect(() => { headingRef.current?.focus(); }, [view]);
  useEffect(() => { if (issues.length) errorsRef.current?.focus(); }, [issues]);

  function navigate(next: VacationView) {
    if (draftChanged && !window.confirm("Discard your unfinished request?")) return;
    setDraftChanged(false); setIssues([]); setView(next);
  }
  function openRequest(request: VacationRequest) {
    if (draftChanged && !window.confirm("Discard your unfinished request?")) return;
    setSelectedId(request.id); setDraftChanged(false); setIssues([]); setView("details");
  }
  function startForm(request?: VacationRequest) {
    setEditingId(request?.id);
    setDraft(request ? { startDate: request.startDate, endDate: request.endDate, coverageId: request.coverageId, note: request.note } : blankDraft());
    setIssues([]); setNotice(""); setDraftChanged(false); setView("form");
  }
  function updateDraft(field: keyof VacationDraft, value: string) {
    setDraft(previous => ({ ...previous, [field]: value })); setDraftChanged(true); setIssues([]);
  }
  function review(event: FormEvent<HTMLFormElement>, scenarioId: string) {
    event.preventDefault();
    const nextIssues = validateVacation(draft, requests, editingId);
    setIssues(nextIssues);
    if (evaluation && sessionId && nextIssues.length) countFailedReview(sessionId, scenarioId);
    if (!nextIssues.length) setView("review");
  }
  async function confirmRequest(scenarioId: string) {
    if (!sessionId) return;
    try {
      const result = await submitScenarioForm(sessionId, scenarioId, draft, editingId, evaluation);
      setRequests(result.requests); setRequestsLoaded(true); setRequestError("");
      setTaskSubmission(result.taskCompleted); setChanged(true); setDraftChanged(false); setView("requests"); setFilter("all");
      setNotice("Request saved.");
    } catch (error) {
      if (error instanceof ScenarioApiError && error.issues.length) setIssues(error.issues);
      else setIssues([{ code: "DATE", field: "form", message: error instanceof Error ? error.message : "The request could not be saved. Try again." }]);
      setView("form");
    }
  }

  const reserved = reservedDays(requests);
  const available = STUDY_POLICY.annualAllowance - reserved;
  const formAvailable = STUDY_POLICY.annualAllowance - reservedDays(requests, editingId);
  const days = countWeekdays(draft.startDate, draft.endDate);
  const selected = requests.find(request => request.id === selectedId);

  return {
    view, requests, requestsLoaded, requestError, filter, setFilter, selected, editingId, draft, issues, notice,
    reserved, available, formAvailable, days, headingRef, errorsRef, taskSubmission,
    navigate, openRequest, startForm, updateDraft, review, confirmRequest,
    resetScenario(rows: VacationRequest[]) {
      setRequests(rows); setRequestsLoaded(true); setView("dashboard"); setIssues([]); setNotice("");
      setDraftChanged(false); setChanged(false); setSelectedId(null); setEditingId(undefined); setDraft(blankDraft());
      setTaskSubmission(null); setFilter("all"); setRequestError("");
    },
    clearTaskSubmission: () => setTaskSubmission(null),
    backToForm: () => setView("form"), dismissNotice: () => setNotice(""),
  };
}

export type VacationPortalController = ReturnType<typeof useVacationPortal>;
