import { ArrowLeft } from "lucide-react";
import SiteHeader from "../components/site/site-header";
import SiteFooter from "../components/site/site-footer";
import { ButtonLink } from "../components/ui/button";
import styles from "../components/site/site.module.css";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main id="main" className="flex-1">
        <section className={styles.section}>
          <div className={styles.container}>
            <p className={styles.eyebrow}>Error 404</p>
            <h1 className={styles.display}>We couldn&apos;t find that page</h1>
            <p className={styles.lead}>The link may be out of date, or the page may have moved. Check the address, or continue from one of these pages.</p>
            <div className={styles.heroActions}>
              <ButtonLink href="/" icon={ArrowLeft}>Back to the home page</ButtonLink>
              <ButtonLink href="/login" variant="secondary">Sign in to your workspace</ButtonLink>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
