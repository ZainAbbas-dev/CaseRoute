"use client";

import { useEffect, useState } from "react";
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
