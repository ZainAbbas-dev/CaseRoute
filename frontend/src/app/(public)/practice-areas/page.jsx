import { ArrowRight } from "lucide-react";
import { ButtonLink } from "../../../components/ui/button";
import { practiceAreas } from "../../../lib/practice-areas";
import styles from "../../../components/site/site.module.css";

export const metadata = { title: "Practice areas" };

export default function PracticeAreasPage() {
  return (
    <>
      <section className={styles.section}>
        <div className={styles.container}>
          <p className={styles.eyebrow}>Practice areas</p>
          <h1 className={styles.display}>The areas of law CaseRoute covers</h1>
          <p className={styles.lead}>Every case is filed under one of these categories. Not sure which fits? Describe your case and CaseRoute will suggest one. You can always change it, or choose Other and name the area of law yourself.</p>
        </div>
      </section>
      <section className={styles.section} style={{ paddingTop: 0 }}>
        <div className={styles.container}>
          <div className={styles.areaGrid}>
            {practiceAreas.map(({ id, name, summary, matters }) => (
              <article key={id} id={id} className={styles.area} aria-labelledby={`${id}-title`}>
                <h2 id={`${id}-title`}>{name}</h2>
                <p>{summary}</p>
                <h3>Common matters</h3>
                <ul>{matters.map((item) => <li key={item}>{item}</li>)}</ul>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className={styles.section} style={{ paddingTop: 0 }}>
        <div className={styles.container}>
          <div className={styles.cta}>
            <div>
              <h2>Start with your own words</h2>
              <p>You don&apos;t need to know the legal category. Describe what happened and review the suggestion.</p>
            </div>
            <ButtonLink href="/signup?role=client" className={styles.ctaButton} icon={ArrowRight}>Describe your case</ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
