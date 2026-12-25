"use client";

import { useState } from "react";
import { Inbox } from "lucide-react";
import useResource from "../../../../lib/use-resource";
import { EmptyState, ErrorState, PageHeader, Panel, Skeleton, TabPanel, Tabs } from "../../../../components/ui";
import VerificationNotice from "../_components/verification-notice";
import RequestItem from "../_components/request-item";

export default function CaseRequestsPage() {
  const requests = useResource("/api/workflow/requests/incoming", { fallback: "Could not load your case requests.", refreshOnFocus: true });
  const verification = useResource("/api/lawyer/verification", { live: false });
  const [view, setView] = useState("PENDING");
  const all = requests.data ?? [];
  const pending = all.filter((item) => item.status === "PENDING");
  const rows = view === "PENDING" ? pending : all.filter((item) => item.status !== "PENDING");

  return (
    <>
      <PageHeader title="Case requests" description="Clients who asked you to take their case. Screen each one for conflicts before you accept." />
      <div className="mb-6"><VerificationNotice verification={verification.data} /></div>
      {requests.error ? <ErrorState message={requests.error} onRetry={requests.reload} /> : requests.loading ? <Skeleton lines={6} label="Loading case requests" /> : (
        <Panel flush>
          <div className="border-b border-border px-4 pt-2 md:px-6">
            <Tabs label="Request status" value={view} onChange={setView} tabs={[
              { id: "PENDING", label: `Waiting for you (${pending.length})` },
              { id: "PAST", label: `Past requests (${all.length - pending.length})` },
            ]} />
          </div>
          {["PENDING", "PAST"].map((id) => (
            <TabPanel key={id} id={id} active={view === id}>
              {rows.length === 0 ? (
                <EmptyState icon={Inbox} title={id === "PENDING" ? "No requests waiting" : "No past requests"}>
                  {id === "PENDING" ? "When a client asks you to take their case, it appears here." : "Requests you accepted or declined, and ones clients withdrew, appear here."}
                </EmptyState>
              ) : (
                <ul aria-label={id === "PENDING" ? "Requests waiting for you" : "Past requests"}>
                  {rows.map((request) => <RequestItem key={request.id} request={request} onChange={requests.reload} />)}
                </ul>
              )}
            </TabPanel>
          ))}
        </Panel>
      )}
    </>
  );
}
