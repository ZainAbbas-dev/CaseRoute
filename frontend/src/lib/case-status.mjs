// Case status vocabulary shared by every screen. Values mirror the backend
// workflow in backend/services/case-workflow.js.
const labels = {
  DRAFT: 'Draft', SUBMITTED: 'Submitted', UNDER_ASSESSMENT: 'Under assessment',
  AWAITING_ASSIGNMENT: 'Awaiting assignment', ASSIGNED: 'Assigned', IN_PROGRESS: 'In progress',
  ON_HOLD: 'On hold', RESOLVED: 'Resolved', CLOSED: 'Closed', CANCELLED: 'Cancelled',
};
const tones = {
  DRAFT: 'neutral', SUBMITTED: 'warning', UNDER_ASSESSMENT: 'warning', AWAITING_ASSIGNMENT: 'warning',
  ASSIGNED: 'info', IN_PROGRESS: 'info', ON_HOLD: 'warning', RESOLVED: 'success', CLOSED: 'success', CANCELLED: 'neutral',
};

/** Stops on the case route, in order. ON_HOLD sits on the "In progress" stop. */
export const routeStops = [
  { status: 'DRAFT', label: 'Draft' },
  { status: 'SUBMITTED', label: 'Submitted' },
  { status: 'UNDER_ASSESSMENT', label: 'Assessment' },
  { status: 'AWAITING_ASSIGNMENT', label: 'Finding a lawyer' },
  { status: 'ASSIGNED', label: 'Lawyer assigned' },
  { status: 'IN_PROGRESS', label: 'In progress' },
  { status: 'RESOLVED', label: 'Resolved' },
  { status: 'CLOSED', label: 'Closed' },
];

export const activeStatuses = ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'];
export const pendingStatuses = ['SUBMITTED', 'UNDER_ASSESSMENT', 'AWAITING_ASSIGNMENT'];
export const finishedStatuses = ['RESOLVED', 'CLOSED', 'CANCELLED'];

export function statusLabel(status) {
  return labels[status] ?? humanize(status);
}

export function statusTone(status) {
  return tones[status] ?? 'neutral';
}

/** Turns an enum such as COURT_FILING into "Court filing". */
export function humanize(value) {
  if (!value) return '';
  const text = String(value).replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Position of a status on the route: index of the current stop and its state. */
export function routePosition(status) {
  if (status === 'CANCELLED') return { index: -1, state: 'cancelled' };
  if (status === 'ON_HOLD') return { index: routeStops.findIndex((stop) => stop.status === 'IN_PROGRESS'), state: 'hold' };
  const index = routeStops.findIndex((stop) => stop.status === status);
  if (status === 'CLOSED') return { index, state: 'complete' };
  return { index, state: 'current' };
}

/** What the client should do next for a case, or null if they are waiting on someone else. */
export function clientNextStep(record, unread = 0) {
  switch (record.status) {
    case 'DRAFT': return { label: 'Submit your draft', detail: 'Your case is saved as a draft. Review it and submit when ready.' };
    case 'SUBMITTED': return { label: 'Run the category assessment', detail: 'Get a suggested category and urgency for your case.' };
    case 'UNDER_ASSESSMENT': return { label: 'Confirm the case category', detail: 'Check the suggested category so we can find matching lawyers.' };
    case 'AWAITING_ASSIGNMENT': return record.lawyer ? null : { label: 'Choose a lawyer', detail: 'Review recommended lawyers and send a request, or wait for a reply to your open request.' };
    case 'RESOLVED': return { label: 'Review the resolution and close the case', detail: 'Your lawyer marked this case as resolved.' };
    default: return unread > 0 ? { label: 'Reply to your lawyer', detail: `You have ${unread} unread ${unread === 1 ? 'message' : 'messages'}.` } : null;
  }
}
