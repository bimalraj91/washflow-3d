"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MeshReflectorMaterial } from "@react-three/drei";
import * as THREE from "three";
import { scroll, type Quality } from "@/lib/store";
import { carX, stationActivity, STATION } from "@/lib/timeline";
import { smoothstep } from "@/lib/math";
import { signTexture } from "./textures";

export const COLORS = {
  rinse: "#4fd8ff",
  foam: "#a08cff",
  dry: "#ffd9a8",
  brand: "#4fd8ff",
};

const metal = new THREE.MeshStandardMaterial({ color: "#14171e", metalness: 0.85, roughness: 0.32 });
const darkMetal = new THREE.MeshStandardMaterial({ color: "#0b0d12", metalness: 0.7, roughness: 0.45 });

function Led({ color, active }: { color: string; active: () => number }) {
  // A shared basic material per arch whose brightness tracks activity; HDR
  // values above 1 are what the bloom pass picks up.
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color, toneMapped: false }), [color]);
  const base = useMemo(() => new THREE.Color(color), [color]);
  useFrame(() => {
    mat.color.copy(base).multiplyScalar(1.1 + active() * 4);
  });
  return <primitive object={mat} attach="material" />;
}

type ArchProps = {
  x: number;
  width?: number;
  height?: number;
  color: string;
  sign: { index: string; name: string };
  active: () => number;
  light?: boolean;
};

function Arch({ x, width = 5.6, height = 3.7, color, sign, active, light = true }: ArchProps) {
  const lightRef = useRef<THREE.PointLight>(null);
  const tex = useMemo(() => signTexture(sign.index, sign.name, color), [sign.index, sign.name, color]);
  const hw = width / 2;
  useFrame(() => {
    if (lightRef.current) lightRef.current.intensity = 2 + active() * 14;
  });
  return (
    <group position={[x, 0, 0]}>
      {[1, -1].map((s) => (
        <group key={s} position={[0, 0, s * hw]}>
          <mesh position={[0, height / 2, 0]} material={metal}>
            <boxGeometry args={[0.24, height, 0.24]} />
          </mesh>
          {/* inner LED strip */}
          <mesh position={[0, height / 2, -s * 0.13]}>
            <boxGeometry args={[0.04, height - 0.3, 0.02]} />
            <Led color={color} active={active} />
          </mesh>
          {/* nozzle bar */}
          {Array.from({ length: 7 }, (_, i) => (
            <mesh key={i} position={[0.0, 0.45 + i * 0.4, -s * 0.15]} rotation-x={Math.PI / 2} material={darkMetal}>
              <cylinderGeometry args={[0.025, 0.025, 0.08, 10]} />
            </mesh>
          ))}
          {/* foot plate */}
          <mesh position={[0, 0.02, 0]} material={darkMetal}>
            <boxGeometry args={[0.6, 0.04, 0.6]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, height, 0]} material={metal}>
        <boxGeometry args={[0.28, 0.28, width + 0.24]} />
      </mesh>
      <mesh position={[0, height - 0.15, 0]}>
        <boxGeometry args={[0.04, 0.02, width - 0.4]} />
        <Led color={color} active={active} />
      </mesh>
      {/* sign on top of the beam, facing the camera side */}
      <mesh position={[0, height + 0.42, 0.6]}>
        <planeGeometry args={[2, 0.5]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <mesh position={[0, height + 0.42, 0.59]} material={metal}>
        <boxGeometry args={[2.08, 0.58, 0.02]} />
      </mesh>
      {light && <pointLight ref={lightRef} position={[0, 2.6, 0]} color={color} distance={8} decay={1.6} intensity={2} />}
    </group>
  );
}

function Floor({ quality }: { quality: Quality }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]}>
      <planeGeometry args={[220, 70]} />
      <MeshReflectorMaterial
        blur={[320, 90]}
        resolution={quality === "high" ? 1024 : 384}
        mixBlur={1}
        mixStrength={38}
        roughness={0.9}
        depthScale={1.1}
        minDepthThreshold={0.4}
        maxDepthThreshold={1.4}
        color="#07080c"
        metalness={0.6}
        mirror={0.6}
      />
    </mesh>
  );
}

function LaneMarks() {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color("#4fd8ff").multiplyScalar(0.35), toneMapped: false }), []);
  return (
    <group>
      {/* guide rails the tyres follow */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[0.5, 0.04, s * 1.2]} material={darkMetal}>
          <boxGeometry args={[18.5, 0.08, 0.06]} />
        </mesh>
      ))}
      {/* faint lane lines running out into the dark */}
      {[1, -1].map((s) => (
        <mesh key={`l${s}`} rotation-x={-Math.PI / 2} position={[0, 0.005, s * 3.3]} material={mat}>
          <planeGeometry args={[90, 0.03]} />
        </mesh>
      ))}
      {/* centre drain grate */}
      <mesh rotation-x={-Math.PI / 2} position={[0.5, 0.004, 0]}>
        <planeGeometry args={[18.5, 0.32]} />
        <meshStandardMaterial color="#0d0f14" metalness={0.9} roughness={0.5} />
      </mesh>
    </group>
  );
}

function Ceiling() {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color("#dfe8ff").multiplyScalar(1.6), toneMapped: false }), []);
  return (
    <group>
      {[1.3, -1.3].map((z) => (
        <mesh key={z} position={[0.5, 4.25, z]} material={mat}>
          <boxGeometry args={[18, 0.025, 0.06]} />
        </mesh>
      ))}
      {[1, -1].map((s) => (
        <mesh key={s} position={[0.5, 4.32, s * 2.9]} material={metal}>
          <boxGeometry args={[19, 0.12, 0.12]} />
        </mesh>
      ))}
    </group>
  );
}

function Turntable() {
  const ring = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color("#a08cff"), toneMapped: false }), []);
  const spotA = useRef<THREE.SpotLight>(null);
  const spotB = useRef<THREE.SpotLight>(null);
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(STATION.show, 0.6, 0);
    return o;
  }, []);
  useFrame(() => {
    const p = scroll.current;
    const on = smoothstep(0.72, 0.82, p);
    ring.color.setRGB(0.63, 0.55, 1).multiplyScalar(0.4 + on * 3);
    if (spotA.current) spotA.current.intensity = on * 220;
    if (spotB.current) spotB.current.intensity = on * 120;
  });
  return (
    <group>
      <mesh position={[STATION.show, 0.02, 0]}>
        <cylinderGeometry args={[3.3, 3.3, 0.04, 96]} />
        <meshStandardMaterial color="#0b0d13" metalness={0.6} roughness={0.25} />
      </mesh>
      <mesh position={[STATION.show, 0.045, 0]} rotation-x={-Math.PI / 2} material={ring}>
        <ringGeometry args={[3.24, 3.3, 128]} />
      </mesh>
      <primitive object={target} />
      <spotLight ref={spotA} position={[STATION.show + 1.5, 7, 3]} target={target} angle={0.42} penumbra={0.85} distance={20} decay={1.4} color="#f2f0ff" />
      <spotLight ref={spotB} position={[STATION.show - 3, 5, -3]} target={target} angle={0.5} penumbra={1} distance={18} decay={1.4} color="#9fdcff" />
    </group>
  );
}

export function Tunnel({ quality }: { quality: Quality }) {
  const act = useMemo(() => {
    const at = (s: number) => () => stationActivity(carX(scroll.current), s);
    return {
      gate: () => smoothstep(0.05, 0.16, scroll.current) * (1 - smoothstep(0.24, 0.3, scroll.current)) * 0.6,
      rinse: at(STATION.rinse),
      foam: at(STATION.foam),
      dry: at(STATION.dry),
      exit: () => smoothstep(0.66, 0.74, scroll.current) * (1 - smoothstep(0.8, 0.86, scroll.current)) * 0.6,
    };
  }, []);

  return (
    <group>
      <Floor quality={quality} />
      <LaneMarks />
      <Ceiling />
      <Arch x={STATION.gate} width={6.6} height={4.3} color={COLORS.brand} sign={{ index: "→", name: "WASHFLOW" }} active={act.gate} light={false} />
      <Arch x={STATION.rinse} color={COLORS.rinse} sign={{ index: "01", name: "RINSE" }} active={act.rinse} />
      <Arch x={STATION.foam} color={COLORS.foam} sign={{ index: "02", name: "FOAM" }} active={act.foam} />
      <Arch x={STATION.dry} color={COLORS.dry} sign={{ index: "03", name: "DRY" }} active={act.dry} />
      <Arch x={STATION.exit} width={6.6} height={4.3} color={COLORS.brand} sign={{ index: "✓", name: "SPOTLESS" }} active={act.exit} light={false} />
      <Turntable />
    </group>
  );
}
