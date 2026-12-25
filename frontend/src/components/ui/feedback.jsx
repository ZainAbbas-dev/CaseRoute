import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Button } from "./button";
import styles from "./ui.module.css";

const icons = { info: Info, success: CheckCircle2, warning: AlertTriangle, danger: AlertCircle };

/** Inline message. Danger notices are announced as alerts, others as status. */
export function Notice({ tone = "info", title, children, actions, className, role }) {
  const Icon = icons[tone];
  return (
    <div role={role ?? (tone === "danger" ? "alert" : "status")} className={[styles.notice, styles[`notice-${tone}`], className].filter(Boolean).join(" ")}>
      <Icon size={18} aria-hidden="true" />
      <div>
        {title && <strong>{title}</strong>}
        {children}
        {actions && <div className={styles.noticeActions}>{actions}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, actions, compact }) {
  return (
    <div className={[styles.empty, compact && styles.compactEmpty].filter(Boolean).join(" ")}>
      {Icon && <span className={styles.emptyIcon}><Icon size={22} aria-hidden="true" /></span>}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {actions && <div className={styles.emptyActions}>{actions}</div>}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", message, onRetry }) {
  return (
    <Notice tone="danger" title={title} actions={onRetry && <Button variant="secondary" size="small" onClick={onRetry}>Try again</Button>}>
      {message && <p>{message}</p>}
    </Notice>
  );
}

/** Placeholder lines shown while content loads. */
export function Skeleton({ lines = 3, label = "Loading" }) {
  return (
    <div className={styles.skeleton} role="status" aria-label={label} aria-busy="true">
      {Array.from({ length: lines }, (_, index) => <span key={index} />)}
    </div>
  );
}
