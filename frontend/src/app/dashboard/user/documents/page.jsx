"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { Download, Eye, FileText } from "lucide-react";
import useAuthStore from "../../../../store/useAuthStore";
import { apiBase, authHeaders } from "../../../../lib/api";
import useResource, { errorMessage } from "../../../../lib/use-resource";
import { readSnapshot, writeSnapshot } from "../../../../lib/dashboard-snapshots.mjs";
import useCaseUpdates from "../../../../lib/use-case-updates";
import { humanize } from "../../../../lib/case-status.mjs";
import { fileSize, formatDate } from "../../../../lib/format";
import { Badge, Button, EmptyState, ErrorState, FilterBar, Notice, PageHeader, Pagination, Panel, SearchInput, Select, Skeleton, Table, usePagination } from "../../../../components/ui";
import { DocumentPreview, documentCategories, downloadDocument, previewDocument, storageStatus } from "../../_components/document-panel";
import styles from "../../_components/case.module.css";
import CaseLink from "../../_components/case-link";

const label = (files, record) => files.map((file) => ({ ...file, caseId: record.id, caseTitle: record.title }));
const newestFirst = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);

/** Every case's documents from memory snapshots, or null if any case hasn't been loaded yet. */
function fromSnapshots(list) {
  const groups = list.map((record) => readSnapshot(`/api/documents/case/${record.id}`));
  if (groups.some((files) => files === null)) return null;
  return groups.flatMap((files, index) => label(files, list[index])).sort(newestFirst);
}

export default function DocumentsPage() {
  const user = useAuthStore((state) => state.user);
  const cases = useResource(user ? `/api/cases/user/${user.id}` : null, { fallback: "Could not load your cases." });
  const live = useCaseUpdates();
  const [documents, setDocuments] = useState({ key: null, rows: null, failed: 0 });
  const [query, setQuery] = useState("");
  const [caseFilter, setCaseFilter] = useState("all");
  const [category, setCategory] = useState("all");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const caseIds = cases.data?.map((item) => item.id).join(",");

  useEffect(() => {
    if (caseIds === undefined) return;
    const controller = new AbortController();
    const list = cases.data;
    Promise.allSettled(list.map((record) => axios.get(`${apiBase}/api/documents/case/${record.id}`, { headers: authHeaders(), signal: controller.signal })
      .then(({ data }) => { writeSnapshot(`/api/documents/case/${record.id}`, data); return label(data, record); })))
      .then((results) => {
        if (controller.signal.aborted) return;
        setDocuments({
          key: caseIds,
          rows: results.flatMap((result) => result.status === "fulfilled" ? result.value : []).sort(newestFirst),
          failed: results.filter((result) => result.status === "rejected").length,
        });
      });
    return () => controller.abort();
    // cases.data changes identity with caseIds; live refreshes after uploads elsewhere.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseIds, live]);

  async function act(file, operation) {
    setError("");
    try {
      if (operation === "download") await downloadDocument(file.id);
      else setPreview(await previewDocument(file.id));
    } catch (failure) { setError(errorMessage(failure, failure.message || "Could not open this document.")); }
  }

  // Until this page's own request returns, build the list from documents already loaded for each case.
  const cached = documents.key !== caseIds && cases.data ? fromSnapshots(cases.data) : null;
  const shown = documents.key === caseIds ? documents : cached ? { rows: cached, failed: 0 } : documents;
  const rows = (shown.rows ?? []).filter((file) =>
    (caseFilter === "all" || String(file.caseId) === caseFilter) &&
    (category === "all" || file.category === category) &&
    file.fileName.toLowerCase().includes(query.trim().toLowerCase()));
  const pages = usePagination(rows, 15);
  const loading = cases.loading || (cases.data && documents.key !== caseIds && !cached);

  return (
    <>
      <PageHeader title="Documents" description="Files shared on all of your cases. To upload, open the case the file belongs to." />
      {cases.error ? <ErrorState message={cases.error} onRetry={cases.reload} /> : loading ? <Skeleton lines={8} label="Loading documents" /> : (
        <div className="grid gap-6">
          {shown.failed > 0 && <Notice tone="warning">Documents for {shown.failed} {shown.failed === 1 ? "case" : "cases"} could not be loaded. Refresh the page to try again.</Notice>}
          {error && <Notice tone="danger">{error}</Notice>}
          {preview && <DocumentPreview preview={preview} onClose={() => setPreview(null)} />}
          {!shown.rows?.length ? (
            <Panel><EmptyState icon={FileText} title="No documents yet">{cases.data.length ? "Open a case and use the Documents tab to upload evidence, agreements or letters." : "Start a case first. You can then upload documents to it."}</EmptyState></Panel>
          ) : (
            <Panel flush>
              <div className="border-b border-border p-4 md:px-6">
                <FilterBar label="Filter documents">
                  <SearchInput label="Search by file name" value={query} onChange={(event) => { setQuery(event.target.value); pages.setPage(1); }} />
                  <Select label="Case" value={caseFilter} onChange={(event) => { setCaseFilter(event.target.value); pages.setPage(1); }}>
                    <option value="all">All cases</option>
                    {cases.data.map((record) => <option key={record.id} value={String(record.id)}>{record.title}</option>)}
                  </Select>
                  <Select label="Category" value={category} onChange={(event) => { setCategory(event.target.value); pages.setPage(1); }}>
                    <option value="all">All categories</option>
                    {documentCategories.map((item) => <option key={item} value={item}>{humanize(item)}</option>)}
                  </Select>
                </FilterBar>
              </div>
              {rows.length === 0 ? <EmptyState compact title="No documents match">Try a different search or filter.</EmptyState> : (
                <>
                  <Table caption="Documents" rows={pages.slice} columns={[
                    { key: "file", label: "File", render: (row) => <><strong className="break-words">{row.fileName}</strong>{row.sizeBytes ? <p className={styles.meta}>{fileSize(row.sizeBytes)}</p> : null}</> },
                    { key: "case", label: "Case", render: (row) => <CaseLink caseId={row.caseId} className={styles.caseLink} href={`/dashboard/user/case/${row.caseId}?tab=documents`}>{row.caseTitle}</CaseLink> },
                    { key: "category", label: "Category", render: (row) => humanize(row.category) },
                    { key: "status", label: "Status", render: (row) => { const status = storageStatus(row.storageState); return <Badge tone={status.tone}>{status.label}</Badge>; } },
                    { key: "date", label: "Added", render: (row) => formatDate(row.createdAt) },
                    { key: "actions", label: "", srLabel: "Actions", render: (row) => (
                      <div className="flex flex-wrap gap-2">
                        {row.storageState === "AVAILABLE" && <Button variant="secondary" size="small" icon={Eye} onClick={() => act(row, "preview")} aria-label={`Preview ${row.fileName}`}>Preview</Button>}
                        {["AVAILABLE", "LEGACY"].includes(row.storageState) && <Button variant="secondary" size="small" icon={Download} onClick={() => act(row, "download")} aria-label={`Download ${row.fileName}`}>Download</Button>}
                      </div>
                    ) },
                  ]} />
                  <Pagination {...pages} noun="documents" />
                </>
              )}
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
