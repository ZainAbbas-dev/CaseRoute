"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import axios from "axios";
import { ShieldCheck } from "lucide-react";
import { apiBase } from "../../../../lib/api";
import useResource, { useAction } from "../../../../lib/use-resource";
import { Button, EmptyState, ErrorState, Facts, Input, Notice, PageHeader, Panel, Skeleton, useConfirm } from "../../../../components/ui";

function missingFields(profile) {
  return Object.entries({ barIdImageUrl: "Bar ID image", licenseNumber: "Bar or license number", qualifications: "qualifications", jurisdiction: "jurisdiction" })
    .filter(([key]) => typeof profile?.[key] !== "string" || !profile[key].trim())
    .map(([, label]) => label);
}

function Review({ lawyer, onDone }) {
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const { busy, error, run } = useAction();
  const [confirm, confirmDialog] = useConfirm();
  const profile = lawyer.lawyerProfile;
  const missing = missingFields(profile);

  async function decide(decision) {
    if (decision === "reject") {
      if (!reason.trim()) return setReasonError("Explain why you are declining, so the lawyer can fix it.");
      if (!(await confirm({ title: `Decline ${lawyer.name}'s verification?`, description: "They will see your reason and can resubmit their credentials.", confirmLabel: "Decline verification" }))) return;
    }
    setReasonError("");
    const result = await run((options) => axios.put(`${apiBase}/api/admin/lawyer/${lawyer.id}/${decision}`, { reason }, options), "Could not save this decision. Try again.");
    if (result.ok) onDone(result.value.data.message);
  }

  return (
    <li id={`lawyer-review-${lawyer.id}`} tabIndex={-1}>
      {confirmDialog}
      <Panel as="article" title={lawyer.name} description={lawyer.email}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Facts items={[
            { label: "Specialization", value: profile?.specialization || "Not provided" },
            { label: "Bar or license number", value: profile?.licenseNumber || "Missing" },
            { label: "Jurisdiction", value: profile?.jurisdiction || "Missing" },
            { label: "Qualifications", value: profile?.qualifications || "Missing" },
          ]} />
          {profile?.barIdImageUrl
            ? <Image unoptimized src={profile.barIdImageUrl} width={320} height={200} className="h-auto w-full rounded-[6px] border border-border object-contain" alt={`Bar ID for ${lawyer.name}`} />
            : <p className="text-sm text-muted">No Bar ID image uploaded.</p>}
        </div>
        <div className="mt-6 grid gap-4 border-t border-border pt-6">
          {error && <Notice tone="danger">{error}</Notice>}
          {missing.length > 0 && <Notice tone="warning" title="Approval unavailable"><p id={`verification-missing-${lawyer.id}`}>The lawyer must add: {missing.join(", ")}.</p></Notice>}
          <Input label="Review reason" maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} error={reasonError}
            hint="Required when declining. Shown to the lawyer." optional />
          <div className="flex flex-wrap gap-3">
            <Button busy={busy} disabled={busy || missing.length > 0} onClick={() => decide("verify")} aria-describedby={missing.length ? `verification-missing-${lawyer.id}` : undefined}>Approve lawyer</Button>
            <Button variant="danger-outline" disabled={busy || !profile?.barIdImageUrl} onClick={() => decide("reject")}>Decline verification</Button>
          </div>
        </div>
      </Panel>
    </li>
  );
}

export default function VerificationQueuePage() {
  const queue = useResource("/api/admin/verification-queue", { fallback: "Could not load the verification queue." });
  const [message, setMessage] = useState("");
  const loaded = !!queue.data;

  // Links from the lawyer registry point at one review: bring it into view once the queue has loaded.
  useEffect(() => {
    if (!loaded || !window.location.hash.startsWith("#lawyer-review-")) return;
    const target = document.getElementById(window.location.hash.slice(1));
    target?.scrollIntoView({ block: "start" });
    target?.focus({ preventScroll: true });
  }, [loaded]);

  return (
    <>
      <PageHeader title="Lawyer verification" description="Lawyers waiting for review, oldest first. Check each Bar ID against the details they entered." />
      {message && <div className="mb-6"><Notice tone="success" role="status">{message}</Notice></div>}
      {queue.error ? <ErrorState message={queue.error} onRetry={queue.reload} /> : queue.loading ? <Skeleton lines={8} label="Loading verification queue" /> : queue.data.length === 0 ? (
        <Panel><EmptyState icon={ShieldCheck} title="No lawyers waiting for review">New lawyer registrations appear here once they upload their credentials.</EmptyState></Panel>
      ) : (
        <ul className="grid gap-6" aria-label="Lawyers waiting for verification">
          {queue.data.map((lawyer) => <Review key={lawyer.id} lawyer={lawyer} onDone={(text) => { setMessage(text); queue.reload(); }} />)}
        </ul>
      )}
    </>
  );
}
