"use client";

import { useEffect, useState } from "react";
import { Input } from "../../../components/ui/field";
import { Button } from "../../../components/ui/button";
import { fieldError } from "../../../lib/validation.mjs";
import styles from "./auth.module.css";

export function AuthScreen({ title, description, children, wide }) {
  return (
    <div className={`${styles.card} ${wide ? styles.wide : ""}`}>
      <header>
        <h1 id="auth-title">{title}</h1>
        {description && <p>{description}</p>}
      </header>
      {children}
    </div>
  );
}

const placeholders = { email: "name@example.com" };

/**
 * Auth input with inline validation. Errors appear after the field is left
 * or the form is submitted, and explain how to fix the value.
 */
export function AuthField({ label, name, type = "text", errors, onValidate, ...props }) {
  const error = errors?.[name];
  return (
    <Input label={label} name={name} type={type} required error={error} placeholder={placeholders[type]}
      maxLength={type === "email" ? 254 : type === "password" ? undefined : 120}
      onBlur={(event) => onValidate?.(name, event.currentTarget.value)} {...props} />
  );
}

/** Field validation state shared by the auth forms. */
export function useFieldErrors(rules = {}) {
  const [errors, setErrors] = useState({});
  function check(name, value, type) {
    const message = rules[name] ? rules[name](value) : fieldError(name, type, value);
    setErrors((previous) => ({ ...previous, [name]: message || undefined }));
    return message;
  }
  function validate(form, fields) {
    const next = {};
    for (const [name, type] of fields) {
      const value = String(form.get(name) ?? "");
      const empty = type === "password" ? !value : !value.trim();
      const message = empty ? requiredMessage(name) : rules[name] ? rules[name](value, form) : fieldError(name, type, value);
      if (message) next[name] = message;
    }
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) document.querySelector(`[name="${first}"]`)?.focus();
    return !first;
  }
  return { errors, check, validate };
}

function requiredMessage(name) {
  return { name: "Enter your full name.", email: "Enter your email address.", password: "Enter a password.", confirmPassword: "Re-enter your password to confirm it." }[name] || "This field is required.";
}

export function AuthSubmit({ busy, children }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setSlow(true), 5000);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [busy]);
  return (
    <>
      <Button type="submit" block busy={busy}>{children}</Button>
      <p role="status" className="text-sm text-muted">
        {busy && slow ? "The server is starting up after a quiet period. This can take up to a minute. Please keep this page open." : ""}
      </p>
    </>
  );
}

export { styles as authStyles };
