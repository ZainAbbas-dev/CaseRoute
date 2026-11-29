"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowUpRight, Building2, Check, FileText, MessageSquare, Trash2, Upload } from "lucide-react";
import axios from "axios";
import useAuthStore from "../../../../../store/useAuthStore";
import { apiBase, authHeaders } from "../../../../../lib/api";
import styles from "./workspace.module.css";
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
  const [detail, setDetail] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [message, setMessage] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [uploading, setUploading] = useState(false);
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
        const [{ data }, { data: files }] = await Promise.all([
          axios.get(`${caseUrl}/single/${id}`, { signal, headers: authHeaders() }),
          axios.get(`${caseUrl}/${id}/documents`, { signal, headers: authHeaders() }),
        ]);
        setDetail(data);
        setDocuments(files);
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
  }, [caseUrl, id, router, user, revision]);

  const resolved = ["RESOLVED", "CLOSED", "CANCELLED"].includes(detail?.status);
  const isLawyer = user?.role === "LAWYER";
  const canEditDocuments = !isLawyer && !resolved;
  const latestDocument = documents[0];
  const lawyer = detail?.lawyer?.name;

  async function openDocument(docId) {
    setActionError("");
    try {
      const { data } = await axios.get(`${caseUrl}/documents/view/${docId}`, { headers: authHeaders() });
      const response = await fetch(data.fileData);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = data.fileName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setActionError("Could not download this document.");
    }
  }

  async function uploadDocument(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file || !canEditDocuments) return;
    setUploading(true);
    setActionError("");
    try {
      const fileData = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const { data } = await axios.post(`${caseUrl}/${id}/documents`, {
        fileName: file.name, fileType: file.type || "application/octet-stream", fileData, userId: user.id,
      }, { headers: authHeaders() });
      setDocuments((files) => [data, ...files]);
    } catch (error) {
      setActionError(error.response?.data?.error || "Could not upload this document.");
    } finally {
      setUploading(false);
    }
  }

  async function deleteDocument(docId) {
    if (!canEditDocuments || !window.confirm("Remove this document?")) return;
    setActionError("");
    try {
      await axios.delete(`${caseUrl}/documents/${docId}`, { headers: authHeaders() });
      setDocuments((files) => files.filter((file) => file.id !== docId));
    } catch {
      setActionError("Could not remove this document.");
    }
  }

  return (
    <div className={styles.workspace}>
      <WorkspaceHeader messagesHref={lawyer ? chatUrl : undefined} />
      <main className={styles.main}>
        <div className={styles.crumb}><Link href={isLawyer ? "/dashboard/lawyer" : "/dashboard/user"}>My cases</Link><span aria-hidden="true"> / </span>Case {id}</div>
        {loadError ? <p role="alert">{loadError}</p> : !detail ? <p role="status">Loading case…</p> : (
          <div className={styles.layout}>
            <aside className={styles.panel}>
              <p className={styles.reference}>Case {id}</p>
              <h1>{detail.title}</h1>
              <dl className={styles.facts}>
                <div><dt>Lawyer</dt><dd>{lawyer || "Awaiting assignment"}</dd></div>
                {detail.category && <div><dt>Matter type</dt><dd>{detail.category}</dd></div>}
                {detail.urgency && <div><dt>Priority</dt><dd>{detail.urgency.toLowerCase()}</dd></div>}
              </dl>
              <h2>Case stages</h2>
              <CaseStages status={detail.status} />
            </aside>
            <div className={styles.content}>
              <section className={styles.hero}>
                <Building2 className={styles.art} size={250} strokeWidth={0.65} aria-hidden="true" />
                <span className={styles.badge}>{resolved ? "Case archive" : "Next action"}</span>
                <h2>{resolved ? "Review your case archive" : latestDocument ? "Review your case documents" : lawyer ? "Contact your lawyer" : "Prepare your case documents"}</h2>
                <p>{detail.description}</p>
                {latestDocument ? (
                  <button className={styles.action} onClick={() => openDocument(latestDocument.id)}>Download latest document <ArrowUpRight size={17} /></button>
                ) : lawyer && !resolved ? (
                  <Link className={styles.action} href={chatUrl}>Open messages <ArrowUpRight size={17} /></Link>
                ) : !resolved && <a className={styles.action} href="#case-documents">Go to documents <ArrowUpRight size={17} /></a>}
              </section>
              {lawyer && (
                <section className={`${styles.panel} ${styles.message}`} aria-label="Lawyer messages">
                  <span className={styles.fileIcon}><MessageSquare size={21} /></span>
                  <div><h2>{lawyer}</h2><p>{message?.text || "Open your case conversation to see messages."}</p></div>
                  <Link className={styles.outline} href={chatUrl}>{message ? "Reply" : "Open messages"}</Link>
                </section>
              )}
              <CaseProgress caseId={id} isLawyer={isLawyer} onChange={() => setRevision((value) => value + 1)} />
              <section id="case-documents" className={styles.panel}>
                <div className={styles.sectionHeading}>
                  <h2>Documents</h2>
                  {canEditDocuments && <label className={styles.outline}>
                    <Upload size={16} /> {uploading ? "Uploading…" : "Upload"}
                    <input className="sr-only" type="file" onChange={uploadDocument} disabled={uploading} />
                  </label>}
                </div>
                {actionError && <p role="alert">{actionError}</p>}
                {documents.length === 0 && <p>No documents have been added to this case.</p>}
                <ul>
                  {documents.map((doc) => (
                    <li key={doc.id} className={styles.file}>
                      <span className={styles.fileIcon}><FileText size={20} /></span>
                      <div><strong>{doc.fileName}</strong><p>{new Date(doc.createdAt).toLocaleDateString()}</p></div>
                      <button className={styles.iconButton} aria-label={`Download ${doc.fileName}`} onClick={() => openDocument(doc.id)}><ArrowUpRight size={20} /></button>
                      {canEditDocuments && <button className={styles.iconButton} aria-label={`Remove ${doc.fileName}`} onClick={() => deleteDocument(doc.id)}><Trash2 size={17} /></button>}
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
