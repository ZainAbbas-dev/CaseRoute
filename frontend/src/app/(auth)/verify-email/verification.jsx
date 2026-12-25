"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { authClient, authFailureMessage } from "../../../lib/auth-request.mjs";
import { apiBase, authHeaders } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import { ButtonLink } from "../../../components/ui/button";
import { Notice } from "../../../components/ui/feedback";
import { AuthScreen, AuthSubmit } from "../_auth/appearance";
import styles from "../_auth/auth.module.css";

const homes = { ADMIN: "/dashboard/admin", LAWYER: "/dashboard/lawyer", USER: "/dashboard/user" };

export default function Verification() {
  const token = useSearchParams().get("token");
  const user = useAuthStore((state) => state.user);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const home = homes[user?.role] || "/dashboard/user";

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (token) await authClient.post(`${apiBase}/api/auth/verification/confirm`, { token });
      else await authClient.post(`${apiBase}/api/auth/verification/send`, null, { headers: authHeaders() });
      setMessage(token ? "Your email address is confirmed." : "We've sent a verification link. Check your inbox and spam folder, then open the link.");
    } catch (error) {
      setError(authFailureMessage(error, "Verification is unavailable right now. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  const verified = token && message;
  return (
    <AuthScreen title={verified ? "Email verified" : "Verify your email"}
      description={verified ? "You can now open your workspace." : token ? "Confirm your email address to finish setting up your account." : "Before you can see case information, confirm that this email address belongs to you."}>
      <form className={styles.form} onSubmit={submit}>
        {error && <Notice tone="danger">{error}</Notice>}
        {message && <Notice tone="success">{message}</Notice>}
        {verified ? <ButtonLink href={home} block icon={MailCheck}>Continue to your workspace</ButtonLink>
          : <AuthSubmit busy={busy}>{token ? "Confirm my email address" : message ? "Send the link again" : "Send verification email"}</AuthSubmit>}
      </form>
      <p className={styles.footer}>
        {!verified && <><Link className="text-link" href={home}>I&apos;ve verified, continue</Link> · </>}
        <Link className="text-link" href="/login">Sign in with another account</Link>
      </p>
    </AuthScreen>
  );
}
