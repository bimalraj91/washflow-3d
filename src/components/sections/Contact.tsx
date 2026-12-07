import { ArrowUpRight } from "lucide-react";
import styles from "./Sections.module.scss";

export function Contact() {
  return (
    <section id="contact" className={styles.contact} aria-labelledby="contact-title">
      <div className={`container ${styles.contactInner}`}>
        <p className={styles.kicker}>Get started</p>
        <h2 id="contact-title" className={styles.contactTitle}>
          Bring your wash
          <br />
          <em>into flow.</em>
        </h2>
        <p className={styles.lead}>
          See WashFlow with your own services and prices. We&apos;ll walk you through a day at your wash in under thirty
          minutes.
        </p>
        <div className={styles.ctas}>
          <a className={styles.primary} href="mailto:hello@washflow.app?subject=WashFlow%20demo">
            Book a demo <ArrowUpRight size={18} aria-hidden="true" />
          </a>
          <a className={styles.ghost} href="#experience">
            Watch the wash again
          </a>
        </div>
      </div>
    </section>
  );
}
