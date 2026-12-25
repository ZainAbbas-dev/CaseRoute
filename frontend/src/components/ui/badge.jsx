import { statusLabel, statusTone } from "../../lib/case-status.mjs";
import styles from "./ui.module.css";

export function Badge({ tone = "neutral", children, className }) {
  return <span className={[styles.badge, styles[`tone-${tone}`], className].filter(Boolean).join(" ")}>{children}</span>;
}

/** Case status with its colour and a text label. */
export function StatusBadge({ status }) {
  return <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>;
}

export function CountBadge({ count, label }) {
  if (!count) return null;
  return <span className={styles.count} aria-label={label}>{count > 99 ? "99+" : count}</span>;
}
