import type { VacationPortalController } from "../../hooks/useVacationPortal";
import { Dashboard } from "./Dashboard";
import { RequestDetails } from "./RequestDetails";
import { RequestForm } from "./RequestForm";
import { RequestList } from "./RequestList";
import { RequestReview } from "./RequestReview";

/** Same screens and validation flow for document, assisted and assessment pages. */
export function VacationScreens({
  portal,
  scenarioId,
}: {
  portal: VacationPortalController;
  scenarioId: string;
}) {
  const {
    view,
    requests,
    filter,
    setFilter,
    selected,
    editingId,
    draft,
    issues,
    reserved,
    available,
    formAvailable,
    days,
    headingRef,
    errorsRef,
    navigate,
    openRequest,
    startForm,
    updateDraft,
    review,
    confirmRequest,
    backToForm,
  } = portal;

  switch (view) {
    case "dashboard":
      return (
        <Dashboard
          requests={requests}
          available={available}
          reserved={reserved}
          headingRef={headingRef}
          onCreate={() => startForm()}
          onViewAll={() => navigate("requests")}
          onViewRequest={openRequest}
        />
      );
    case "requests":
      return (
        <RequestList
          requests={requests}
          filter={filter}
          onFilterChange={setFilter}
          headingRef={headingRef}
          onCreate={() => startForm()}
          onViewRequest={openRequest}
        />
      );
    case "details":
      return selected ? (
        <RequestDetails
          request={selected}
          headingRef={headingRef}
          onBack={() => navigate("requests")}
          onEdit={() => startForm(selected)}
        />
      ) : null;
    case "form":
      return (
        <RequestForm
          draft={draft}
          issues={issues}
          days={days}
          available={formAvailable}
          isEditing={Boolean(editingId)}
          headingRef={headingRef}
          errorsRef={errorsRef}
          onChange={updateDraft}
          onReview={event => review(event, scenarioId)}
          onBack={() => navigate(editingId ? "details" : "requests")}
          onCancel={() => navigate(editingId ? "details" : "requests")}
        />
      );
    case "review":
      return (
        <RequestReview
          draft={draft}
          days={days}
          available={formAvailable}
          isEditing={Boolean(editingId)}
          headingRef={headingRef}
          onBack={backToForm}
          onEdit={backToForm}
          onSubmit={() => confirmRequest(scenarioId)}
        />
      );
  }
}
