"use client";

import FieldLabel from "../../components/field-label";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authClient, authFailureMessage } from "../../lib/auth-request.mjs";
import { apiBase } from "../../lib/api";
import useAuthStore from "../../store/useAuthStore";
import { AuthField, AuthScreen, AuthSubmit } from "../_auth/appearance";
import styles from "../_auth/auth.module.css";

export default function Signup() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { login } = useAuthStore();

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = form.get("name").trim();
    const password = form.get("password");

    if (name.length < 2 || !/\p{L}/u.test(name) || /[\p{Cc}\p{Cf}<>]/u.test(name)) return setError("Enter your full name.");
    if (!password.trim()) return setError("Choose a password containing more than spaces.");
    if (new TextEncoder().encode(password).length > 72) return setError("Use a password of at most 72 bytes.");
    if (password !== form.get("confirmPassword")) return setError("Passwords do not match.");

    setError("");
    setLoading(true);
    try {
      const { data } = await authClient.post(`${apiBase}/api/auth/register`, {
        name,
        email: form.get("email").trim(),
        password,
        role: form.get("role"),
      });
      login(data.user, data.token);
      if (!data.user.emailVerifiedAt) {
        router.replace("/verify-email");
        return;
      }
      router.replace(data.user.role === "LAWYER" ? "/dashboard/lawyer" : "/dashboard/user");
    } catch (error) {
      setError(authFailureMessage(error, "Could not create the account. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreen title="Create account" description="Choose how you’ll use CaseRoute.">
      <form className={styles.form} onSubmit={handleSubmit}>
        <AuthField label="Full name" name="name" autoComplete="name" />
        <AuthField label="Email address" name="email" type="email" autoComplete="email" />
        <AuthField label="Password" name="password" type="password" autoComplete="new-password" minLength={8} placeholder="Create a secure password" />
        <AuthField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} />
        <label className={styles.field}>
          <FieldLabel>Account type</FieldLabel>
          <select required name="role" defaultValue="USER">
            <option value="USER">Client</option>
            <option value="LAWYER">Lawyer</option>
          </select>
        </label>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <AuthSubmit busy={loading}>{loading ? "Creating account…" : "Create account"}</AuthSubmit>
      </form>
      <p className={styles.footer}>Already have an account? <Link href="/login" className={styles.link}>Sign in</Link></p>
    </AuthScreen>
  );
}
