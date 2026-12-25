import { ArrowRight } from "lucide-react";
import { ButtonLink } from "../../../components/ui/button";
import { Notice } from "../../../components/ui/feedback";
import styles from "../../../components/site/site.module.css";

export const metadata = { title: "How it works" };

const clientSteps = [
  { title: "Create your account", text: "Sign up as a client and confirm your email address. Your case information stays private to you and the lawyer you choose." },
  { title: "Describe your case", text: "Give your case a title and explain what happened. Add the city, the court or jurisdiction, any opposing parties and important dates. You can save a draft and finish later." },
  { title: "Review the suggested category", text: "CaseRoute suggests a category and an urgency level based on the words you used. You confirm the category or choose a different one.", list: ["The suggestion is a screening estimate, not legal advice.", "It also shows how confident the suggestion is."] },
  { title: "Choose a lawyer", text: "You see lawyers ranked for your case, with the reasons for each ranking. Send a request to one lawyer at a time. If they decline, choose another." },
  { title: "Your lawyer checks for conflicts and accepts", text: "Before accepting, the lawyer records a conflict check against the opposing parties you listed." },
  { title: "Work on your case together", text: "Everything about your case stays in one place:", list: ["Messages and audio calls with your lawyer", "Private document storage. Files are scanned before anyone can open them.", "Hearings, deadlines and milestones", "Progress updates from your lawyer"] },
  { title: "Resolution and closing", text: "When your lawyer marks the case as resolved, you review the summary and close the case. Your documents and history remain available to you." },
];

const lawyerSteps = [
  { title: "Create a lawyer account", text: "Sign up as a lawyer and confirm your email address." },
  { title: "Complete your professional profile", text: "Add your specialization, years of experience, city, qualifications, licence or bar registration number, jurisdiction and a photo of your bar ID." },
  { title: "Credential review", text: "A CaseRoute administrator reviews your credentials. You can see the review status and any reason in your workspace. This is a CaseRoute review, not an independent bar council check." },
  { title: "Set your availability", text: "Only approved lawyers who are available for new cases appear in client recommendations." },
  { title: "Respond to case requests", text: "Review each request, run the automated conflict screening, record your own conflict decision, then accept or decline." },
  { title: "Manage your cases", text: "Move each case along its route and keep your client informed:", list: ["Start, pause, resume and resolve cases", "Add hearings, deadlines and milestones", "Post client-visible updates or keep private notes", "Share documents, message and call your client"] },
];

function Steps({ steps }) {
  return (
    <ol className={styles.routeList}>
      {steps.map((step, index) => (
        <li key={step.title} className={styles.routeItem}>
          <span className={styles.routeNum} aria-hidden="true">{index + 1}</span>
          <div>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
            {step.list && <ul>{step.list.map((item) => <li key={item}>{item}</li>)}</ul>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function HowItWorksPage() {
  return (
    <>
      <section className={styles.section}>
        <div className={styles.container}>
          <p className={styles.eyebrow}>How it works</p>
          <h1 className={styles.display}>A clear route for every case</h1>
          <p className={styles.lead}>CaseRoute guides clients from a first description to a resolved case, and gives lawyers the tools to screen, accept and manage the work.</p>
          <nav aria-label="On this page" className={styles.subnav}>
            <ButtonLink variant="secondary" href="#clients">For clients</ButtonLink>
            <ButtonLink variant="secondary" href="#lawyers">For lawyers</ButtonLink>
          </nav>
        </div>
      </section>

      <section id="clients" className={`${styles.section} ${styles.sectionAlt}`} aria-labelledby="clients-title" style={{ scrollMarginTop: 68 }}>
        <div className={`${styles.container} ${styles.split}`}>
          <div>
            <p className={styles.eyebrow}>For clients</p>
            <h2 id="clients-title" className={`${styles.title} mt-3`}>From your first description to a closed case</h2>
            <p className={styles.lead}>Creating an account is free, and you decide which lawyer to contact.</p>
            <ButtonLink href="/signup?role=client" className="mt-8" icon={ArrowRight}>Describe your case</ButtonLink>
          </div>
          <Steps steps={clientSteps} />
        </div>
      </section>

      <section id="lawyers" className={styles.section} aria-labelledby="lawyers-title" style={{ scrollMarginTop: 68 }}>
        <div className={`${styles.container} ${styles.split}`}>
          <div>
            <p className={styles.eyebrow}>For lawyers</p>
            <h2 id="lawyers-title" className={`${styles.title} mt-3`}>Receive cases that fit your practice</h2>
            <p className={styles.lead}>Clients see your specialization, experience and location when CaseRoute recommends you.</p>
            <ButtonLink href="/signup?role=lawyer" className="mt-8" icon={ArrowRight}>Join as a lawyer</ButtonLink>
          </div>
          <Steps steps={lawyerSteps} />
        </div>
      </section>

      <section className={styles.section} style={{ paddingTop: 0 }}>
        <div className={styles.container}>
          <Notice tone="info" title="Information, not advice" role="note">
            <p>Category suggestions, urgency levels and the legal information assistant help you organise your case. They do not replace advice from your lawyer.</p>
          </Notice>
        </div>
      </section>
    </>
  );
}
