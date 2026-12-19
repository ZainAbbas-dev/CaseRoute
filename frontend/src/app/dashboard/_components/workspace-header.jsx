"use client";

import Image from "next/image";
import Link from "next/link";
import axios from "axios";
import { apiBase, authHeaders } from "../../../lib/api";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Scale } from "lucide-react";
import useAuthStore from "../../../store/useAuthStore";
import styles from "./workspace-header.module.css";

export const workspaces = {
  USER: {
    home: "/dashboard/user",
    links: [
      { label: "My cases", href: "/dashboard/user" },
      { label: "New case", href: "/dashboard/user/new-case" },
      { label: "Legal assistant", href: "/dashboard/user/assistant" },
      { label: "Messages", href: "/dashboard/messages" },
      { label: "Analytics", href: "/dashboard/analytics" },
    ],
  },
  LAWYER: {
    home: "/dashboard/lawyer",
    links: [
      { label: "My cases", href: "/dashboard/lawyer" },
      { label: "Requests", href: "/dashboard/lawyer#requests" },
      { label: "Profile", href: "/dashboard/lawyer/profile" },
      { label: "Messages", href: "/dashboard/messages" },
      { label: "Analytics", href: "/dashboard/analytics" },
    ],
  },
  ADMIN: {
    home: "/dashboard/admin",
    links: [
      { label: "Overview", href: "/dashboard/admin" },
      { label: "Verification", href: "/dashboard/admin#verification" },
      { label: "Case oversight", href: "/dashboard/admin#case-oversight" },
      { label: "Accounts", href: "/dashboard/admin#accounts" },
      { label: "Analytics", href: "/dashboard/analytics" },
    ],
  },
};

export default function WorkspaceHeader({ messagesHref }) {
  const { user, logout } = useAuthStore();
  const pathname = usePathname();
  const router = useRouter();
  const workspace = workspaces[user?.role];

  if (!workspace) return null;

  const links = messagesHref ? [...workspace.links, { label: "Case chat", href: messagesHref }] : workspace.links;
  const name = user.name?.trim() || "Account";
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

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

  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link prefetch={true} href={workspace.home} className={styles.brand}>
          <Scale size={21} aria-hidden="true" />
          CaseRoute
        </Link>
        <nav className={styles.nav} aria-label="Workspace navigation">
          {links.map(({ href, label }) => {
            const active = pathname === href;
            const inCaseDetails = href === "/dashboard/user" && pathname.startsWith("/dashboard/user/case/");
            return (
              <Link prefetch={true} key={href} href={href} aria-current={active ? "page" : inCaseDetails ? "location" : undefined}>
                {label}
              </Link>
            );
          })}
        </nav>
        <div className={styles.account}>
          <Link prefetch={true} href="/dashboard/account" className={styles.avatar} title={name} aria-label="Account settings">{user.avatar ? <Image unoptimized src={user.avatar} alt="" width={36} height={36} /> : initials}</Link>
          <button type="button" className={styles.signOut} onClick={signOut}>
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
