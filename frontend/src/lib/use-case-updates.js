"use client";

import { useEffect, useState } from "react";

export const CASE_CHANGED = "caseroute:case-changed";

export default function useCaseUpdates(caseId) {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const refresh = event => {
      if (!caseId || !event.detail?.caseId || Number(caseId) === event.detail.caseId) {
        setRevision(value => value + 1);
      }
    };
    window.addEventListener(CASE_CHANGED, refresh);
    return () => window.removeEventListener(CASE_CHANGED, refresh);
  }, [caseId]);
  return revision;
}
