"use client";

import ContentPlaceholder from "../../../components/content-placeholder";

import { useEffect, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { apiBase, authHeaders } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import WorkspaceHeader from "../_components/workspace-header";
import styles from "../_components/desk.module.css";

const label = (value) => value.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ").toLowerCase();

function Chart({ title, data }) {
  return <section className={styles.section}>
    <h2>{title}</h2>
    {data.length ? <ul className="mt-3 space-y-3">{data.map(({ label: name, value }) => (
      <li key={name}>
        <div className="flex justify-between gap-3"><span className="capitalize">{label(name)}</span><strong>{value}</strong></div>
        <meter className="h-3 w-full" min={0} max={Math.max(1, ...data.map((item) => item.value))} value={value} aria-label={label(name)} />
      </li>
    ))}</ul> : <p>No records in this period.</p>}
  </section>;
}

export default function AnalyticsPage() {
  const user = useAuthStore((state) => state.user);
  const [days, setDays] = useState(90);
  const [response, setResponse] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    axios.get(`${apiBase}/api/analytics`, { params: { days }, headers: authHeaders(), signal: controller.signal })
      .then(({ data }) => { setResponse(data); setError(""); })
      .catch(() => { if (!controller.signal.aborted) setError("Could not load analytics."); });
    return () => controller.abort();
  }, [days]);

  const data = response?.days === days ? response : null;
  const home = user?.role === "LAWYER" ? "/dashboard/lawyer" : "/dashboard/user";
  return (
    <>
      <WorkspaceHeader />
      <main className={styles.desk}>
        <div className={styles.hero}><div><h1>Analytics</h1><p>Case counts use the selected submission window. Workload and registered-account totals show current figures.</p></div></div>
        <label className={`${styles.field} mt-4 max-w-xs`}>Reporting period
          <select value={days} onChange={(event) => { setError(""); setDays(Number(event.target.value)); }}>
            {[30, 90, 365].map((value) => <option key={value} value={value}>Last {value} days</option>)}
          </select>
        </label>
        {error ? <p role="alert" className={`${styles.notice} ${styles.error}`}>{error}</p> : !data ? <ContentPlaceholder /> : (
          <>
            <dl className={styles.metrics}>{Object.entries(data.metrics).map(([key, value]) =>
              <div className={styles.metric} key={key}><dt className="capitalize">{label(key)}</dt><dd>{value ?? "—"}</dd></div>
            )}</dl>
            <div className={styles.grid}>
              <Chart title="Cases by status" data={data.statuses} />
              <Chart title="Cases by category" data={data.categories} />
              <Chart title="Monthly case submissions" data={data.activity} />
              {data.tables.conflicts && <Chart title="Conflict screening outcomes" data={data.tables.conflicts} />}
              {data.tables.registrations && <Chart title="Monthly account registrations" data={data.tables.registrations} />}
            </div>
            {data.tables.progress && <div className={styles.sections}>
              <section className={styles.section}><h2>Individual case progress</h2>
                {data.tables.progress.length ? <ul>{data.tables.progress.map((item) => <li className={styles.row} key={item.id}>
                  <Link prefetch={true} className="underline" href={`${home}/case/${item.id}`}>{item.title}</Link><span className="capitalize">{label(item.status)}</span>
                </li>)}</ul> : <p>No cases in this period.</p>}
              </section>
              <section className={styles.section}><h2>Upcoming hearings and deadlines</h2>
                {data.tables.upcoming.length ? <ul>{data.tables.upcoming.map((item) => <li className={styles.row} key={item.id}>
                  <Link prefetch={true} className="underline" href={`${home}/case/${item.caseId}`}>{item.title}</Link><time>{item.dueAt.slice(0, 10)}</time>
                </li>)}</ul> : <p>No upcoming hearings or deadlines.</p>}
              </section>
              <section className={styles.section}><h2>Recent case activity</h2>
                {data.tables.recent.length ? <ul>{data.tables.recent.map((item) => <li className={styles.row} key={item.id}>
                  <Link prefetch={true} className="underline" href={`${home}/case/${item.caseId}`}>Case {item.caseId} · {label(item.toStatus || "updated")}</Link>
                  <time>{new Date(item.createdAt).toLocaleDateString()}</time>
                </li>)}</ul> : <p>No recent transitions.</p>}
              </section>
            </div>}
          </>
        )}
      </main>
    </>
  );
}
