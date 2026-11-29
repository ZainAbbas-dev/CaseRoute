"use client";

import { apiBase, authHeaders } from "../../../lib/api";

import useAuthStore from "../../../store/useAuthStore";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import axios from "axios";
import WorkspaceHeader from "../_components/workspace-header";
import styles from "../_components/desk.module.css";

export default function UserDashboard() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [cases, setCases] = useState([]);
  const [loadError, setLoadError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  

  // Route Protection & Fetch Cases
  useEffect(() => {
    if (!user) {
      router.push("/login");
      return;
    }

    const fetchCases = async () => {
      try {
        const response = await axios.get(
          `${apiBase}/api/cases/user/${user.id}`, { headers: authHeaders() },
        );
        setCases(response.data);
      } catch (error) {
        setLoadError(error.response?.data?.error || "Could not load your cases.");
      } finally {
        setIsLoading(false);
      }
    };

    fetchCases();
  }, [user, router]);

  if (!user) return null;

  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <div className="mb-6">
          <h1 className="text-3xl font-bold tracking-tight text-[#12342f]">My cases</h1>
          <p className="mt-1 text-sm text-slate-600">Welcome back, {user.name}.</p>
        </div>

        {!isLoading && !loadError && (
          <dl className={styles.metrics} aria-label="My case totals">
            {[["Awaiting assignment", "AWAITING_ASSIGNMENT"], ["Assigned", "ASSIGNED"], ["Resolved", "RESOLVED"]].map(([label, status]) => (
              <div key={status} className={styles.metric}>
                <dt>{label}</dt><dd>{cases.filter((item) => item.status === status).length}</dd>
              </div>
            ))}
          </dl>
        )}

        {loadError ? <p role="alert" className={`${styles.notice} ${styles.error}`}>{loadError}</p> : isLoading ? (
          <p className="text-gray-500">Loading your cases...</p>
        ) : cases.length === 0 ? (
          <div className="bg-white p-10 rounded-xl shadow-sm border border-gray-100 text-center">
            <h2 className="text-xl font-semibold text-gray-800 mb-2">
              No Active Cases
            </h2>
            <p className="text-gray-500">
              You haven&apos;t submitted any legal complaints yet.
            </p>
          </div>
        ) : (
          <div className="grid gap-4">
            {cases.map((c) => (
              <div
                key={c.id}
                className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col gap-4"
              >
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {c.title}
                    </h3>
                    <p className="text-sm text-slate-500 truncate max-w-xl">
                      {c.lawyer ? `Lawyer: ${c.lawyer.name}` : c.description}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <span className="px-3 py-1 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-full">
                      {c.status.replaceAll("_", " ").toLowerCase()}
                    </span>
                    

                  </div>
                </div>

                {/* Case Footer Actions */}
                <div className="flex justify-between items-center border-t border-gray-50 pt-4">
                  <span className="text-xs text-gray-400">
                    Created: {new Date(c.createdAt).toLocaleDateString()}
                  </span>
                  
                  <div className="flex items-center gap-4">
                    <button 
                      onClick={() => router.push(`/dashboard/user/case/${c.id}`)}
                      className="text-sm text-teal-600 font-bold hover:underline"
                    >
                      View Case Details &rarr;
                    </button>

                    {c.lawyerId && !["CLOSED", "CANCELLED"].includes(c.status) && (
                      <button
                        onClick={() => router.push(`/dashboard/chat/${c.id}`)}
                        className="bg-teal-900 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-teal-800 transition"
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
