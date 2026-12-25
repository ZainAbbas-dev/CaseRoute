"use client";

import { useId } from "react";
import { AlertCircle, Search, Upload } from "lucide-react";
import styles from "./ui.module.css";

function useFieldIds(id, hint, error) {
  const generated = useId();
  const controlId = id || generated;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  return { controlId, hintId, errorId, describedBy: [errorId, hintId].filter(Boolean).join(" ") || undefined };
}

export function FieldShell({ label, required, optional, hint, error, controlId, hintId, errorId, children, className }) {
  return (
    <div className={[styles.field, className].filter(Boolean).join(" ")}>
      <label className={styles.label} htmlFor={controlId}>
        {label}
        {required && <span className="required-marker" aria-hidden="true" />}
        {optional && <span className={styles.optional}> (optional)</span>}
      </label>
      {hint && <p id={hintId} className={styles.hint}>{hint}</p>}
      {children}
      {error && <p id={errorId} className={styles.fieldError}><AlertCircle size={16} aria-hidden="true" />{error}</p>}
    </div>
  );
}

/** Labelled text input with hint and inline error. */
export function Input({ label, hint, error, optional, id, className, required, ...props }) {
  const ids = useFieldIds(id, hint, error);
  return (
    <FieldShell label={label} hint={hint} error={error} optional={optional} required={required} className={className} {...ids}>
      <input id={ids.controlId} className={styles.control} required={required} aria-invalid={error ? true : undefined} aria-describedby={ids.describedBy} {...props} />
    </FieldShell>
  );
}

export function Textarea({ label, hint, error, optional, id, className, required, ...props }) {
  const ids = useFieldIds(id, hint, error);
  return (
    <FieldShell label={label} hint={hint} error={error} optional={optional} required={required} className={className} {...ids}>
      <textarea id={ids.controlId} className={styles.control} required={required} aria-invalid={error ? true : undefined} aria-describedby={ids.describedBy} {...props} />
    </FieldShell>
  );
}

export function Select({ label, hint, error, optional, id, className, required, children, ...props }) {
  const ids = useFieldIds(id, hint, error);
  return (
    <FieldShell label={label} hint={hint} error={error} optional={optional} required={required} className={className} {...ids}>
      <select id={ids.controlId} className={styles.control} required={required} aria-invalid={error ? true : undefined} aria-describedby={ids.describedBy} {...props}>
        {children}
      </select>
    </FieldShell>
  );
}

/** File picker presented as a drop area. The native input stays keyboard accessible. */
export function FileUpload({ label, hint, error, id, className, required, ...props }) {
  const ids = useFieldIds(id, hint, error);
  return (
    <div className={[styles.field, className].filter(Boolean).join(" ")}>
      <label className={styles.label} htmlFor={ids.controlId}>{label}{required && <span className="required-marker" aria-hidden="true" />}</label>
      <div className={styles.drop} data-invalid={!!error}>
        <Upload className={styles.dropIcon} size={24} aria-hidden="true" />
        <input id={ids.controlId} type="file" className={styles.fileInput} required={required} aria-invalid={error ? true : undefined} aria-describedby={ids.describedBy} {...props} />
        {hint && <p id={ids.hintId} className={styles.hint}>{hint}</p>}
      </div>
      {error && <p id={ids.errorId} className={styles.fieldError}><AlertCircle size={16} aria-hidden="true" />{error}</p>}
    </div>
  );
}

export function Checkbox({ label, className, ...props }) {
  return (
    <label className={[styles.check, className].filter(Boolean).join(" ")}>
      <input type="checkbox" {...props} />
      <span>{label}{props.required && <span className="required-marker" aria-hidden="true" />}</span>
    </label>
  );
}

/** Search box with a visible label. */
export function SearchInput({ label, id, ...props }) {
  const generated = useId();
  const controlId = id || generated;
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={controlId}>{label}</label>
      <div className={styles.search}>
        <Search size={18} aria-hidden="true" />
        <input id={controlId} type="search" className={styles.control} {...props} />
      </div>
    </div>
  );
}

export function FilterBar({ children, label = "Filters" }) {
  return <div role="group" aria-label={label} className={styles.filters}>{children}</div>;
}
