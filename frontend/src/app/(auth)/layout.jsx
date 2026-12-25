import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import Logo from "../../components/site/logo";
import styles from "./_auth/auth.module.css";

export default function AuthLayout({ children }) {
  return (
    <div className={styles.screen}>
      <header className={styles.top}>
        <Logo />
        <Link href="/" className={styles.backLink}><ArrowLeft size={18} aria-hidden="true" />Back to home</Link>
      </header>
      <main id="main" className={styles.main}>{children}</main>
    </div>
  );
}
