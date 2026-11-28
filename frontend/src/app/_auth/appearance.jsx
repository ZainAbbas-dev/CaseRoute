import Link from "next/link";
import { ArrowRight, Loader2, Scale } from "lucide-react";
import styles from "./auth.module.css";

export function AuthScreen({ title, description, children }) {
  return (
    <main className={styles.screen}>
      <div className={styles.frame}>
        <aside className={styles.brandPanel}>
          <Link href="/login" className={styles.wordmark}>
            <Scale size={23} aria-hidden="true" />
            CaseRoute
          </Link>
          <div className={styles.brandCopy}>
            <p>Your legal workspace</p>
            <p>Manage cases, exchange documents, and stay in touch with your lawyer.</p>
          </div>
        </aside>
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

export function AuthField({ label, name, type = "text", ...props }) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <input name={name} type={type} required {...props} />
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
