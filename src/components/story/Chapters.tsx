import { ArrowDown, ArrowRight } from "lucide-react";
import { cx } from "@/lib/format";
import styles from "./Story.module.scss";

const STEPS = [
  {
    id: "arrive",
    side: "left",
    n: "01",
    kicker: "Arrival",
    title: "Plate captured. History loaded.",
    body: "KL 07 CK 4821 is a returning customer. Their vehicle profile, last service and any dues are on screen before the car stops rolling.",
  },
  {
    id: "rinse",
    side: "right",
    n: "02",
    kicker: "High-pressure rinse",
    title: "Assigned in a tap.",
    body: "The job goes to Bay 01 and a washer. Status updates live for the front desk, the floor and everyone on shift.",
  },
  {
    id: "foam",
    side: "left",
    n: "03",
    kicker: "Snow foam",
    title: "Packages, priced right.",
    body: "Ceramic foam, add-ons and prices are set once, so every bill comes out the same. No mental maths at the counter.",
  },
  {
    id: "dry",
    side: "right",
    n: "04",
    kicker: "Air dry & quality check",
    title: "Checked before handover.",
    body: "Quality checks are marked on the job, so nothing leaves the bay half done and every handover is on record.",
  },
  {
    id: "interior",
    side: "left",
    n: "05",
    kicker: "Interior detail",
    title: "The inside, on the checklist.",
    body: "Vacuum, mats and dash wipe-down are ticked off on the job card, with before-and-after photos the customer can see.",
  },
  {
    id: "done",
    side: "left",
    n: "06",
    kicker: "Payment",
    title: "Spotless. Paid. Logged.",
    body: "₹1,499 by UPI, cash, card or onto the customer ledger. The invoice is shared and the wash lands in today's income.",
  },
] as const;

export function Chapters({ onCta }: { onCta: () => void }) {
  return (
    <div className={styles.chapters}>
      <div className={cx(styles.chapter, styles.hero)} data-chapter="hero">
        <p className={styles.eyebrow}>
          <span className={styles.dot} />
          Car wash management software
        </p>
        <h1 className={styles.heroTitle}>
          Every wash,
          <br />
          <em>in flow.</em>
        </h1>
        <p className={styles.heroLead}>
          Follow one car from the bay to the books, and see how WashFlow runs your wash behind the scenes.
        </p>
        <p className={styles.cue}>
          <ArrowDown size={16} aria-hidden="true" /> Scroll to start the wash
        </p>
      </div>

      {STEPS.map((s) => (
        <article key={s.id} className={cx(styles.chapter, styles.step, s.side === "right" && styles.right)} data-chapter={s.id}>
          <p className={styles.kicker}>
            <span>{s.n}</span> {s.kicker}
          </p>
          <h2 className={styles.stepTitle}>{s.title}</h2>
          <p className={styles.stepBody}>{s.body}</p>
        </article>
      ))}

      <div className={cx(styles.chapter, styles.final)} data-chapter="screen">
        <p className={styles.finalText}>
          <span>07</span> The wash you just watched is already on your dashboard.
        </p>
        <div className={styles.finalCtas}>
          <a className={styles.btnPrimary} href="#contact">
            Book a demo <ArrowRight size={16} aria-hidden="true" />
          </a>
          <button type="button" className={styles.btnGhost} onClick={onCta}>
            See every feature
          </button>
        </div>
      </div>
    </div>
  );
}
