"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import axios from "axios";
import useAuthStore from "../../store/useAuthStore";
import { apiBase } from "../../lib/api";
import { dashboardDestination } from "../../lib/dashboard-access.mjs";
import { Button } from "../../components/ui/button";
import { Notice, Skeleton } from "../../components/ui/feedback";
import AppShell from "./_components/app-shell";

// Sections that used to be anchors on one long page now have their own URLs.
const anchorRedirects = {
  "/dashboard/lawyer#requests": "/dashboard/lawyer/requests",
  "/dashboard/admin#verification": "/dashboard/admin/verification",
  "/dashboard/admin#case-oversight": "/dashboard/admin/cases",
  "/dashboard/admin#accounts": "/dashboard/admin/accounts",
};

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
  // Read the path through a ref: the session is checked once per sign-in (and when
  // the tab regains focus), not on every page change. The API still checks
  // permissions on every request, and role routing below runs on each navigation.
  const pathRef = useRef(path);
  useEffect(() => { pathRef.current = path; }, [path]);

  useEffect(() => {
    if (!token) return;
    const recheck = () => setRetry((value) => value + 1);
    window.addEventListener("focus", recheck);
    return () => window.removeEventListener("focus", recheck);
  }, [token]);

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
        const next = dashboardDestination(user, pathRef.current);
        if (next === "/login" || next === "/verify-email") {
          setVerifiedSession(null);
          router.replace(next);
          return;
        }
        // Keep the same user object when nothing changed, so a focus re-check
        // doesn't restart pages that depend on the user (for example a chat or call).
        const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        if (!same(useAuthStore.getState().user, user)) useAuthStore.getState().login(user, token);
        setVerifiedSession((previous) => previous?.token === token && same(previous.user, user) ? previous : { token, user });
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
  }, [retry, router, token]);

  useEffect(() => {
    if (destination) router.replace(destination);
  }, [destination, router]);

  useEffect(() => {
    const target = anchorRedirects[path + window.location.hash];
    if (target) router.replace(target);
  }, [path, router]);

  const sessionError = error && (
    <Notice tone="danger" title="We couldn't check your session" actions={<Button variant="secondary" size="small" onClick={() => setRetry((value) => value + 1)}>Try again</Button>}>
      <p>{error} Check your connection, then try again.</p>
    </Notice>
  );
  if (!verifiedUser || destination) {
    return <div className="mx-auto max-w-content p-6">{sessionError || <Skeleton lines={6} label="Checking your session" />}</div>;
  }

  return (
    <AppShell user={verifiedUser} token={token}>
      {sessionError && <div className="mb-6">{sessionError}</div>}
      {children}
    </AppShell>
  );
}
