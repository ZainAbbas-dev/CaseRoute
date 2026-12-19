"use client";

import { readSnapshot, writeSnapshot } from "../../../lib/dashboard-snapshots.mjs";

import ContentPlaceholder from "../../../components/content-placeholder";

import useCaseUpdates from "../../../lib/use-case-updates";

import { apiBase, authHeaders } from "../../../lib/api";

import Link from "next/link";
import useAuthStore from "../../../store/useAuthStore";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import axios from "axios";
import WorkspaceHeader from "../_components/workspace-header";
import styles from "../_components/desk.module.css";

export default function UserDashboard() {
  const { user } = useAuthStore();
  const router = useRouter();
  const liveRevision = useCaseUpdates();
  const [cases, setCases] = useState(() => readSnapshot(`cases:${user?.id}`) ?? []);
  const [loadError, setLoadError] = useState("");
  const [isLoading, setIsLoading] = useState(() => !readSnapshot(`cases:${user?.id}`));
  

  // Route Protection & Fetch Cases
  useEffect(() => {
    if (!user) {
      router.push("/login");
      return;
    }

    const controller = new AbortController();
    const fetchCases = async () => {
      try {
        const response = await axios.get(
          `${apiBase}/api/cases/user/${user.id}`, { headers: authHeaders(), signal: controller.signal },
        );
        writeSnapshot(`cases:${user?.id}`, response.data);
        setCases(response.data);
        setLoadError("");
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(error.response?.data?.error || "Could not load your cases.");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };

    fetchCases();
    return () => controller.abort();
  }, [user, router, liveRevision]);

  if (!user) return null;

  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <header className={`${styles.section} mb-10`}>
          <h1 className="text-3xl font-bold tracking-tight">Client Dashboard</h1>
          <p className="mt-1">Welcome back, {user.name}.</p>
        </header>
        <div className={`${styles.headerRow} mb-6`}>
          <h2 className="text-2xl font-bold">Your Cases</h2>
          <Link prefetch={true} className={styles.button} href="/dashboard/user/new-case">+ New Case</Link>
        </div>
        {loadError ? <p role="alert" className={`${styles.notice} ${styles.error}`}>{loadError}</p> : isLoading ? (
          <ContentPlaceholder />
        ) : cases.length === 0 ? (
          <div className="bg-dashboard-surface p-10 rounded-xl shadow-sm border border-brand-100 text-center">
            <h2 className="text-xl font-semibold text-black mb-2">
              No Active Cases
            </h2>
            <p className="text-black">
              You haven&apos;t submitted any legal complaints yet.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {cases.map((c) => (
              <div
                key={c.id}
                className="bg-dashboard-surface p-8 rounded-2xl shadow-sm border border-brand-200 flex flex-col gap-4"
              >
                <div className="flex flex-wrap justify-between items-start gap-4">
                  <div className="min-w-0 flex-1 basis-48">
                    <h3 className="text-lg font-bold text-black break-words">
                      {c.title}
                    </h3>
                    <p className="text-sm text-black truncate max-w-xl">
                      {c.lawyer ? `Lawyer: ${c.lawyer.name}` : c.description}
                    </p>
                    <p className="mt-3 text-sm">Milestones completed: {c.milestones?.filter(item => item.completedAt).length ?? 0} / {c.milestones?.length ?? 0}</p>
                    {!!c.milestones?.length && <progress className="w-full mt-2 accent-brand-600" aria-label={`${c.title} milestones completed`}
                      max={c.milestones.length} value={c.milestones.filter(item => item.completedAt).length} />}
                    {c.milestones?.find(item => !item.completedAt) && <p className="text-sm mt-2">Next: {c.milestones.find(item => !item.completedAt).title} · {new Date(c.milestones.find(item => !item.completedAt).dueAt).toLocaleDateString()}</p>}
                    <p className="text-sm mt-2 whitespace-pre-wrap">{c.updates?.[0] ? <>Latest case update: {c.updates[0].body}</> : "No progress update posted yet."}</p>
                    <p className="text-sm mt-2">Evidence ready: {c._count?.documents ?? 0} scanned documents</p>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <span className="px-3 py-1 bg-brand-100 text-black text-xs font-bold rounded-full">
                      {c.status.replaceAll("_", " ").toLowerCase()}
                    </span>
                    

                  </div>
                </div>

                {/* Case Footer Actions */}
                <div className="flex flex-wrap gap-4 justify-between items-center border-t border-brand-50 pt-4">
                  <span className="text-xs text-black">
                    Created: {new Date(c.createdAt).toLocaleDateString()}
                  </span>
                  
                  <div className="flex flex-wrap items-center gap-4">
                    <button 
                      onClick={() => router.push(`/dashboard/user/case/${c.id}`)}
                      className="text-sm text-black font-bold hover:underline"
                    >
                      View Case Details &rarr;
                    </button>

                    {c.lawyerId && !["CLOSED", "CANCELLED"].includes(c.status) && (
                      <button
                        onClick={() => router.push(`/dashboard/chat/${c.id}`)}
                        className="bg-brand-900 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-brand-800 transition"
                      >
                        Open Live Chat
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
