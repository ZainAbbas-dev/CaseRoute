import { ButtonLink } from "../../../components/ui/button";
import styles from "../../../components/site/site.module.css";

export const metadata = { title: "About" };

const principles = [
  { title: "Clarity at every step", text: "Legal problems are stressful. Every case shows where it stands, what happened last and what comes next, in plain language." },
  { title: "Reviewed lawyers", text: "Lawyers submit their licence number, qualifications, jurisdiction and bar ID. A CaseRoute administrator reviews them before the lawyer can be recommended. Lawyers who break the rules can be suspended." },
  { title: "Private by default", text: "Case details, messages and documents are visible only to the client and the assigned lawyer. Uploaded files are kept in private storage and scanned before they can be opened. Administrators see case status, not case contents." },
  { title: "Honest about automation", text: "Category and urgency suggestions come from simple, explainable rules, and lawyer recommendations show the reasons behind each score. Neither replaces a lawyer's judgement." },
  { title: "Information, not advice", text: "The legal information assistant answers general questions using reviewed excerpts from official Pakistani legal sources, and says so when it cannot find enough evidence." },
];

export default function AboutPage() {
  return (
    <>
      <section className={styles.section}>
        <div className={styles.container}>
          <p className={styles.eyebrow}>About CaseRoute</p>
          <h1 className={styles.display}>Making it easier to get legal help and see it through</h1>
          <div className={`${styles.prose} mt-6`}>
            <p>Finding the right lawyer is hard, and once you have one it can be difficult to know what is happening with your case. CaseRoute brings both parts together.</p>
            <p>Clients describe their matter, receive lawyer recommendations that explain themselves, and then follow their case along a clear route. Lawyers receive requests that fit their practice and manage each case, its documents and its conversations in one workspace.</p>
          </div>
        </div>
      </section>
      <section className={`${styles.section} ${styles.sectionAlt}`} aria-labelledby="principles-title">
        <div className={styles.container}>
          <h2 id="principles-title" className={styles.title}>What we stand for</h2>
          <div className={`${styles.principles} mt-8`}>
            {principles.map((item) => (
              <div key={item.title} className={styles.principle}><h3>{item.title}</h3><p>{item.text}</p></div>
            ))}
          </div>
        </div>
      </section>
      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.cta}>
            <div>
              <h2>See how CaseRoute works</h2>
              <p>Separate guides for clients and for lawyers.</p>
            </div>
            <ButtonLink href="/how-it-works" className={styles.ctaButton}>Read how it works</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
