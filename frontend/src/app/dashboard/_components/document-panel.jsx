"use client";

import ContentPlaceholder from "../../../components/content-placeholder";

import useCaseUpdates from "../../../lib/use-case-updates";

import FieldLabel from "../../../components/field-label";

import { useEffect, useState } from "react";
import axios from "axios";
import { apiBase, authHeaders } from "../../../lib/api";
import styles from "./desk.module.css";

const categories = ["EVIDENCE", "COURT_FILING", "AGREEMENT", "CORRESPONDENCE", "OTHER"];
const name = (value) => value.toLowerCase().replaceAll("_", " ");

export async function downloadDocument(id) {
  const { data } = await axios.get(`${apiBase}/api/documents/${id}/access`, { headers: authHeaders() });
  const element = document.createElement("a");
  let objectUrl;
  if (data.url) {
    element.href = data.url;
  } else if (typeof data.fileData === "string" && /^data:[^,;]*;base64,/.test(data.fileData)) {
    objectUrl = URL.createObjectURL(await (await fetch(data.fileData)).blob());
    element.href = objectUrl;
    element.download = data.fileName;
  } else {
    throw new Error("This document cannot be downloaded.");
  }
  element.click();
  if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export default function DocumentPanel({ caseId, userId, readOnly }) {
  const liveRevision = useCaseUpdates(caseId);
  const [files, setFiles] = useState(null);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const base = `${apiBase}/api/documents`;

  useEffect(() => {
    const controller = new AbortController();
    axios.get(`${base}/case/${caseId}`, { headers: authHeaders(), signal: controller.signal })
      .then(({ data }) => setFiles(data)).catch((error) => {
        if (!controller.signal.aborted) setError(error.response?.data?.error || "Could not load documents.");
      });
    return () => controller.abort();
  }, [base, caseId, revision, liveRevision]);

  async function upload(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    setProgress(0);
    setBusy(true);
    try {
      const result = await axios.post(`${base}/case/${caseId}`, data, {
        headers: authHeaders(),
        onUploadProgress: ({ loaded, total }) => { if (total) setProgress(Math.round(loaded / total * 100)); },
      });
      if (result.data.some((item) => item.storageState === "UPLOAD_FAILED")) setError("Some files could not be stored.");
      form.reset();
    } catch (error) {
      setError(error.response?.data?.error || "Could not upload documents.");
    } finally {
      setProgress(null);
      setBusy(false);
      setRevision((value) => value + 1);
    }
  }

  async function action(file, operation) {
    setError("");
    try {
      if (operation === "download") await downloadDocument(file.id);
      if (operation === "preview") {
        const { data } = await axios.get(`${base}/${file.id}/access?mode=preview`, { headers: authHeaders() });
        setPreview(data);
      }
      if (operation === "delete" && confirm(`Remove “${file.fileName}”?`)) {
        await axios.delete(`${base}/${file.id}`, { headers: authHeaders() });
        setRevision((value) => value + 1);
      }
    } catch (error) { setError(error.response?.data?.error || "Could not complete this document action."); }
  }

  async function loadHistory() {
    try {
      const { data } = await axios.get(`${base}/case/${caseId}/history`, { headers: authHeaders() });
      setHistory(data);
    } catch { setError("Could not load document history."); }
  }

  return (
    <section id="case-documents" className={styles.section}>
      <div className={styles.headerRow}><h2>Documents</h2>
        <button className={styles.secondary} type="button" onClick={() => setRevision((value) => value + 1)}>Refresh files</button>
      </div>
      {error && <p role="alert" className={`${styles.notice} ${styles.error}`}>{error}</p>}
      {!files ? <ContentPlaceholder /> : !files.length ? <p>No documents have been uploaded.</p> : (
        <ul>{files.map((file) => <li className={styles.row} key={file.id}>
          <div><h3>{file.fileName}</h3>
            <p className="capitalize">{name(file.category)} · {name(file.storageState)}{file.sizeBytes ? ` · ${Math.ceil(file.sizeBytes / 1024)} KB` : ""}</p>
            {file.description && <p>{file.description}</p>}
          </div>
          <div className={styles.actions}>
            {file.storageState === "AVAILABLE" && <button className={styles.secondary} type="button" onClick={() => action(file, "preview")}>Preview</button>}
            {["AVAILABLE", "LEGACY"].includes(file.storageState) && <button className={styles.button} type="button" onClick={() => action(file, "download")}>Download</button>}
            {!readOnly && file.uploadedBy === userId && file.storageState !== "UPLOADING" && <button className={styles.danger} type="button" onClick={() => action(file, "delete")}>Delete</button>}
          </div>
        </li>)}</ul>
      )}
      {!readOnly && <form className={`${styles.form} mt-4`} onSubmit={upload}>
        <label className={styles.field}><FieldLabel>Upload documents</FieldLabel> <input type="file" name="files" accept=".pdf,.png,.jpg,.jpeg" multiple required />
          <small>Up to five PDF, PNG, or JPEG files, 10 MB each. New files remain private until scanning completes.</small>
        </label>
        <label className={styles.field}><FieldLabel>Category</FieldLabel> <select required name="category" defaultValue="OTHER">{categories.map((item) => <option key={item} value={item}>{name(item)}</option>)}</select></label>
        <label className={styles.field}>Description <textarea name="description" maxLength={2000} rows={2} /></label>
        {progress !== null && <div role="status"><progress aria-label="Upload progress" value={progress} max={100} /> {progress === 100 ? "Storing and scanning…" : `${progress}% uploaded`}</div>}
        <button className={styles.button} disabled={busy}>Upload files</button>
      </form>}
      <button className={`${styles.secondary} mt-4`} type="button" onClick={loadHistory}>Show document history</button>
      {history && (history.length ? <ul>{history.map((entry) => <li key={entry.id} className={styles.row}>
        <div><strong>{entry.fileName}</strong><p>{name(entry.action)}</p></div><time>{new Date(entry.createdAt).toLocaleString()}</time>
      </li>)}</ul> : <p>No document activity yet.</p>)}
      {preview && <div className="mt-4 rounded-lg border border-brand-200 p-3">
        <div className={styles.headerRow}><h3>{preview.fileName}</h3><button className={styles.secondary} type="button" onClick={() => setPreview(null)}>Close preview</button></div>
        <iframe className="h-96 w-full" src={preview.url} title={preview.fileName} sandbox="" referrerPolicy="no-referrer" />
        <a href={preview.url} target="_blank" rel="noreferrer" className={styles.secondary}>Open preview in new tab</a>
      </div>}
    </section>
  );
}
