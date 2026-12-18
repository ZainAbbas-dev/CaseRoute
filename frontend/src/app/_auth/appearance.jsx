import FieldLabel from "../../components/field-label";
import Link from "next/link";
import { ArrowRight, Loader2, Scale } from "lucide-react";
import { fieldError } from "../../lib/validation.mjs";
import styles from "./auth.module.css";

export function AuthScreen({ title, description, children }) {
  return (
    <main className={styles.screen}>
      <div className={styles.frame}>
        <div className={styles.brandPanel}>
          <Link href="/login" className={styles.wordmark} aria-label="CaseRoute home">
            <span className={styles.brandIcon}><Scale size={25} strokeWidth={1.7} aria-hidden="true" /></span>
            <span>Case<span className={styles.brandAccent}>Route</span></span>
          </Link>
        </div>
        <section className={styles.formPanel} aria-labelledby="auth-title">
          <header>
            <h1 id="auth-title">{title}</h1>
            {description && <p>{description}</p>}
          </header>
          {children}
        </section>
      </div>
    </main>
  );
}

export function AuthField({ label, name, type = "text", required = true, ...props }) {
  return (
    <label className={styles.field}>
      <FieldLabel required={required}>{label}</FieldLabel>
      <input name={name} type={type} required={required}
        placeholder={type === "email" ? "name@company.com" : type === "password" ? (name === "confirmPassword" ? "Re-enter your password" : "Enter your password") : "Enter your full name"}
        maxLength={type === "email" ? 254 : type === "password" ? undefined : 120}
        minLength={name === "name" ? 2 : undefined}
        pattern={type === "email" ? "[^\\s@]+@[^\\s@]+\\.[^\\s@]+" : undefined}
        onInput={(event) => event.currentTarget.setCustomValidity(fieldError(name, type, event.currentTarget.value))}
        {...props} />
    </label>
  );
}

export function AuthSubmit({ busy, children }) {
  return (
    <button className={styles.primary} type="submit" disabled={busy}>
      <span>{children}</span>
      {busy ? <Loader2 className="animate-spin" size={18} aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
    </button>
  );
}
