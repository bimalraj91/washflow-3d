import { Logo } from "./Nav";
import styles from "./Sections.module.scss";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.footerInner}`}>
        <Logo />
        <p>
          © {year} WashFlow Technologies. Product screens and the vehicle shown use demo data. The 3D scene is
          illustrative. Car model: &ldquo;Car Concept&rdquo; by Eric Chadwick / Darmstadt Graphics Group,{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer license">
            CC BY 4.0
          </a>
          .
        </p>
        <a href="mailto:hello@washflow.app">hello@washflow.app</a>
      </div>
    </footer>
  );
}
