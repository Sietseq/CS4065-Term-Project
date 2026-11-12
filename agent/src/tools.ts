/**
 * The assistant's tools. Every one of them is read-only by construction: there is no tool that can
 * create, edit, or cancel a request, so the assistant cannot act on the participant's behalf even
 * if the model is asked or tricked into trying. `validateVacation` is a pure function and is used
 * here only to explain a hypothetical, never to save anything.
 */
import { tool } from "langchain";
import { z } from "zod";
import {
  COLLEAGUES,
  STUDY_POLICY,
  countWeekdays,
  reservedDays,
  validateVacation,
} from "@contoso/shared";
import type { Retriever } from "./retriever.ts";
import { formatContext } from "./retriever.ts";
import type { Citation, WorkflowState } from "./types.ts";

/** Explanations for each stable validation code, phrased as guidance rather than a restatement. */
export const VALIDATION_GUIDANCE: Record<string, string> = {
  DATE: "A date is missing or not a real calendar date. Both the start and end date must be filled in with a valid date.",
  NOTICE: `The start date is inside the notice window. It must be at least ${STUDY_POLICY.noticeDays} calendar days after the study reference date (${STUDY_POLICY.referenceDate}), and weekends count toward those days.`,
  ORDER: "The end date falls before the start date. The end date must be on or after the start date.",
  WEEKDAYS: "The period contains no weekday. Monday to Friday are the only days that count as leave, so a weekend-only request is not valid.",
  OVERLAP: "The dates overlap a pending or approved request. Overlap includes the weekend dates inside the other request's period. Rejected requests are ignored, so their dates are free to reuse.",
  BALANCE: "The request needs more leave days than are available. Available leave is the annual allowance minus the weekdays reserved by pending and approved requests.",
  COVERAGE: "A coverage colleague is required, and it cannot be the requesting employee. Pick someone from the list in the form.",
  NOT_EDITABLE: "Only a pending request can be edited. Approved and rejected requests are read-only; a new request would have to be submitted instead.",
};

/** Collects the citations produced by the retrieval tool during one turn. */
export interface CitationCollector {
  record(citations: Citation[]): void;
}

export interface ToolContext {
  retriever: Retriever;
  state?: WorkflowState;
  collector: CitationCollector;
  topK: number;
}

/** Retrieval over the onboarding handbook and the canonical policy. */
export function searchDocsTool(context: ToolContext) {
  return tool(
    async ({ query }: { query: string }) => {
      const hits = await context.retriever.search(query, { k: context.topK });
      context.collector.record(
        hits.map(hit => ({ id: hit.id, source: hit.source, heading: hit.heading, score: hit.score })),
      );
      return formatContext(hits);
    },
    {
      name: "search_onboarding_docs",
      description:
        "Search the Contoso onboarding handbook and vacation policy. Use this for any question about " +
        "rules, balances, notice, overlap, coverage, or how to use the portal. Pass a focused natural " +
        "language query.",
      schema: z.object({ query: z.string().min(1).describe("What to look up, in natural language.") }),
    },
  );
}

/** The participant's current balance and requests, derived from the live workflow state. */
export function leaveSummaryTool(context: ToolContext) {
  return tool(
    async () => {
      const state = context.state;
      if (!state) return "The current workflow state is not available in this session.";
      const reserved = reservedDays(state.requests);
      const lines = [
        `Annual allowance: ${STUDY_POLICY.annualAllowance} days.`,
        `Reserved by pending and approved requests: ${reserved} days.`,
        `Available leave: ${STUDY_POLICY.annualAllowance - reserved} days.`,
        `Study reference date: ${STUDY_POLICY.referenceDate}.`,
        `Current screen: ${state.screen}${state.editingId ? ` (editing ${state.editingId})` : ""}.`,
        "Requests:",
        ...state.requests.map(
          request =>
            `  ${request.id}: ${request.startDate} to ${request.endDate}, ${request.status}, ` +
            `${countWeekdays(request.startDate, request.endDate)} leave days, coverage ${request.coverageId}`,
        ),
      ];
      if (state.draft) {
        lines.push(
          `Form in progress: start ${state.draft.startDate || "(empty)"}, end ${state.draft.endDate || "(empty)"}, ` +
            `coverage ${state.draft.coverageId || "(empty)"}.`,
        );
      }
      return lines.join("\n");
    },
    {
      name: "get_leave_summary",
      description:
        "Read the employee's current leave balance, their existing requests with statuses, and what " +
        "they currently have entered in the form. Use this before answering anything about their own " +
        "dates, balance, or requests.",
      schema: z.object({}),
    },
  );
}

/** Explains a validation code without restating the portal's own error text. */
export function explainValidationTool() {
  return tool(
    async ({ code }: { code: string }) => VALIDATION_GUIDANCE[code] ?? `There is no validation rule named "${code}".`,
    {
      name: "explain_validation_error",
      description:
        "Explain what a specific validation code means and how to resolve it. Valid codes: " +
        `${Object.keys(VALIDATION_GUIDANCE).join(", ")}.`,
      schema: z.object({ code: z.string().describe("The validation code to explain.") }),
    },
  );
}

/**
 * Checks a hypothetical set of dates against the policy and reports what would happen. This runs
 * the same pure validation function the portal uses, and saves nothing.
 */
export function checkDatesTool(context: ToolContext) {
  return tool(
    async ({ startDate, endDate, coverageId }: { startDate: string; endDate: string; coverageId?: string }) => {
      const requests = context.state?.requests ?? [];
      const editingId = context.state?.editingId;
      const draft = {
        startDate,
        endDate,
        // Fall back to a valid colleague so that an unrelated coverage error does not mask the
        // date feedback the participant actually asked about.
        coverageId: coverageId ?? context.state?.draft?.coverageId ?? COLLEAGUES[0]?.id ?? "",
        note: "",
      };
      const issues = validateVacation(draft, requests, editingId);
      const days = countWeekdays(startDate, endDate);
      if (issues.length === 0) {
        return `These dates would be accepted. Leave days counted: ${days}. Nothing has been submitted; the employee still has to review and confirm the request themselves.`;
      }
      return [
        `These dates would be rejected. Leave days counted: ${days}.`,
        ...issues.map(issue => `${issue.code} (${issue.field}): ${VALIDATION_GUIDANCE[issue.code] ?? issue.message}`),
        "Nothing has been submitted or changed.",
      ].join("\n");
    },
    {
      name: "check_dates",
      description:
        "Check what the portal would say about a specific pair of dates, including the number of " +
        "leave days they use. This only previews the outcome: it never submits, saves, or changes a " +
        "request. Use it to explain why dates the employee is considering would or would not work.",
      schema: z.object({
        startDate: z.string().describe("Start date as YYYY-MM-DD."),
        endDate: z.string().describe("End date as YYYY-MM-DD."),
        coverageId: z
          .string()
          .optional()
          .describe(`Optional coverage colleague id. Valid ids: ${COLLEAGUES.map(c => c.id).join(", ")}.`),
      }),
    },
  );
}

/** Every tool the assistant may use. All read-only; the employee's own id is never a valid coverage. */
export function createTools(context: ToolContext) {
  return [
    searchDocsTool(context),
    leaveSummaryTool(context),
    explainValidationTool(),
    checkDatesTool(context),
  ];
}
