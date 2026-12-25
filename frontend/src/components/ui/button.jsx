import Link from "next/link";
import { Loader2 } from "lucide-react";
import styles from "./ui.module.css";

const variants = {
  primary: styles.primary, secondary: styles.secondary, text: styles.text,
  danger: styles.danger, "danger-outline": styles.dangerOutline,
};

export function buttonClass({ variant = "primary", size, block, className } = {}) {
  return [styles.button, variants[variant], size === "small" && styles.small, block && styles.block, className].filter(Boolean).join(" ");
}

/** Button with primary, secondary, text and danger variants. `busy` shows a spinner and disables it. */
export function Button({ variant, size, block, busy, icon: Icon, className, children, type = "button", disabled, ...props }) {
  return (
    <button type={type} className={buttonClass({ variant, size, block, className })} disabled={disabled || busy} aria-busy={busy || undefined} {...props}>
      {busy ? <Loader2 size={18} className={styles.spin} aria-hidden="true" /> : Icon && <Icon size={18} aria-hidden="true" />}
      {children}
    </button>
  );
}

/** A link styled as a button. Use for navigation, never for actions. */
export function ButtonLink({ variant, size, block, icon: Icon, className, children, ...props }) {
  return (
    <Link className={buttonClass({ variant, size, block, className })} {...props}>
      {Icon && <Icon size={18} aria-hidden="true" />}
      {children}
    </Link>
  );
}
