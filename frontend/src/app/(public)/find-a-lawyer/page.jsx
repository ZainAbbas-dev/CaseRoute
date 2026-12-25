import { ArrowRight, CheckCircle2 } from "lucide-react";
import { ButtonLink } from "../../../components/ui/button";
import styles from "../../../components/site/site.module.css";

export const metadata = { title: "Find a lawyer" };

// Weights mirror rank() in backend/services/case-workflow.js.
const factors = [
  { name: "Specialization", weight: 40, text: "The lawyer's specialization matches your case category." },
  { name: "Jurisdiction", weight: 25, text: "The lawyer practises in the jurisdiction you entered for your case." },
  { name: "Experience", weight: 15, text: "Years of experience, counted up to 20 years." },
  { name: "Current workload", weight: 15, text: "Lawyers with fewer active cases rank higher." },
  { name: "Location", weight: 5, text: "The lawyer is based in your case's city." },
];

const requirements = [
  "Confirmed email address",
  "Credentials approved by a CaseRoute administrator",
  "Complete profile, including licence number, qualifications and jurisdiction",
  "Marked as available for new cases and not suspended",
];

export default function FindALawyerPage() {
  return (
    <>
      <section className={styles.section}>
        <div className={`${styles.container} ${styles.heroGrid}`}>
          <div>
            <p className={styles.eyebrow}>Find a lawyer</p>
            <h1 className={styles.display}>Lawyers matched to your case, not a long list</h1>
            <p className={styles.lead}>Instead of searching a directory, you describe your case once. CaseRoute then shows the lawyers who fit it, ranked, with the reasons for each ranking. You choose who to contact.</p>
            <div className={styles.heroActions}>
              <ButtonLink href="/signup?role=client" icon={ArrowRight}>Describe your case to see matches</ButtonLink>
            </div>
          </div>
          <div className={styles.routeCard}>
            <h2>Who appears in recommendations</h2>
            <p>Every recommended lawyer meets all of these conditions.</p>
            <ul className={`${styles.checkList} ${styles.routeCardBody}`}>
              {requirements.map((item) => <li key={item}><CheckCircle2 size={20} aria-hidden="true" /><span>{item}</span></li>)}
            </ul>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.sectionAlt}`} aria-labelledby="ranking-title">
        <div className={`${styles.container} ${styles.split}`}>
          <div>
            <p className={styles.eyebrow}>How ranking works</p>
            <h2 id="ranking-title" className={`${styles.title} mt-3`}>What a match score is made of</h2>
            <p className={styles.lead}>Each recommendation shows a score out of 100. Only lawyers in your case&apos;s jurisdiction are included.</p>
          </div>
          <ul className={styles.factorList}>
            {factors.map((factor) => (
              <li key={factor.name} className={styles.factor}>
                <div className={styles.factorHead}><span>{factor.name}</span><span>{factor.weight} of 100 points</span></div>
                <div className={styles.factorBar} aria-hidden="true"><span style={{ width: `${factor.weight}%` }} /></div>
                <p>{factor.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.container}>
          <div className={styles.cta}>
            <div>
              <h2>See the lawyers who fit your case</h2>
              <p>Recommendations appear on your case page once you confirm its category.</p>
            </div>
            <ButtonLink href="/signup?role=client" className={styles.ctaButton}>Describe your case</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
