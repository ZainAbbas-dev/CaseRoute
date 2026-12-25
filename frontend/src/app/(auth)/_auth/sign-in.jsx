"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient, authFailureMessage } from "../../../lib/auth-request.mjs";
import { apiBase } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import { Notice } from "../../../components/ui/feedback";
import { AuthField, AuthScreen, AuthSubmit, useFieldErrors } from "./appearance";
import styles from "./auth.module.css";

export default function SignIn() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuthStore();
  const router = useRouter();
  const { errors, check, validate } = useFieldErrors({ password: (value) => value ? "" : "Enter your password." });

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    if (!validate(form, [["email", "email"], ["password", "password"]])) return;
    setLoading(true);
    try {
      const { data } = await authClient.post(`${apiBase}/api/auth/login`, {
        email: form.get("email").trim(),
        password: form.get("password"),
      });
      login(data.user, data.token);
      if (!data.user.emailVerifiedAt) {
        router.replace("/verify-email");
        return;
      }
      const destinations = { ADMIN: "/dashboard/admin", LAWYER: "/dashboard/lawyer" };
      router.push(destinations[data.user.role] || "/dashboard/user");
    } catch (error) {
      setError(authFailureMessage(error, "Could not sign in. Check your email and password, then try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreen title="Sign in" description="Welcome back. Sign in to see your cases and messages.">
      <form className={styles.form} onSubmit={handleSubmit} noValidate aria-labelledby="auth-title">
        {error && <Notice tone="danger">{error}</Notice>}
        <AuthField label="Email address" name="email" type="email" autoComplete="email" errors={errors} onValidate={(name, value) => check(name, value, "email")} />
        <div className="grid gap-2">
          <AuthField label="Password" name="password" type="password" autoComplete="current-password" errors={errors} onValidate={(name, value) => check(name, value, "password")} />
          <Link href="/forgot-password" className="text-link justify-self-end text-sm">Forgot your password?</Link>
        </div>
        <AuthSubmit busy={loading}>{loading ? "Signing in…" : "Sign in"}</AuthSubmit>
      </form>
      <p className={styles.footer}>New to CaseRoute? <Link href="/signup" className="text-link">Create an account</Link></p>
    </AuthScreen>
  );
}
