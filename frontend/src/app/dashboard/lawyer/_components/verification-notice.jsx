"use client";

import { ButtonLink, Notice } from "../../../../components/ui";

const states = {
  pending: { tone: "info", title: "Your account is under review", body: "A CaseRoute administrator checks your Bar credentials before clients can find you. Make sure your professional profile is complete." },
  rejected: { tone: "danger", title: "Your verification was declined", body: "Update your credentials in your professional profile to request another review." },
  suspended: { tone: "warning", title: "Your profile is suspended", body: "You won't receive new case requests while your profile is suspended." },
  banned: { tone: "danger", title: "Your account can no longer take cases", body: "Your account reached three strikes. Contact CaseRoute administration if you believe this is a mistake." },
};

/** Shows the lawyer's verification state, unless they are approved. */
export default function VerificationNotice({ verification }) {
  const state = verification && states[verification.status];
  if (!state) return null;
  return (
    <Notice tone={state.tone} title={state.title}
      actions={verification.status !== "banned" && <ButtonLink href="/dashboard/lawyer/profile" variant="secondary" size="small">Manage credentials</ButtonLink>}>
      <p>{state.body}</p>
      {verification.review?.reason && <p className="mt-1"><strong>Administrator&apos;s note:</strong> {verification.review.reason}</p>}
    </Notice>
  );
}
