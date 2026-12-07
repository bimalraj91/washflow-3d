import styles from "./Sections.module.scss";

export function Logo() {
  return (
    <span className={styles.logo}>
      <span className={styles.logoMark} aria-hidden="true" />
      WashFlow
    </span>
  );
}

export function Nav() {
  return (
    <header className={styles.nav}>
      <a href="#experience" aria-label="WashFlow, back to the start">
        <Logo />
      </a>
      <nav aria-label="Primary" className={styles.navLinks}>
        <a href="#experience">The wash</a>
        <a href="#features">Features</a>
        <a href="#contact">Contact</a>
      </nav>
      <a href="#contact" className={styles.navCta}>
        Book a demo
      </a>
    </header>
  );
}
