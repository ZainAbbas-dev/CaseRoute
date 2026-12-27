import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "../../components/ui/button";
import { CaseRoute } from "../../components/ui/case-route";
import { practiceAreas } from "../../lib/practice-areas";
import HashRedirect from "./hash-redirect";
import styles from "../../components/site/site.module.css";

export const metadata = { title: { absolute: "CaseRoute · Get your legal matter to the right lawyer" } };

const steps = [
  { title: "Describe your case", text: "Tell us what happened in your own words. Save a draft at any time." },
  { title: "Get matched with a lawyer", text: "Review a suggested category, then choose from lawyers ranked for your case." },
  { title: "Follow every step", text: "Message your lawyer, share documents and see where your case is on its route." },
];

export default function Home() {
  return (
    <>
      <HashRedirect />
      <section className={styles.section}>
        <div className={`${styles.container} ${styles.heroGrid}`}>
          <div>
            <p className={styles.eyebrow}>Legal help, step by step</p>
            <h1 className={styles.display}>Get your legal matter to the right lawyer.</h1>
            <p className={styles.lead}>Describe your situation, get matched with a lawyer whose credentials CaseRoute has reviewed, and follow your case from submission to closure in one place.</p>
            <div className={styles.heroActions}>
              <ButtonLink href="/signup?role=client" icon={ArrowRight}>Describe your case</ButtonLink>
              <p className={styles.heroNote}>Are you a lawyer? <Link className="text-link" href="/signup?role=lawyer">Join CaseRoute</Link></p>
            </div>
          </div>
          <div className={styles.routeCard}>
            <h2>Every case follows a clear route</h2>
            <p>You always see which stop your case has reached and what comes next.</p>
            <div className={styles.routeCardBody}><CaseRoute status="ASSIGNED" /></div>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionAlt}`} aria-labelledby="home-how">
        <div className={`${styles.container} ${styles.split}`}>
          <div>
            <p className={styles.eyebrow}>How it works</p>
            <h2 id="home-how" className={`${styles.title} mt-3`}>Three steps from problem to plan</h2>
            <Link className={styles.moreLink} href="/how-it-works">See how it works for clients and lawyers <ArrowRight size={18} aria-hidden="true" /></Link>
          </div>
          <ol className={styles.routeList}>
            {steps.map((step, index) => (
              <li key={step.title} className={styles.routeItem}>
                <span className={styles.routeNum} aria-hidden="true">{index + 1}</span>
                <div><h3>{step.title}</h3><p>{step.text}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="home-areas">
        <div className={styles.container}>
          <p className={styles.eyebrow}>Practice areas</p>
          <h2 id="home-areas" className={`${styles.title} mt-3`}>Help across {practiceAreas.length} areas of law</h2>
          <ul className={`${styles.areaList} mt-8`}>
            {practiceAreas.map(({ id, name, icon: Icon }) => (
              <li key={id}><Link className={styles.areaChip} href={`/practice-areas#${id}`}><Icon size={18} aria-hidden="true" />{name}</Link></li>
            ))}
          </ul>
          <Link className={styles.moreLink} href="/practice-areas">Explore practice areas <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
      </section>

      <section className={styles.section} style={{ paddingTop: 0 }}>
        <div className={styles.container}>
          <div className={styles.cta}>
            <div>
              <h2>Ready to take the first step?</h2>
              <p>Creating an account is free. You can save your case as a draft and come back to it.</p>
            </div>
            <ButtonLink href="/signup?role=client" className={styles.ctaButton}>Describe your case</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
