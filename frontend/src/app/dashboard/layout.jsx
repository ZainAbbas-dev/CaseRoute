"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import axios from "axios";
import Link from "next/link";
import { workspaces } from "./_components/workspace-header";
import styles from "./_components/dashboard-shell.module.css";
import useAuthStore from "../../store/useAuthStore";
import { apiBase, authHeaders } from "../../lib/api";

export default function DashboardLayout({ children }) {
  const user = useAuthStore((state) => state.user);
  const router = useRouter();
  const path = usePathname();
  const [authorizedPath, setAuthorizedPath] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(`${apiBase}/api/auth/session`, { headers: authHeaders(), signal: controller.signal })
      .then(({ data: { user } }) => {
        if (!user.emailVerifiedAt) return router.replace("/verify-email");
        const home = { ADMIN: "/dashboard/admin", LAWYER: "/dashboard/lawyer", USER: "/dashboard/user" }[user.role];
        const shared = path === "/dashboard/account" || path === "/dashboard/analytics" ||
          (user.role !== "ADMIN" && (path === "/dashboard/messages" || path.startsWith("/dashboard/chat/")));
        if (!shared && path !== home && !path.startsWith(home + "/")) return router.replace(home);
        useAuthStore.getState().login(user, localStorage.getItem("token"));
        setError("");
        setAuthorizedPath(path);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error.response?.status === 401) router.replace("/login");
        else setError("Could not check your session.");
      });
    return () => controller.abort();
  }, [path, retry, router]);

  if (error) return <div role="alert" className="p-6">{error} <button onClick={() => setRetry((value) => value + 1)}>Retry</button></div>;
  if (authorizedPath !== path) return <p className="p-6" role="status">Checking your session…</p>;
  const links = workspaces[user?.role]?.links ?? [];
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <nav aria-label="Dashboard sidebar">
          {links.map(({ href, label }) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>)}
          <Link href="/dashboard/account" aria-current={path === "/dashboard/account" ? "page" : undefined}>Account settings</Link>
        </nav>
      </aside>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
