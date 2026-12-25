"use client";

import { CalendarDays } from "lucide-react";
import Agenda from "../../_components/agenda";
import { PageHeader } from "../../../../components/ui";

export default function SchedulePage() {
  return (
    <>
      <PageHeader title="Hearings and deadlines" description="Upcoming court hearings and deadlines across your open cases, added by your lawyer." />
      <Agenda caseBase="/dashboard/user/case" emptyIcon={CalendarDays} emptyText="When your lawyer adds a hearing or deadline to one of your cases, it appears here." />
    </>
  );
}
