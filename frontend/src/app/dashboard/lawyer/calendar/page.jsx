"use client";

import { CalendarDays } from "lucide-react";
import Agenda from "../../_components/agenda";
import { PageHeader } from "../../../../components/ui";

export default function LawyerCalendarPage() {
  return (
    <>
      <PageHeader title="Calendar" description="Upcoming court hearings and deadlines across your open cases." />
      <Agenda caseBase="/dashboard/lawyer/case" emptyIcon={CalendarDays} emptyText="Add hearings and deadlines from the overview of each case." />
    </>
  );
}
