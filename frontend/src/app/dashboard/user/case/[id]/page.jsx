"use client";

import { useParams } from "next/navigation";
import CaseDetail from "../../../_components/case-detail";

export default function ClientCasePage() {
  const { id } = useParams();
  return <CaseDetail key={id} caseId={id} />;
}
