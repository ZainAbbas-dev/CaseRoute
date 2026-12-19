"use client";

import ContentPlaceholder from "../../components/content-placeholder";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import axios from "axios";
import Link from "next/link";
import { workspaces } from "./_components/workspace-header";
import styles from "./_components/dashboard-shell.module.css";
import useAuthStore from "../../store/useAuthStore";
import { apiBase } from "../../lib/api";
import { dashboardDestination } from "../../lib/dashboard-access.mjs";
import CaseLiveUpdates from "./_components/case-live-updates";

export default function DashboardLayout({ children }) {
  useAuthStore((state) => state.user);
  const router = useRouter();
  const path = usePathname();
  const [verifiedSession, setVerifiedSession] = useState(null);
  const token = typeof window !== "undefined" ? sessionStorage.getItem("token") : null;
  const verifiedUser = token && verifiedSession?.token === token ? verifiedSession.user : null;
  const destination = verifiedUser ? dashboardDestination(verifiedUser, path) : null;
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!token) {
      router.replace("/login");
      return;
    }
    const controller = new AbortController();
    axios.get(`${apiBase}/api/auth/session`, {
      headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, timeout: 20000,
    })
      .then(({ data: { user } }) => {
        if (controller.signal.aborted) return;
        const next = dashboardDestination(user, path);
        if (next === "/login" || next === "/verify-email") {
          setVerifiedSession(null);
          router.replace(next);
          return;
        }
        useAuthStore.getState().login(user, token);
        setVerifiedSession({ token, user });
        setError("");
        if (next) router.replace(next);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error.response?.status === 401 || error.response?.status === 403) {
          setVerifiedSession(null);
          useAuthStore.getState().logout();
          router.replace("/login");
        } else setError("Could not check your session.");
      });
    return () => controller.abort();
  }, [path, retry, router, token]);

  useEffect(() => {
    if (destination) router.replace(destination);
  }, [destination, router]);

  const sessionError = error && <div role="alert" className="p-6">{error} <button onClick={() => setRetry((value) => value + 1)}>Retry</button></div>;
  if (!verifiedUser || destination) return sessionError || <ContentPlaceholder />;

  const links = workspaces[verifiedUser.role]?.links ?? [];
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <nav aria-label="Dashboard sidebar">
          {links.map(({ href, label }) => <Link prefetch={true} key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>)}
          <Link prefetch={true} href="/dashboard/account" aria-current={path === "/dashboard/account" ? "page" : undefined}>Account settings</Link>
        </nav>
      </aside>
      <div className={styles.content}><CaseLiveUpdates token={token} />{sessionError}{children}</div>
    </div>
  );
}
