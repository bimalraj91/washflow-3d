"use client";

import { Suspense, useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import type { Quality } from "@/lib/store";
import { Scene } from "./Scene";

function pickQuality(): Quality {
  const small = window.innerWidth < 820;
  const cores = navigator.hardwareConcurrency || 8;
  return small || cores <= 4 ? "low" : "high";
}

/** WebGL canvas for the story. Loaded client-only. */
export default function Experience() {
  const [quality] = useState<Quality>(pickQuality);
  const [active, setActive] = useState(true);

  // Stop rendering entirely once the story has scrolled out of view.
  useEffect(() => {
    const el = document.getElementById("experience");
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Canvas
      dpr={[1, quality === "high" ? 1.75 : 1.3]}
      frameloop={active ? "always" : "never"}
      gl={{ antialias: false, powerPreference: "high-performance", alpha: false, stencil: false }}
      camera={{ fov: 36, near: 0.1, far: 140, position: [-5.6, 1.05, 1.9] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NoToneMapping; // the composer tone-maps
      }}
    >
      <color attach="background" args={["#05060a"]} />
      <fog attach="fog" args={["#05060a", 16, 52]} />
      <Suspense fallback={null}>
        <Scene quality={quality} />
      </Suspense>
    </Canvas>
  );
}
