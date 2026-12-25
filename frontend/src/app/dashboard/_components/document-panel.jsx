"use client";

import { useState } from "react";
import axios from "axios";
import { Download, Eye, FileText, History, Trash2, X } from "lucide-react";
import { apiBase, authHeaders } from "../../../lib/api";
import { humanize } from "../../../lib/case-status.mjs";
import { fileSize, formatDate, formatDateTime } from "../../../lib/format";
import useResource, { errorMessage } from "../../../lib/use-resource";
import { Badge, Button, EmptyState, ErrorState, FileUpload, Notice, Panel, Select, Skeleton, Textarea, useConfirm, useToast } from "../../../components/ui";
import styles from "./case.module.css";

export const documentCategories = ["EVIDENCE", "COURT_FILING", "AGREEMENT", "CORRESPONDENCE", "OTHER"];
const storageTone = { AVAILABLE: "success", LEGACY: "neutral", QUARANTINED: "warning", UPLOADING: "info", REJECTED: "danger", UPLOAD_FAILED: "danger" };
const storageText = { AVAILABLE: "Ready", LEGACY: "Ready (download only)", QUARANTINED: "Being scanned", UPLOADING: "Uploading", REJECTED: "Rejected by scan", UPLOAD_FAILED: "Upload failed" };
export const storageStatus = (state) => ({ tone: storageTone[state] || "neutral", label: storageText[state] || humanize(state) });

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

export async function previewDocument(id) {
  const { data } = await axios.get(`${apiBase}/api/documents/${id}/access?mode=preview`, { headers: authHeaders() });
  return data;
}

export function DocumentPreview({ preview, onClose }) {
  if (!preview) return null;
  return (
    <div className={styles.preview}>
      <div className={styles.previewHead}>
        <strong>{preview.fileName}</strong>
        <div className="flex flex-wrap gap-2">
          <a href={preview.url} target="_blank" rel="noreferrer" className="text-link inline-flex min-h-11 items-center">Open in a new tab</a>
          <Button variant="secondary" size="small" icon={X} onClick={onClose}>Close preview</Button>
        </div>
      </div>
      <iframe className={styles.previewFrame} src={preview.url} title={`Preview of ${preview.fileName}`} sandbox="" referrerPolicy="no-referrer" />
    </div>
  );
}

/** Documents for one case: list, preview, download, delete own files, upload and history. */
export default function DocumentPanel({ caseId, userId, readOnly }) {
  const files = useResource(`/api/documents/case/${caseId}`, { caseId, fallback: "Could not load documents." });
  const [history, setHistory] = useState(null);
  const [error, setError] = useState("");
  const [fileError, setFileError] = useState("");
  const [progress, setProgress] = useState(null);
  const [preview, setPreview] = useState(null);
  const [confirm, confirmDialog] = useConfirm();
  const { notify } = useToast();
  const base = `${apiBase}/api/documents`;

  async function upload(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const chosen = data.getAll("files").filter((file) => file.size || file.name);
    if (!chosen.length) return setFileError("Choose at least one file to upload.");
    if (chosen.length > 5) return setFileError("Choose up to five files at a time.");
    if (chosen.some((file) => file.size > 10 * 1024 * 1024)) return setFileError("Each file must be 10 MB or smaller. Remove the larger file and try again.");
    setFileError("");
    setError("");
    setProgress(0);
    try {
      const result = await axios.post(`${base}/case/${caseId}`, data, {
        headers: authHeaders(),
        onUploadProgress: ({ loaded, total }) => { if (total) setProgress(Math.round(loaded / total * 100)); },
      });
      if (result.data.some((item) => item.storageState === "UPLOAD_FAILED")) setError("Some files could not be stored. Try uploading them again.");
      else notify(chosen.length === 1 ? "File uploaded. It will be available once scanning finishes." : `${chosen.length} files uploaded. They will be available once scanning finishes.`);
      form.reset();
    } catch (failure) {
      setError(errorMessage(failure, "Could not upload documents. Try again."));
    } finally {
      setProgress(null);
      files.reload();
    }
  }

  async function act(file, operation) {
    setError("");
    try {
      if (operation === "download") await downloadDocument(file.id);
      if (operation === "preview") setPreview(await previewDocument(file.id));
      if (operation === "delete" && await confirm({ title: `Delete “${file.fileName}”?`, description: "The file is removed for everyone on this case. This can't be undone.", confirmLabel: "Delete file" })) {
        await axios.delete(`${base}/${file.id}`, { headers: authHeaders() });
        notify("File deleted.");
        files.reload();
      }
    } catch (failure) { setError(errorMessage(failure, failure.message || "Could not complete this document action.")); }
  }

  async function loadHistory() {
    try {
      const { data } = await axios.get(`${base}/case/${caseId}/history`, { headers: authHeaders() });
      setHistory(data);
    } catch { setError("Could not load document history."); }
  }

  return (
    <div className="grid gap-6" id="case-documents">
      {confirmDialog}
      <Panel title="Documents" description="Files are private to this case and scanned before anyone can open them." flush
        actions={<Button variant="text" size="small" icon={History} onClick={loadHistory}>Show document history</Button>}>
        <div className="px-6 pt-4 max-sm:px-4">{error && <Notice tone="danger">{error}</Notice>}</div>
        {files.error ? <div className="p-6"><ErrorState message={files.error} onRetry={files.reload} /></div>
          : files.loading ? <div className="px-6"><Skeleton lines={4} label="Loading documents" /></div>
          : !files.data.length ? <EmptyState icon={FileText} title="No documents yet">{readOnly ? "No files were shared on this case." : "Upload evidence, agreements, court filings or letters below."}</EmptyState>
          : (
            <ul className={styles.fileList}>
              {files.data.map((file) => {
                const status = storageStatus(file.storageState);
                return (
                  <li key={file.id} className={styles.file}>
                    <span className={styles.fileIcon} aria-hidden="true"><FileText size={20} /></span>
                    <div className={styles.fileInfo}>
                      <strong>{file.fileName}</strong>
                      <p className={styles.meta}>{humanize(file.category)}{file.sizeBytes ? ` · ${fileSize(file.sizeBytes)}` : ""}{file.createdAt ? ` · ${formatDate(file.createdAt)}` : ""}</p>
                      {file.description && <p className={styles.meta}>{file.description}</p>}
                    </div>
                    <Badge tone={status.tone}>{status.label}</Badge>
                    <div className={styles.fileActions}>
                      {file.storageState === "AVAILABLE" && <Button variant="secondary" size="small" icon={Eye} onClick={() => act(file, "preview")} aria-label={`Preview ${file.fileName}`}>Preview</Button>}
                      {["AVAILABLE", "LEGACY"].includes(file.storageState) && <Button variant="secondary" size="small" icon={Download} onClick={() => act(file, "download")} aria-label={`Download ${file.fileName}`}>Download</Button>}
                      {!readOnly && file.uploadedBy === userId && file.storageState !== "UPLOADING" && <Button variant="danger-outline" size="small" icon={Trash2} onClick={() => act(file, "delete")} aria-label={`Delete ${file.fileName}`}>Delete</Button>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        {preview && <div className="p-6 max-sm:p-4"><DocumentPreview preview={preview} onClose={() => setPreview(null)} /></div>}
        {history && (
          <div className={styles.historyBlock}>
            <h3 className={styles.subheading}>Document history</h3>
            {history.length ? <ul className={styles.rows}>{history.map((entry) => (
              <li key={entry.id} className={styles.row}><div><strong>{entry.fileName}</strong><p className={styles.meta}>{humanize(entry.action)}</p></div><time className={styles.meta}>{formatDateTime(entry.createdAt)}</time></li>
            ))}</ul> : <p className={styles.meta}>No document activity yet.</p>}
          </div>
        )}
      </Panel>
      {!readOnly && (
        <Panel title="Upload documents">
          <form className="grid gap-4" onSubmit={upload} noValidate>
            <FileUpload label="Files" name="files" accept=".pdf,.png,.jpg,.jpeg" multiple required error={fileError}
              hint="Up to five PDF, PNG or JPEG files, 10 MB each. New files stay private until scanning completes." onChange={() => setFileError("")} />
            <div className="grid gap-4 md:grid-cols-2">
              <Select label="Category" name="category" required defaultValue="OTHER">
                {documentCategories.map((item) => <option key={item} value={item}>{humanize(item)}</option>)}
              </Select>
              <Textarea label="Description" optional name="description" maxLength={2000} rows={2} />
            </div>
            {progress !== null && (
              <div role="status" className="grid gap-2">
                <progress className={styles.progress} aria-label="Upload progress" value={progress} max={100} />
                <span className={styles.meta}>{progress === 100 ? "Storing and scanning…" : `${progress}% uploaded`}</span>
              </div>
            )}
            <div><Button type="submit" busy={progress !== null}>Upload files</Button></div>
          </form>
        </Panel>
      )}
    </div>
  );
}
