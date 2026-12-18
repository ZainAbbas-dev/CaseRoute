"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient, authFailureMessage } from "../../lib/auth-request.mjs";
import { apiBase } from "../../lib/api";
import useAuthStore from "../../store/useAuthStore";
import { AuthField, AuthScreen, AuthSubmit } from "./appearance";
import styles from "./auth.module.css";

export default function SignIn() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuthStore();
  const router = useRouter();

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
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
      setError(authFailureMessage(error, "Could not sign in. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreen title="Sign in" description="Enter your email and password to access your account.">
      <form className={styles.form} onSubmit={handleSubmit}>
        <AuthField label="Email address" name="email" type="email" autoComplete="email" />
        <AuthField label="Password" name="password" type="password" autoComplete="current-password" />
        <Link href="/forgot-password" className={`${styles.link} ${styles.forgot}`}>Forgot password?</Link>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <AuthSubmit busy={loading}>{loading ? "Signing in…" : "Sign in"}</AuthSubmit>
      </form>
      <p className={styles.footer}>New to CaseRoute? <Link href="/signup" className={styles.link}>Create an account</Link></p>
    </AuthScreen>
  );
}
