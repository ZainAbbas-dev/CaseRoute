"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import axios from "axios";
import { ChevronDown, LogOut, Menu as MenuIcon, Plus, UserRound, Briefcase, X } from "lucide-react";
import { apiBase, authHeaders } from "../../../lib/api";
import useAuthStore from "../../../store/useAuthStore";
import useResource, { prefetchResource } from "../../../lib/use-resource";
import Logo from "../../../components/site/logo";
import { Avatar } from "../../../components/ui/avatar";
import { CountBadge } from "../../../components/ui/badge";
import { ButtonLink } from "../../../components/ui/button";
import { Menu, menuItemClass, menuItemDangerClass } from "../../../components/ui/interactive";
import { isActive, navigation, navigationData, pageTitle, settingsItem } from "./nav-config";
import { useLiveCaseUpdates } from "./case-live-updates";
import styles from "./app-shell.module.css";

const TitleContext = createContext(() => {});

/** Lets a page replace the browser tab title, for example with a case name. */
export function useDocumentTitle(title) {
  const setTitle = useContext(TitleContext);
  useEffect(() => {
    if (title) setTitle(title);
  }, [title, setTitle]);
}

function useBadges(role) {
  const client = role === "USER" || role === "LAWYER";
  const unread = useResource(client ? "/api/messages/unread" : null, { refreshOnFocus: true });
  const requests = useResource(role === "LAWYER" ? "/api/workflow/requests/incoming" : null);
  const queue = useResource(role === "ADMIN" ? "/api/admin/verification-queue" : null);
  return {
    unread: unread.data?.reduce((sum, item) => sum + item.unread, 0) ?? 0,
    requests: requests.data?.filter((item) => item.status === "PENDING").length ?? 0,
    verification: queue.data?.length ?? 0,
  };
}

const badgeLabels = { unread: "unread messages", requests: "new requests", verification: "lawyers awaiting review" };

export default function AppShell({ user: sessionUser, token, children }) {
  const path = usePathname();
  const storedUser = useAuthStore((state) => state.user);
  // Account edits update the store; prefer it so the name and photo stay current.
  const user = storedUser?.id === sessionUser.id ? { ...sessionUser, ...storedUser } : sessionUser;
  const router = useRouter();
  const logout = useAuthStore((state) => state.logout);
  const config = navigation[user.role];
  const connected = useLiveCaseUpdates(token);
  const badges = useBadges(user.role);
  const [drawer, setDrawer] = useState(null); // path at which the drawer was opened
  const [custom, setCustom] = useState({ path: null, title: null });
  const toggle = useRef(null);
  const sidebar = useRef(null);
  const open = drawer === path; // closes automatically after navigation
  const title = pageTitle(user.role, path);

  useEffect(() => {
    document.title = `${custom.path === path && custom.title ? custom.title : title} · CaseRoute`;
  }, [custom, path, title]);

  // Once the first page has had its turn, load the data behind every sidebar page
  // in the background so that moving between them doesn't show a loading state.
  const userId = user.id;
  const role = user.role;
  useEffect(() => {
    const account = { id: userId, role };
    // Second pass: some pages need paths that depend on the first (documents per case).
    const run = () => Promise.all(navigationData(account).map(prefetchResource))
      .then(() => navigationData(account).forEach(prefetchResource));
    const timer = window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 3000 }) : window.setTimeout(run, 1500);
    return () => (window.cancelIdleCallback ? window.cancelIdleCallback(timer) : window.clearTimeout(timer));
  }, [userId, role]);

  useEffect(() => {
    if (!open) return;
    sidebar.current?.querySelector("a")?.focus();
    function onKey(event) {
      if (event.key === "Escape") { setDrawer(null); toggle.current?.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  async function signOut() {
    try {
      await axios.post(`${apiBase}/api/auth/logout`, null, { headers: authHeaders(), timeout: 5000 });
    } catch {
      // Clear local credentials even when the service is unreachable.
    } finally {
      logout();
      router.replace("/login");
    }
  }

  const setTitle = useCallback((value) => setCustom((previous) =>
    previous.path === path && previous.title === value ? previous : { path, title: value }), [path]);
  const navLink = (item) => {
    const Icon = item.icon;
    const active = isActive(item, path);
    const count = item.badge ? badges[item.badge] : 0;
    return (
      <li key={item.href}>
        <Link prefetch href={item.href} className={styles.navLink} aria-current={active ? "page" : undefined}
          onMouseEnter={() => item.data?.(user).forEach(prefetchResource)} onFocus={() => item.data?.(user).forEach(prefetchResource)}
          onTouchStart={() => item.data?.(user).forEach(prefetchResource)}>
          <Icon size={20} aria-hidden="true" />
          <span>{item.label}</span>
          {count > 0 && <CountBadge count={count} label={`${count} ${badgeLabels[item.badge]}`} />}
        </Link>
      </li>
    );
  };

  return (
    <TitleContext.Provider value={setTitle}>
      <div className={styles.shell}>
        <a href="#workspace-main" className="skip-link">Skip to content</a>
        <aside ref={sidebar} id="workspace-sidebar" className={styles.sidebar} data-open={open || undefined} aria-label="Workspace">
          <div className={styles.sidebarTop}>
            <Logo href={config.home} />
            <button type="button" className={styles.closeDrawer} onClick={() => { setDrawer(null); toggle.current?.focus(); }} aria-label="Close menu"><X size={20} aria-hidden="true" /></button>
          </div>
          <p className={styles.workspaceLabel}>{config.label}</p>
          {config.primary && <ButtonLink href={config.primary.href} icon={Plus} block className={styles.primaryAction}>{config.primary.label}</ButtonLink>}
          <nav aria-label="Workspace navigation" className={styles.nav}>
            {config.groups.map((group, index) => <ul key={index} className={styles.navGroup}>{group.map(navLink)}</ul>)}
            <ul className={styles.navGroup}>{navLink(settingsItem)}</ul>
          </nav>
          <p role="status" className={styles.live} data-connected={connected}>
            <span className={styles.liveDot} aria-hidden="true" />
            {connected ? "Live case updates connected" : "Connecting live updates… Updates will retry automatically."}
          </p>
        </aside>
        {open && <div className={styles.backdrop} onClick={() => setDrawer(null)} aria-hidden="true" />}

        <div className={styles.main}>
          <header className={styles.topbar}>
            <button ref={toggle} type="button" className={styles.menuButton} aria-expanded={open} aria-controls="workspace-sidebar" onClick={() => setDrawer(open ? null : path)}>
              <MenuIcon size={22} aria-hidden="true" /><span className="sr-only">Open menu</span>
            </button>
            <p className={styles.topTitle}>{title}</p>
            <Menu label="Account menu" header={<><strong>{user.name}</strong><span>{user.email}</span></>}
              trigger={(props) => (
                <button type="button" className={styles.account} {...props}>
                  <Avatar name={user.name} src={user.avatar} size={32} alt={user.avatar ? "Account photo" : ""} />
                  <span className={styles.accountName}>{user.name}</span>
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
              )}>
              <Link role="menuitem" href="/dashboard/account" className={menuItemClass}><UserRound size={18} aria-hidden="true" />Profile and settings</Link>
              {user.role === "LAWYER" && <Link role="menuitem" href="/dashboard/lawyer/profile" className={menuItemClass}><Briefcase size={18} aria-hidden="true" />Professional profile</Link>}
              <button role="menuitem" type="button" className={menuItemDangerClass} onClick={signOut}><LogOut size={18} aria-hidden="true" />Sign out</button>
            </Menu>
          </header>
          <main id="workspace-main" className={styles.content}>{children}</main>
        </div>
      </div>
    </TitleContext.Provider>
  );
}
