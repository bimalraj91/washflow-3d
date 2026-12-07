"use client";

import { useMemo } from "react";
import { scroll, type Quality } from "@/lib/store";
import { carX, stationActivity, STATION } from "@/lib/timeline";
import { Spray, jitter, type Emitter } from "./Spray";
import { WaterFans, type Fan } from "./WaterFans";

const side = (rand: () => number) => (rand() < 0.5 ? 1 : -1);

/** Water, foam and air for the three gantries. */
export function Stations({ quality }: { quality: Quality }) {
  const q = quality === "high" ? 1 : 0.45;

  const e = useMemo(() => {
    const R = STATION.rinse;
    const F = STATION.foam;
    const D = STATION.dry;

    // Discrete nozzles, each throwing a flat fan, read as sheets of water
    // rather than a cloud of dots.
    const fan = (rand: () => number, base: [number, number, number], wide: [number, number, number], width: number) => {
      const t = (rand() - 0.5) * width;
      const v: [number, number, number] = [base[0] + wide[0] * t, base[1] + wide[1] * t, base[2] + wide[2] * t];
      return jitter(rand, v, 0.06);
    };
    const sideNozzles = Array.from({ length: 7 }, (_, i) => 0.45 + i * 0.4);
    const topNozzles = Array.from({ length: 8 }, (_, i) => -2.1 + i * 0.6);

    const rinse: Emitter = (rand) => {
      if (rand() < 0.62) {
        const s = side(rand);
        const y = sideNozzles[Math.floor(rand() * sideNozzles.length)];
        return { origin: [R, y, s * 2.62], dir: fan(rand, [0, -0.12, -s], [0, 1, 0], 0.9) };
      }
      const z = topNozzles[Math.floor(rand() * topNozzles.length)];
      return { origin: [R, 3.5, z], dir: fan(rand, [0, -1, 0], [0, 0, 1], 0.7) };
    };

    const mist: Emitter = (rand) => ({
      origin: [R + (rand() - 0.5) * 3.2, 0.2 + rand() * 2.8, (rand() - 0.5) * 4.6],
      dir: jitter(rand, [0, 1, 0], 2),
    });

    const foam: Emitter = (rand) => {
      if (rand() < 0.6) {
        const z = topNozzles[Math.floor(rand() * topNozzles.length)] * 0.8;
        return { origin: [F + (rand() - 0.5) * 0.12, 3.45, z + (rand() - 0.5) * 0.25], dir: jitter(rand, [0, -1, 0], 0.12) };
      }
      const s = side(rand);
      const y = sideNozzles[Math.floor(rand() * 5) + 1];
      return { origin: [F, y, s * 2.6], dir: fan(rand, [0, 0.1, -s], [0, 1, 0], 0.7) };
    };

    const foamMist: Emitter = (rand) => ({
      origin: [F + (rand() - 0.5) * 3, 0.3 + rand() * 2.6, (rand() - 0.5) * 4.4],
      dir: jitter(rand, [0, 1, 0], 2),
    });

    const air: Emitter = (rand) => {
      if (rand() < 0.5) {
        return { origin: [D + (rand() - 0.5) * 0.4, 3.35, (rand() - 0.5) * 2.6], dir: jitter(rand, [-0.35, -1, 0], 0.25) };
      }
      const s = side(rand);
      return { origin: [D + (rand() - 0.5) * 0.3, 0.4 + rand() * 1.8, s * 2.6], dir: jitter(rand, [-0.3, 0, -s], 0.25) };
    };

    const fling: Emitter = (rand) => ({
      origin: [D - 0.6 - rand() * 1.2, 0.8 + rand() * 0.7, (rand() - 0.5) * 1.9],
      dir: jitter(rand, [-1, 0.45, 0], 0.9),
    });

    return { rinse, mist, foam, foamMist, air, fling };
  }, []);

  const act = useMemo(() => {
    const at = (s: number) => () => stationActivity(carX(scroll.current), s);
    return { rinse: at(STATION.rinse), foam: at(STATION.foam), dry: at(STATION.dry) };
  }, []);

  // Sheet geometry: local +y is the jet direction, local x the fan width.
  const rinseFans = useMemo(() => {
    const R = STATION.rinse;
    const out: Fan[] = [];
    for (const s of [1, -1]) {
      for (let i = 0; i < 7; i++) {
        // Point the jet across the lane (−s·z) with the fan spread vertically.
        out.push({ position: [R, 0.45 + i * 0.4, s * 2.6], dir: [0, -0.12, -s], width: [0, 1, 0], length: 1.9, spread: 0.55 });
      }
    }
    for (let i = 0; i < 8; i++) {
      out.push({ position: [R, 3.45, -2.1 + i * 0.6], dir: [0, -1, 0], width: [0, 0, 1], length: 2.2, spread: 0.6 });
    }
    return out;
  }, []);

  return (
    <group>
      {/* 01 high-pressure rinse */}
      <WaterFans fans={rinseFans} color="#bfefff" intensity={act.rinse} />
      <Spray count={Math.round(9000 * q)} emit={e.rinse} colors={["#dff8ff", "#aeeaff", "#ffffff"]} size={14} speed={7} life={0.27} seed={11} intensity={() => act.rinse() * 1.3} />
      <Spray count={Math.round(220 * q)} emit={e.mist} colors={["#0f3946", "#0c2c3a"]} size={950} speed={0.18} life={4} gravity={0} softness={0} seed={12} intensity={() => act.rinse() * 0.7} />

      {/* 02 tri-colour snow foam */}
      <Spray count={Math.round(3600 * q)} emit={e.foam} colors={["#ffffff", "#e2dbff", "#bba9ff", "#b4efff", "#ffd6f0"]} size={44} speed={1.6} life={0.75} gravity={6} splash={2.5} seed={21} intensity={() => act.foam() * 0.85} />
      <Spray count={Math.round(200 * q)} emit={e.foamMist} colors={["#2a2050", "#1d2146"]} size={900} speed={0.15} life={4} gravity={0} softness={0} seed={22} intensity={() => act.foam() * 0.6} />

      {/* 03 air knives + flung droplets */}
      <Spray count={Math.round(2600 * q)} emit={e.air} colors={["#ffffff", "#fff0da"]} size={8} speed={9} life={0.26} gravity={0} seed={31} intensity={() => act.dry() * 0.55} />
      <Spray count={Math.round(900 * q)} emit={e.fling} colors={["#ffffff", "#efeaff"]} size={22} speed={3.2} life={0.6} gravity={9} seed={32} intensity={() => act.dry() * 0.8} />
    </group>
  );
}
