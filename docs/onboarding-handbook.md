# Contoso time-off handbook

Fictional onboarding material for the CS4065 vacation-request study. Contoso is not a real
employer and nothing here is employment advice. The portal stores requests in memory only and
sends nothing to anyone. Use fictional information when you fill in a request.

## Where things are in the portal

The portal has two screens in the left navigation. **Overview** shows your leave balance and your
most recent requests. **Vacation requests** lists every request with filters for pending, approved,
and rejected.

Selecting **Vacation request** opens the request form. Selecting a row in the requests list opens
**Request details**, which shows one request and, when that request is still pending, an
**Edit details** action. From the form, **Review request** opens a review step, and the review step
confirms with **Confirm request** for a new request or **Confirm changes** for an edit. **Cancel**
and the back action return without saving.

## Reading your leave balance

The Overview balance has three numbers. **Annual allowance** is your total fictional allowance for
the year: 25 days. **Reserved leave** is the weekdays already held by your pending and approved
requests. **Available leave** is the allowance minus reserved leave, and it is the number a new
request is checked against.

Rejected requests reserve nothing, so they never reduce available leave. The review step also shows
**Balance after this request** so you can see the effect before you confirm.

## How leave days are counted

Start and end dates are both included in the request. Only Monday through Friday count as leave
days, so weekend dates inside a period are not charged against your balance. A period must contain
at least one weekday; a Saturday-to-Sunday request is not valid.

Public holidays are **not** excluded in this version of the study. A weekday that happens to be a
holiday still counts as a leave day. The review step shows the calculated **Leave days** for your
dates, and that calculated number is what is checked against your available leave.

## How much notice a request needs

The study uses a fixed reference date that stands in for "today" so that tasks are repeatable. The
reference date is shown in the portal. Your start date must be at least 5 calendar days after the
reference date. Notice is counted in calendar days, not working days, so weekends count toward the
5 days. A start date earlier than that is rejected with a notice error, and the error message names
the earliest date you can choose.

## Dates that overlap another request

A new or edited request cannot overlap a pending or approved request. Overlap is checked across the
whole period, including the weekend dates inside it, so two requests that touch only on a Saturday
still overlap. Rejected requests are ignored, so you may reuse their dates freely.

When you edit a request, the request's own dates are released before the check runs. Keeping some
or all of the original dates in an edit is therefore fine; it does not overlap itself.

## Choosing a coverage colleague

Every request needs a coverage colleague, chosen from the list in the form. The field cannot be left
empty, and you cannot name yourself. The note field beneath it is optional and free text; leave it
blank if you have nothing to add. Leave type is vacation for every request in this study.

## Submitting a new request

1. Select **Vacation request**.
2. Enter a start date and an end date.
3. Choose a coverage colleague, and add a note if you want one.
4. Select **Review request** and check the calculated leave days and the balance after the request.
5. Select **Confirm request**.

The request is saved as pending and appears at the top of the requests list with a new identifier.
If something is wrong, the form shows a message on the field that needs attention and nothing is
saved until it is fixed.

## Changing a request you already submitted

Only pending requests can be changed. Open the request from **Vacation requests**, select
**Edit details**, adjust the dates, coverage colleague, or note, then **Review request** and
**Confirm changes**. Approved and rejected requests are read-only; to change one, you would submit
a new request instead.

An edited request keeps its original identifier and stays pending. Its old dates are released before
the overlap and balance checks run on the new dates, so editing a request never conflicts with
itself and never double-counts against your balance.

## When the form shows an error

The portal checks a request when you ask to review or confirm it, and it explains what to change:

- An invalid or empty date, on the date field that needs it.
- A start date inside the 5-day notice window.
- An end date before the start date.
- A period with no weekday in it.
- Dates that overlap a pending or approved request, including that request's weekends.
- More leave days than your available balance.
- A missing coverage colleague, or yourself named as coverage.

More than one message can appear at once. Fixing the fields and reviewing again re-runs every check.
