"use client";

import Link from "next/link";
import { prefetchResource } from "../../../lib/use-resource";

/** Link to a case page that starts loading the case when it is hovered, focused or touched. */
export default function CaseLink({ caseId, ...props }) {
  const warm = () => {
    prefetchResource(`/api/cases/single/${caseId}`);
    prefetchResource(`/api/workflow/cases/${caseId}`);
  };
  return <Link {...props} onMouseEnter={warm} onFocus={warm} onTouchStart={warm} />;
}
