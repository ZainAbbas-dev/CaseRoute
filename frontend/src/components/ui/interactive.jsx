"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";
import styles from "./ui.module.css";

/* ---------- Tabs ---------- */
/**
 * Accessible tabs. `value` and `onChange` make them controlled, so a page can
 * keep the selected tab in the URL. Arrow keys move between tabs.
 */
export function Tabs({ label, tabs, value, onChange }) {
  const refs = useRef([]);
  function onKeyDown(event, index) {
    const last = tabs.length - 1;
    const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    refs.current[next]?.focus();
    onChange(tabs[next].id);
  }
  return (
    <div role="tablist" aria-label={label} className={styles.tabs}>
      {tabs.map((tab, index) => (
        <button key={tab.id} ref={(node) => { refs.current[index] = node; }} type="button" role="tab" id={`tab-${tab.id}`}
          aria-selected={value === tab.id} aria-controls={`panel-${tab.id}`} tabIndex={value === tab.id ? 0 : -1}
          className={styles.tab} onClick={() => onChange(tab.id)} onKeyDown={(event) => onKeyDown(event, index)}>
          {tab.label}{tab.extra}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ id, active, children }) {
  return <div role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={!active} tabIndex={0} style={{ outlineOffset: 4 }}>{active && children}</div>;
}

/* ---------- Dialog ---------- */
/** Modal dialog built on the native <dialog>, which traps focus and closes on Escape. */
export function Dialog({ open, onClose, title, description, children, actions }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onClose={onClose} onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === ref.current) onClose(); }}>
      {open && (
        <>
          <div className={styles.dialogBody}>
            <h2 id={titleId}>{title}</h2>
            {description && <p>{description}</p>}
            {children}
          </div>
          {actions && <div className={styles.dialogActions}>{actions}</div>}
        </>
      )}
    </dialog>
  );
}

/**
 * Promise-based confirmation for destructive actions:
 * `if (await confirm({ title, description, confirmLabel })) ...`
 */
export function useConfirm() {
  const [request, setRequest] = useState(null);
  const confirm = useCallback((options) => new Promise((resolve) => setRequest({ ...options, resolve })), []);
  function settle(value) {
    request?.resolve(value);
    setRequest(null);
  }
  const dialog = (
    <Dialog open={!!request} onClose={() => settle(false)} title={request?.title} description={request?.description}
      actions={request && <>
        <Button variant="secondary" onClick={() => settle(false)}>{request.cancelLabel || "Keep it"}</Button>
        <Button variant={request.tone === "primary" ? "primary" : "danger"} onClick={() => settle(true)} autoFocus>{request.confirmLabel}</Button>
      </>} />
  );
  return [confirm, dialog];
}

/* ---------- Menu ---------- */
/** Disclosure menu: opens from a button, closes on Escape, outside click and selection. */
export function Menu({ trigger, label, children, header }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const button = useRef(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    const items = () => [...root.current.querySelectorAll("[role=menuitem]")];
    items()[0]?.focus();
    function onKey(event) {
      const list = items();
      const index = list.indexOf(document.activeElement);
      if (event.key === "Escape") { setOpen(false); button.current?.focus(); }
      else if (event.key === "ArrowDown") { event.preventDefault(); list[(index + 1) % list.length]?.focus(); }
      else if (event.key === "ArrowUp") { event.preventDefault(); list[(index - 1 + list.length) % list.length]?.focus(); }
      else if (event.key === "Tab") setOpen(false);
    }
    function onPointer(event) { if (!root.current?.contains(event.target)) setOpen(false); }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onPointer); };
  }, [open]);
  return (
    <div ref={root} className={styles.menuRoot}>
      {trigger({ ref: button, "aria-haspopup": "menu", "aria-expanded": open, "aria-controls": open ? menuId : undefined, "aria-label": label, onClick: () => setOpen((value) => !value) })}
      {open && (
        <div className={styles.menu} id={menuId} role="menu" aria-label={label} onClick={(event) => { if (event.target.closest("[role=menuitem]")) setOpen(false); }}>
          {header && <div className={styles.menuHeader} role="presentation">{header}</div>}
          {children}
        </div>
      )}
    </div>
  );
}

export const menuItemClass = styles.menuItem;
export const menuItemDangerClass = `${styles.menuItem} ${styles.menuItemDanger}`;

/* ---------- Pagination ---------- */
export function usePagination(items, pageSize = 10) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil((items?.length ?? 0) / pageSize));
  const current = Math.min(page, pages);
  return { page: current, pages, setPage, slice: items?.slice((current - 1) * pageSize, current * pageSize) ?? [], total: items?.length ?? 0, pageSize };
}

export function Pagination({ page, pages, setPage, total, pageSize, noun = "items" }) {
  if (total <= pageSize) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className={styles.pagination} aria-label="Pagination">
      <p>Showing {from}–{to} of {total} {noun}</p>
      <div className={styles.paginationButtons}>
        <Button variant="secondary" size="small" icon={ChevronLeft} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <Button variant="secondary" size="small" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next<ChevronRight size={18} aria-hidden="true" /></Button>
      </div>
    </nav>
  );
}

/* ---------- Table ---------- */
/**
 * Data table. When the table's container is under 840px wide, rows stack, with each cell labelled by
 * its column. `columns`: [{ key, label, render(row) }]. An empty label hides it.
 */
export function Table({ caption, columns, rows, rowKey = "id" }) {
  return (
    <div className={styles.tableWrap}>
      <div className={styles.tableScroll}>
        <table className={styles.table}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead><tr>{columns.map((column) => <th key={column.key} scope="col">{column.label || <span className="sr-only">{column.srLabel || column.key}</span>}</th>)}</tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[rowKey]}>
              {columns.map((column) => <td key={column.key} data-label={column.label}><div className={styles.cell}>{column.render ? column.render(row) : row[column.key]}</div></td>)}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
