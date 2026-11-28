"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Scale } from "lucide-react";
import useAuthStore from "../../../store/useAuthStore";
import styles from "./workspace-header.module.css";

const workspaces = {
  USER: {
    home: "/dashboard/user",
    links: [
      { label: "My cases", href: "/dashboard/user" },
      { label: "New case", href: "/dashboard/user/new-case" },
    ],
  },
  LAWYER: {
    home: "/dashboard/lawyer",
    links: [
      { label: "My cases", href: "/dashboard/lawyer" },
      { label: "Marketplace", href: "/dashboard/lawyer#marketplace" },
      { label: "Profile", href: "/dashboard/lawyer/profile" },
    ],
  },
  ADMIN: {
    home: "/dashboard/admin",
    links: [
      { label: "Overview", href: "/dashboard/admin" },
      { label: "Verification", href: "/dashboard/admin#verification" },
      { label: "Stalled cases", href: "/dashboard/admin#stalled-cases" },
    ],
  },
};

export default function WorkspaceHeader({ messagesHref }) {
  const { user, logout } = useAuthStore();
  const pathname = usePathname();
  const router = useRouter();
  const workspace = workspaces[user?.role];

  if (!workspace) return null;

  const links = messagesHref ? [...workspace.links, { label: "Messages", href: messagesHref }] : workspace.links;
  const name = user.name?.trim() || "Account";
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  function signOut() {
    logout();
    router.replace("/login");
  }

  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link href={workspace.home} className={styles.brand}>
          <Scale size={21} aria-hidden="true" />
          CaseRoute
        </Link>
        <nav className={styles.nav} aria-label="Workspace navigation">
          {links.map(({ href, label }) => {
            const active = pathname === href;
            const inCaseDetails = href === "/dashboard/user" && pathname.startsWith("/dashboard/user/case/");
            return (
              <Link key={href} href={href} aria-current={active ? "page" : inCaseDetails ? "location" : undefined}>
                {label}
              </Link>
            );
          })}
        </nav>
        <div className={styles.account}>
          <span className={styles.avatar} title={name} aria-label={name}>{initials}</span>
          <button type="button" className={styles.signOut} onClick={signOut}>
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
