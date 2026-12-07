"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { scroll } from "@/lib/store";
import { CHAPTERS, STAGES, interiorProgress, storyTime } from "@/lib/timeline";
import { band, damp, range } from "@/lib/math";
import { useLenis } from "@/components/ui/SmoothScroll";
import { cx } from "@/lib/format";
import { Chapters } from "./Chapters";
import styles from "./Story.module.scss";

const Experience = dynamic(() => import("@/components/three/Experience"), { ssr: false });

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function Story() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [gl, setGl] = useState<"pending" | "yes" | "no">("pending");
  const [ready, setReady] = useState(false);
  const [stageIndex, setStageIndex] = useState(-1);
  const lenis = useLenis();

  useEffect(() => {
    // Decided after mount so server and client markup match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGl(hasWebGL() ? "yes" : "no");
    const onReady = () => setReady(true);
    window.addEventListener("wf:ready", onReady);
    const fallback = window.setTimeout(onReady, 12000);
    return () => {
      window.removeEventListener("wf:ready", onReady);
      window.clearTimeout(fallback);
    };
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const el = section.current;
    const root = stage.current;
    if (!el || !root) return;

    const st = ScrollTrigger.create({
      trigger: el,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        scroll.target = self.progress;
      },
    });
    scroll.target = st.progress;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const chapters = Array.from(root.querySelectorAll<HTMLElement>("[data-chapter]"));
    const rail = root.querySelector<HTMLElement>("[data-rail-fill]");
    const hud = root.querySelector<HTMLElement>("[data-hud]");
    const hudBar = root.querySelector<HTMLElement>("[data-hud-bar]");
    let lastStage = -2;
    // Dev-only: ?p=0.45 freezes the film at a progress value for review.
    const pinned = process.env.NODE_ENV !== "production" ? new URLSearchParams(window.location.search).get("p") : null;

    const tick = (_t: number, deltaMs: number) => {
      const dt = Math.min(deltaMs / 1000, 0.1);
      if (pinned !== null) scroll.target = parseFloat(pinned);
      scroll.raw = reduce || pinned !== null ? scroll.target : damp(scroll.raw, scroll.target, 5.5, dt);
      const raw = scroll.raw;
      scroll.current = storyTime(raw);
      scroll.interior = interiorProgress(raw);
      const p = scroll.current;

      for (const c of chapters) {
        const def = CHAPTERS.find((x) => x.id === c.dataset.chapter)!;
        const vis = band(raw, def.from, def.to, 0.022);
        c.style.opacity = vis.toFixed(3);
        c.style.transform = `translate3d(0, ${((1 - vis) * 26).toFixed(1)}px, 0)`;
        c.style.visibility = vis < 0.01 ? "hidden" : "visible";
      }

      if (rail) rail.style.transform = `scaleX(${range(raw, STAGES[0].at, 1).toFixed(4)})`;
      if (hud) {
        const v = band(p, 0.09, 0.9, 0.02);
        hud.style.opacity = v.toFixed(3);
        hud.style.visibility = v < 0.01 ? "hidden" : "visible";
      }
      if (hudBar) hudBar.style.transform = `scaleX(${range(p, 0.1, 0.8).toFixed(4)})`;

      let si = -1;
      STAGES.forEach((s, i) => {
        if (raw >= s.at - 0.02) si = i;
      });
      if (si !== lastStage) {
        lastStage = si;
        setStageIndex(si);
      }
    };
    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      st.kill();
    };
  }, []);

  const goTo = (at: number) => {
    const el = section.current;
    if (!el) return;
    const y = el.offsetTop + at * (el.offsetHeight - window.innerHeight) + 2;
    if (lenis) lenis.scrollTo(y, { duration: 1.6 });
    else window.scrollTo({ top: y, behavior: "smooth" });
  };

  const current = stageIndex >= 0 ? STAGES[stageIndex] : STAGES[0];

  return (
    <section id="experience" ref={section} className={styles.story} aria-label="The WashFlow wash, told in scroll">
      <div ref={stage} className={styles.stage}>
        <div
          className={styles.canvas}
          role="img"
          aria-label="3D animation: a car drives into a WashFlow wash tunnel, is rinsed, covered in snow foam and air-dried, has its interior vacuumed, then the finished job appears on a laptop dashboard."
        >
          {gl === "yes" && <Experience />}
          <div id="wf-html" className={styles.htmlLayer} />
          {gl === "no" && <div className={styles.noGl}>Your browser can&apos;t show the 3D wash, but everything below still tells the story.</div>}
        </div>

        <div className={styles.scrim} aria-hidden="true" />

        <Chapters
          onCta={() => {
            if (lenis) lenis.scrollTo("#features", { duration: 1.4 });
            else document.getElementById("features")?.scrollIntoView({ behavior: "smooth" });
          }}
        />

        {/* live job card */}
        <aside className={styles.hud} data-hud aria-label="Live job (demo data)">
          <div className={styles.hudTop}>
            <span>JOB #WF-10482</span>
            <span className={styles.demo}>Demo</span>
          </div>
          <p className={styles.hudPlate}>KL 07 CK 4821</p>
          <p className={styles.hudCar}>Coupe · Foam Wash + Interior</p>
          <p className={cx(styles.hudStatus, styles[current.tone])}>
            <i aria-hidden="true" />
            <span aria-live="polite">{current.status}</span>
          </p>
          <div className={styles.hudTrack}>
            <div className={styles.hudBar} data-hud-bar />
          </div>
        </aside>

        {/* progress rail */}
        <nav className={styles.rail} aria-label="Wash stages">
          <div className={styles.railLine}>
            <div className={styles.railFill} data-rail-fill />
          </div>
          <ol>
            {STAGES.map((s, i) => (
              <li key={s.label}>
                <button type="button" onClick={() => goTo(s.at + 0.03)} className={cx(styles.railBtn, i <= stageIndex && styles.railOn)} aria-current={i === stageIndex ? "step" : undefined}>
                  <span className={styles.railNum}>0{i + 1}</span>
                  {s.label}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div className={cx(styles.loader, ready && styles.loaderDone)} aria-hidden={ready}>
          <div className={styles.loaderMark} />
          <p>Preparing the bay</p>
          <div className={styles.loaderBar}>
            <span />
          </div>
        </div>
      </div>
    </section>
  );
}
