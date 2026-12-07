import type { CSSProperties } from "react";
import { formatINR, cx } from "@/lib/format";
import { DASH, HERO, heroMask } from "./layout";
import styles from "./Dashboard.module.scss";

const NAV = ["Overview", "Wash jobs", "Customers", "Billing", "Staff", "Reports", "Settings"];

const KPIS = [
  { label: "Revenue today", value: formatINR(84650), note: "+12.4% vs last Sat" },
  { label: "Washes", value: "126", note: "18 in the last hour" },
  { label: "Average ticket", value: formatINR(672), note: "Ceramic foam leads" },
  { label: "Pending dues", value: formatINR(12400), note: "7 customers" },
];

const BAYS = [
  { bay: "Bay 01", plate: "KL 07 CK 4821", car: "Coupe", service: "Foam Wash + Interior", status: "Completed · Paid", tone: "done", amount: 1499, fresh: true },
  { bay: "Bay 02", plate: "KL 01 BX 2290", car: "Sedan", service: "Express Exterior", status: "Foam", tone: "progress", amount: 499 },
  { bay: "Bay 03", plate: "KL 39 F 7764", car: "Hatchback", service: "Interior Detail", status: "Waiting", tone: "waiting", amount: 1199 },
  { bay: "Bay 04", plate: "KL 07 DA 1185", car: "SUV · Fleet", service: "Fleet Wash", status: "Checked in", tone: "new", amount: 899 },
];

const STEPS = ["Rinse", "Foam", "Dry", "Interior", "QC"];

// Hourly revenue, ₹ thousands (demo data)
const HOURS = [2.1, 3.4, 4.8, 6.2, 7.9, 6.4, 5.1, 6.8, 8.6, 9.4, 8.1, 7.2];

const mask = heroMask();
const maskStyle: CSSProperties = {
  WebkitMaskImage: mask,
  maskImage: mask,
  WebkitMaskSize: `${DASH.w}px ${DASH.h}px`,
  maskSize: `${DASH.w}px ${DASH.h}px`,
  WebkitMaskRepeat: "no-repeat",
  maskRepeat: "no-repeat",
};

export function Dashboard() {
  const max = Math.max(...HOURS);
  const pts = HOURS.map((v, i) => [(i / (HOURS.length - 1)) * 560, 132 - (v / max) * 116] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L560,140 L0,140 Z`;

  return (
    <div className={styles.frame}>
      <div className={styles.app} style={maskStyle}>
        <aside className={styles.side}>
          <div className={styles.brand}>
            <span className={styles.mark} />
            WashFlow
          </div>
          <nav className={styles.nav}>
            {NAV.map((n, i) => (
              <span key={n} className={cx(styles.navItem, i === 0 && styles.navActive)}>
                <i />
                {n}
              </span>
            ))}
          </nav>
          <div className={styles.loc}>
            <span>Location</span>
            <b>Kochi · Edappally</b>
          </div>
        </aside>

        <main className={styles.main}>
          <header className={styles.top}>
            <div>
              <p className={styles.hello}>Overview</p>
              <h3 className={styles.h}>Today at your wash</h3>
            </div>
            <div className={styles.actions}>
              <span className={styles.search}>Search plate, customer…</span>
              <span className={styles.btn}>+ New job</span>
              <span className={styles.demo}>Demo data</span>
            </div>
          </header>

          <section className={styles.heroRow}>
            {/* the hero card itself is the window in the mask, see .hero */}
            <div />
            <div className={styles.kpis}>
              {KPIS.map((k) => (
                <div key={k.label} className={styles.kpi}>
                  <span>{k.label}</span>
                  <b>{k.value}</b>
                  <em>{k.note}</em>
                </div>
              ))}
            </div>
          </section>

          <section className={styles.grid}>
            <div className={styles.card}>
              <div className={styles.cardHead}>
                <b>Live bays</b>
                <span>4 active</span>
              </div>
              <ul className={styles.bays}>
                {BAYS.map((b) => (
                  <li key={b.bay} className={cx(styles.bayRow, b.fresh && styles.fresh)}>
                    <span className={styles.plate}>{b.plate}</span>
                    <span className={styles.car}>
                      {b.bay} · {b.car}
                      <small>{b.service}</small>
                    </span>
                    <span className={cx(styles.chip, styles[b.tone])}>{b.status}</span>
                    <span className={styles.amt}>{formatINR(b.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className={styles.card}>
              <div className={styles.cardHead}>
                <b>Revenue by hour</b>
                <span>₹ thousands</span>
              </div>
              <svg viewBox="0 0 560 140" className={styles.chart} preserveAspectRatio="none">
                <defs>
                  <linearGradient id="wf-area" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor="#4fd8ff" stopOpacity="0.35" />
                    <stop offset="1" stopColor="#4fd8ff" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {[35, 70, 105].map((y) => (
                  <line key={y} x1="0" x2="560" y1={y} y2={y} stroke="rgba(255,255,255,0.06)" />
                ))}
                <path d={area} fill="url(#wf-area)" />
                <path d={line} fill="none" stroke="#4fd8ff" strokeWidth="2.5" />
              </svg>
              <div className={styles.split}>
                <div>
                  <span>UPI</span>
                  <b>58%</b>
                </div>
                <div>
                  <span>Card</span>
                  <b>24%</b>
                </div>
                <div>
                  <span>Cash</span>
                  <b>18%</b>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>

      {/* Hero vehicle card: chrome only; the car is rendered live behind it. */}
      <div className={styles.hero} style={{ left: HERO.x, top: HERO.y, width: HERO.w, height: HERO.h, borderRadius: HERO.r }}>
        <div className={styles.heroTop}>
          <div>
            <p className={styles.heroLabel}>Bay 01 · Just finished</p>
            <div className={styles.heroId}>
              <span className={styles.plate}>KL 07 CK 4821</span>
              <span>Coupe · Arjun Menon</span>
            </div>
          </div>
          <div className={styles.heroTags}>
            <span className={styles.live}>
              <i />
              Live 3D
            </span>
            <span className={cx(styles.chip, styles.done)}>Completed · Paid</span>
          </div>
        </div>

        <div className={styles.heroBottom}>
          <ol className={styles.steps}>
            {STEPS.map((s) => (
              <li key={s}>
                <span className={styles.stepTick}>✓</span>
                {s}
              </li>
            ))}
          </ol>
          <div className={styles.paid}>
            <b>{formatINR(1499)}</b>
            <span>UPI · invoice sent</span>
          </div>
        </div>
      </div>
    </div>
  );
}
