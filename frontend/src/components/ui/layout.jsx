import Link from "next/link";
import { ChevronRight } from "lucide-react";
import styles from "./ui.module.css";

export function PageHeader({ title, description, actions, breadcrumb }) {
  return (
    <>
      {breadcrumb && <Breadcrumb items={breadcrumb} />}
      <div className={styles.pageHeader} style={breadcrumb ? { marginTop: "var(--cr-space-3)" } : undefined}>
        <div>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {actions && <div className={styles.pageActions}>{actions}</div>}
      </div>
    </>
  );
}

export function Panel({ title, description, actions, children, className, bodyClassName, as: Tag = "section", flush, id, ...props }) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <Tag className={[styles.panel, className].filter(Boolean).join(" ")} id={id} aria-labelledby={title && headingId ? headingId : undefined} {...props}>
      {(title || actions) && (
        <header className={styles.panelHeader}>
          <div>{title && <h2 id={headingId}>{title}</h2>}{description && <p>{description}</p>}</div>
          {actions}
        </header>
      )}
      {flush ? children : <div className={[styles.panelBody, bodyClassName].filter(Boolean).join(" ")}>{children}</div>}
    </Tag>
  );
}

export function Breadcrumb({ items }) {
  return (
    <nav aria-label="Breadcrumb" className={styles.breadcrumb}>
      <ol>
        {items.map((item, index) => (
          <li key={item.label}>
            {index > 0 && <ChevronRight size={14} aria-hidden="true" />}
            {item.href ? <Link href={item.href}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Facts({ items }) {
  return (
    <dl className={styles.facts}>
      {items.filter(Boolean).map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function Stat({ label, value, href }) {
  const content = <><span>{label}</span><strong>{value}</strong></>;
  return href ? <Link href={href} className={styles.stat}>{content}</Link> : <div className={styles.stat}>{content}</div>;
}
