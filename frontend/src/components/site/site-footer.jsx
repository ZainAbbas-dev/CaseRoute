import Link from "next/link";
import Logo from "./logo";
import styles from "./site.module.css";

const groups = [
  { title: "Clients", links: [["/how-it-works#clients", "How it works"], ["/find-a-lawyer", "Find a lawyer"], ["/practice-areas", "Practice areas"]] },
  { title: "Lawyers", links: [["/how-it-works#lawyers", "How it works for lawyers"], ["/signup?role=lawyer", "Join as a lawyer"]] },
  { title: "CaseRoute", links: [["/about", "About"], ["/login", "Sign in"], ["/signup", "Create an account"]] },
];

export default function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerIntro}>
          <Logo />
          <p>CaseRoute connects clients with lawyers and keeps every step of a case in one place. Information on this site is general and is not legal advice.</p>
        </div>
        {groups.map((group) => (
          <nav key={group.title} aria-label={`${group.title} links`} className={styles.footerGroup}>
            <h2>{group.title}</h2>
            <ul>{group.links.map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
          </nav>
        ))}
      </div>
      <div className={styles.footerBase}><p>© {new Date().getFullYear()} CaseRoute</p></div>
    </footer>
  );
}
