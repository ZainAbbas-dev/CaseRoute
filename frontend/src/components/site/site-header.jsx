"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu as MenuIcon, X } from "lucide-react";
import { ButtonLink } from "../ui/button";
import useAuthStore from "../../store/useAuthStore";
import useHydrated from "../../lib/use-hydrated";
import Logo from "./logo";
import styles from "./site.module.css";

export const publicLinks = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/find-a-lawyer", label: "Find a lawyer" },
  { href: "/practice-areas", label: "Practice areas" },
  { href: "/about", label: "About" },
];

const homes = { USER: "/dashboard/user", LAWYER: "/dashboard/lawyer", ADMIN: "/dashboard/admin" };

export default function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(path);
  const mounted = useHydrated();
  const user = useAuthStore((state) => state.user);
  const toggle = useRef(null);
  const panel = useRef(null);
  const menuOpen = open && openedAt === path; // closes automatically after navigation

  useEffect(() => {
    if (!menuOpen) return;
    panel.current?.querySelector("a")?.focus();
    function onKey(event) {
      if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const signedIn = mounted && user && homes[user.role];
  const isActive = (href) => path === href || path.startsWith(href + "/");

  const nav = (
    <ul className={styles.navList}>
      {publicLinks.map(({ href, label }) => (
        <li key={href}><Link href={href} className={styles.navLink} aria-current={isActive(href) ? "page" : undefined}>{label}</Link></li>
      ))}
    </ul>
  );
  const actions = signedIn ? (
    <ButtonLink href={homes[user.role]}>Go to your dashboard</ButtonLink>
  ) : (
    <>
      <Link href="/login" className={styles.navLink} aria-current={path === "/login" ? "page" : undefined}>Sign in</Link>
      <ButtonLink href="/signup">Get started</ButtonLink>
    </>
  );

  return (
    <header className={styles.header}>
      <a href="#main" className="skip-link">Skip to content</a>
      <div className={styles.headerBar}>
        <Logo />
        <nav aria-label="Main" className={styles.desktopNav}>{nav}</nav>
        <div className={styles.desktopActions}>{actions}</div>
        <button ref={toggle} type="button" className={styles.menuButton} aria-expanded={menuOpen} aria-controls="site-menu"
          onClick={() => { setOpen(!menuOpen); setOpenedAt(path); }}>
          {menuOpen ? <X size={22} aria-hidden="true" /> : <MenuIcon size={22} aria-hidden="true" />}
          <span>{menuOpen ? "Close" : "Menu"}</span>
        </button>
      </div>
      {menuOpen && (
        <div ref={panel} id="site-menu" className={styles.mobilePanel}>
          <nav aria-label="Main">{nav}</nav>
          <div className={styles.mobileActions}>{actions}</div>
        </div>
      )}
    </header>
  );
}
