import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  STUDY_POLICY, createSeedRequests, validateVacation, saveVacation,
  countWeekdays, reservedDays,
  type VacationDraft, type VacationRequest, type RequestStatus, type ValidationIssue,
} from "@contoso/shared";
import { blankDraft } from "../components/vacation/utils";

export type VacationView = "dashboard" | "requests" | "details" | "form" | "review";
export type RequestFilter = "all" | RequestStatus;

/** All workflow state and policy checks live here, independent of any study-mode page. */
export function useVacationPortal() {
  const [view, setView] = useState<VacationView>("dashboard");
  const [requests, setRequests] = useState<VacationRequest[]>(createSeedRequests);
  const [filter, setFilter] = useState<RequestFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string>();
  const [draft, setDraft] = useState<VacationDraft>(blankDraft);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [notice, setNotice] = useState("");
  const [changed, setChanged] = useState(false);
  const [draftChanged, setDraftChanged] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      if (changed || draftChanged) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [changed, draftChanged]);

  useEffect(() => { headingRef.current?.focus(); }, [view]);
  useEffect(() => { if (issues.length) errorsRef.current?.focus(); }, [issues]);

  function navigate(next: VacationView) {
    if (draftChanged && !window.confirm("Discard your unfinished request?")) return;
    setDraftChanged(false);
    setIssues([]);
    setView(next);
  }

  function openRequest(request: VacationRequest) {
    if (draftChanged && !window.confirm("Discard your unfinished request?")) return;
    setSelectedId(request.id);
    setDraftChanged(false);
    setIssues([]);
    setView("details");
  }

  function startForm(request?: VacationRequest) {
    setEditingId(request?.id);
    setDraft(request ? {
      startDate: request.startDate,
      endDate: request.endDate,
      coverageId: request.coverageId,
      note: request.note,
    } : blankDraft());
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

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextIssues = validateVacation(draft, requests, editingId);
    setIssues(nextIssues);
    if (!nextIssues.length) setView("review");
  }

  function confirmRequest() {
    const result = saveVacation(requests, draft, "VAC-" + crypto.randomUUID(), editingId);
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
    setNotice(editingId
      ? "Request updated in this demo. Its status is still pending."
      : "Request added to this demo with pending status.");
  }

  const reserved = reservedDays(requests);
  const available = STUDY_POLICY.annualAllowance - reserved;
  const formAvailable = STUDY_POLICY.annualAllowance - reservedDays(requests, editingId);
  const days = countWeekdays(draft.startDate, draft.endDate);
  const selected = requests.find((request) => request.id === selectedId);

  return {
    view, requests, filter, setFilter, selected, editingId, draft, issues, notice,
    reserved, available, formAvailable, days, headingRef, errorsRef,
    navigate, openRequest, startForm, updateDraft, review, confirmRequest,
    backToForm: () => setView("form"),
    dismissNotice: () => setNotice(""),
  };
}

export type VacationPortalController = ReturnType<typeof useVacationPortal>;
