import { Car, CreditCard, Users, UserCog, BarChart3, Settings2 } from "lucide-react";
import styles from "./Sections.module.scss";

const FEATURES = [
  { Icon: Car, title: "Wash & job tracking", body: "Check-in by plate, bay and washer assignment, live status from arrival to handover." },
  { Icon: CreditCard, title: "Billing & payments", body: "UPI, card, cash or customer ledger. Invoices shared in a tap, dues tracked automatically." },
  { Icon: Users, title: "Customers & vehicles", body: "Every vehicle's history, visits and preferences, so returning customers feel known." },
  { Icon: UserCog, title: "Staff, attendance & payroll", body: "Shifts, attendance and salary in one place, tied to the jobs your team actually did." },
  { Icon: BarChart3, title: "Reports & analytics", body: "Revenue by service, hour and payment method. Income, expenses and net, without spreadsheets." },
  { Icon: Settings2, title: "Packages & pricing", body: "Services, add-ons and prices set once, applied the same way on every bill." },
];

export function Features() {
  return (
    <section id="features" className={styles.features} aria-labelledby="features-title">
      <div className="container">
        <div className={styles.head}>
          <p className={styles.kicker}>Features</p>
          <h2 id="features-title" className={styles.title}>
            One system, <em>bay to books.</em>
          </h2>
          <p className={styles.lead}>
            Everything you just scrolled through is a screen in WashFlow. Here is what runs underneath it.
          </p>
        </div>
        <ul className={styles.grid}>
          {FEATURES.map(({ Icon, title, body }, i) => (
            <li key={title} className={styles.card}>
              <span className={styles.cardNum}>0{i + 1}</span>
              <span className={styles.icon} aria-hidden="true">
                <Icon size={20} strokeWidth={1.8} />
              </span>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
