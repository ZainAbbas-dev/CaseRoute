"use client";

import ContentPlaceholder from "../../../../../components/content-placeholder";

import useCaseUpdates from "../../../../../lib/use-case-updates";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowUpRight, Check, MessageSquare } from "lucide-react";
import axios from "axios";
import useAuthStore from "../../../../../store/useAuthStore";
import { apiBase, authHeaders } from "../../../../../lib/api";
import styles from "./workspace.module.css";
import DocumentPanel from "../../../_components/document-panel";
import CaseProgress from "../../../_components/case-progress";
import WorkspaceHeader from "../../../_components/workspace-header";

const stages = [
  { status: "DRAFT", label: "Draft" }, { status: "SUBMITTED", label: "Submitted" },
  { status: "UNDER_ASSESSMENT", label: "Under assessment" },
  { status: "AWAITING_ASSIGNMENT", label: "Awaiting lawyer assignment" },
  { status: "ASSIGNED", label: "Assigned" }, { status: "IN_PROGRESS", label: "In progress" },
  { status: "RESOLVED", label: "Resolved" }, { status: "CLOSED", label: "Closed" },
];

function CaseStages({ status }) {
  if (status === "CANCELLED" || status === "ON_HOLD") {
    return <p role="status">{status === "ON_HOLD" ? "On hold" : "Cancelled"}</p>;
  }
  const current = stages.findIndex((stage) => stage.status === status);
  return (
    <ol className={styles.stages}>
      {stages.map(({ label, description }, index) => (
        <li key={label} aria-current={index === current ? "step" : undefined} className={styles.stage}>
          <span className={styles.marker} data-complete={index < current}>
            {index < current && <Check size={16} />}
          </span>
          <div><strong>{label}</strong><p>{description}</p></div>
        </li>
      ))}
    </ol>
  );
}

export default function CaseDetailsPage() {
  const { id } = useParams();
  const { user } = useAuthStore();
  const router = useRouter();
  const liveRevision = useCaseUpdates(id);
  const [detail, setDetail] = useState(null);
  const [message, setMessage] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const caseUrl = `${apiBase}/api/cases`;
  const chatUrl = `/dashboard/chat/${id}`;

  useEffect(() => {
    if (!user) {
      router.replace("/login");
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const { data } = await axios.get(`${caseUrl}/single/${id}`, { signal, headers: authHeaders() });
        setDetail(data);
        setLoadError("");
        if (data.lawyerId) {
          const response = await axios.get(`${apiBase}/api/messages/${id}`, { signal, headers: authHeaders() }).catch(() => null);
          setMessage(response?.data.findLast((item) => item.senderId === data.lawyerId) ?? null);
        } else {
          setMessage(null);
        }
      } catch (error) {
        if (!signal.aborted) setLoadError(error.response?.data?.error || "Could not load this case.");
      }
    }
    load();
    window.addEventListener("focus", load);
    return () => {
      controller.abort();
      window.removeEventListener("focus", load);
    };
  }, [caseUrl, id, router, user, revision, liveRevision]);

  const resolved = ["RESOLVED", "CLOSED", "CANCELLED"].includes(detail?.status);
  const isLawyer = user?.role === "LAWYER";
  const lawyer = detail?.lawyer?.name;

  return (
    <div className={styles.workspace}>
      <WorkspaceHeader messagesHref={lawyer ? chatUrl : undefined} />
      <main className={styles.main}>
        <div className={styles.crumb}><Link prefetch={true} href={isLawyer ? "/dashboard/lawyer" : "/dashboard/user"}>My cases</Link><span aria-hidden="true"> / </span>Case {id}</div>
        {loadError ? <p role="alert">{loadError}</p> : !detail ? <ContentPlaceholder /> : (
          <div className={styles.layout}>
            <section className={styles.panel} aria-label="Case stages"><CaseStages status={detail.status} /></section>
            <section className={styles.panel}>
              <p className={styles.reference}>Case {id}</p>
              <h1>{detail.title}</h1>
              <dl className={styles.facts}>
                <div><dt>Lawyer</dt><dd>{lawyer || "Awaiting assignment"}</dd></div>
                {detail.category && <div><dt>Matter type</dt><dd>{detail.category}</dd></div>}
                {detail.urgency && <div><dt>Priority</dt><dd>{detail.urgency.toLowerCase()}</dd></div>}
                <div><dt>Evidence ready</dt><dd>{detail._count?.documents ?? 0} scanned documents</dd></div>
              </dl>
              <p className="leading-7">{detail.description}</p>
            </section>
            <div className={styles.content}>
              <section className={styles.hero}>
                <span className={styles.badge}>{resolved ? "Case archive" : "Next action"}</span>
                <h2>{resolved ? "Review your case archive" : lawyer ? "Contact your lawyer" : "Prepare your case documents"}</h2>
                {lawyer && !resolved ? (
                  <Link prefetch={true} className={styles.action} href={chatUrl}>Open messages <ArrowUpRight size={17} /></Link>
                ) : !resolved && <a className={styles.action} href="#case-documents">Go to documents <ArrowUpRight size={17} /></a>}
              </section>
              {lawyer && (
                <section className={`${styles.panel} ${styles.message}`} aria-label="Lawyer messages">
                  <span className={styles.fileIcon}><MessageSquare size={21} /></span>
                  <div><h2>{lawyer}</h2><p>{message?.text || "Open your case conversation to see messages."}</p></div>
                  <Link prefetch={true} className={styles.outline} href={chatUrl}>{message ? "Reply" : "Open messages"}</Link>
                </section>
              )}
              <CaseProgress caseId={id} isLawyer={isLawyer} onChange={() => setRevision((value) => value + 1)} />
              <DocumentPanel caseId={id} userId={user.id} readOnly={resolved} />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
