"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Briefcase, CheckCircle2, User } from "lucide-react";
import { authClient, authFailureMessage } from "../../../lib/auth-request.mjs";
import { apiBase } from "../../../lib/api";
import { fieldError } from "../../../lib/validation.mjs";
import useAuthStore from "../../../store/useAuthStore";
import { Notice } from "../../../components/ui/feedback";
import { AuthField, AuthScreen, AuthSubmit, useFieldErrors } from "../_auth/appearance";
import styles from "../_auth/auth.module.css";

const roles = [
  { value: "USER", param: "client", title: "I'm a client", text: "I need help with a legal matter.", icon: User },
  { value: "LAWYER", param: "lawyer", title: "I'm a lawyer", text: "I want to receive and manage cases.", icon: Briefcase },
];

function passwordRule(value) {
  if (value.length < 8) return "Use at least 8 characters.";
  return fieldError("password", "password", value);
}

function nameRule(value) {
  if (/[\p{Cc}\p{Cf}<>]/u.test(value)) return "Remove the characters < and > and any hidden characters from your name.";
  return fieldError("name", "text", value);
}

export default function SignUp() {
  const params = useSearchParams();
  const [role, setRole] = useState(params.get("role") === "lawyer" ? "LAWYER" : "USER");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { login } = useAuthStore();
  const { errors, check, validate } = useFieldErrors({
    name: nameRule,
    password: passwordRule,
    confirmPassword: (value, form) => {
      const password = form ? form.get("password") : document.querySelector('[name="password"]')?.value;
      return value === password ? "" : "The passwords don't match. Re-enter the same password.";
    },
  });

  async function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    if (!validate(form, [["name", "text"], ["email", "email"], ["password", "password"], ["confirmPassword", "password"]])) return;
    setLoading(true);
    try {
      const { data } = await authClient.post(`${apiBase}/api/auth/register`, {
        name: form.get("name").trim(),
        email: form.get("email").trim(),
        password: form.get("password"),
        role,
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

  const validateField = (type) => (name, value) => check(name, value, type);

  return (
    <AuthScreen wide title="Create your account" description="It's free. Choose how you'll use CaseRoute.">
      <form className={styles.form} onSubmit={handleSubmit} noValidate aria-labelledby="auth-title">
        {error && <Notice tone="danger">{error}</Notice>}
        <fieldset className={styles.roles}>
          <legend>I am joining as</legend>
          <div className={styles.roleGrid}>
            {roles.map(({ value, title, text, icon: Icon }) => (
              <label key={value} className={styles.role}>
                <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} />
                <span className={styles.roleTitle}><Icon size={20} aria-hidden="true" />{title}<CheckCircle2 className={styles.check} size={18} aria-hidden="true" /></span>
                <span>{text}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <AuthField label="Full name" name="name" autoComplete="name" errors={errors} onValidate={validateField("text")} />
        <AuthField label="Email address" name="email" type="email" autoComplete="email" errors={errors} onValidate={validateField("email")} />
        <AuthField label="Password" name="password" type="password" autoComplete="new-password" hint="At least 8 characters." errors={errors} onValidate={validateField("password")} />
        <AuthField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" errors={errors} onValidate={validateField("password")} />
        <AuthSubmit busy={loading}>{loading ? "Creating account…" : role === "LAWYER" ? "Create lawyer account" : "Create client account"}</AuthSubmit>
        {role === "LAWYER" && <p className="text-sm text-muted">After signing up, complete your professional profile. A CaseRoute administrator reviews your credentials before clients can find you.</p>}
      </form>
      <p className={styles.footer}>Already have an account? <Link href="/login" className="text-link">Sign in</Link></p>
    </AuthScreen>
  );
}
