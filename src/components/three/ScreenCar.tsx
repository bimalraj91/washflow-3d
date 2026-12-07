"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { scroll, type Quality } from "@/lib/store";
import { CAR_SCAN, LAPTOP } from "@/lib/timeline";
import { lerp, range, smoothstep } from "@/lib/math";
import { buildCar, useCarGLTF } from "./carModel";
import { shadowTexture } from "./textures";

/** Inspection-bay floor: a soft pool of light with a fading grid. */
function floorTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d")!;
  const pool = g.createRadialGradient(512, 512, 0, 512, 512, 512);
  pool.addColorStop(0, "rgba(40,52,78,1)");
  pool.addColorStop(0.45, "rgba(18,24,38,1)");
  pool.addColorStop(1, "rgba(6,8,13,1)");
  g.fillStyle = pool;
  g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = "rgba(120,200,255,0.16)";
  g.lineWidth = 2;
  for (let i = 0; i <= 1024; i += 64) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 1024);
    g.moveTo(0, i);
    g.lineTo(1024, i);
    g.stroke();
  }
  // Fade the grid out toward the rim.
  const fade = g.createRadialGradient(512, 512, 180, 512, 512, 512);
  fade.addColorStop(0, "rgba(6,8,13,0)");
  fade.addColorStop(1, "rgba(6,8,13,1)");
  g.fillStyle = fade;
  g.fillRect(0, 0, 1024, 1024);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

type Props = {
  quality: Quality;
  /** Plane centre and size in the lid's local space. */
  position: [number, number, number];
  size: [number, number];
};

/**
 * The same car, rendered live into a texture that sits behind the
 * dashboard's hero card. It scans in while the showroom car scans out.
 */
export function ScreenCar({ quality, position, size }: Props) {
  const gltf = useCarGLTF();
  const gl = useThree((s) => s.gl);
  const main = useThree((s) => s.scene);
  const plane = useRef<THREE.Mesh>(null);

  const car = useMemo(() => buildCar(gltf, "screen"), [gltf]);

  const stage = useMemo(() => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#06080d");

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(9, 96),
      new THREE.MeshBasicMaterial({ map: floorTexture() }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.7, 2.75),
      new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.95 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.005;

    const turn = new THREE.Group();
    turn.add(car.root, shadow);
    scene.add(turn);

    scene.add(new THREE.HemisphereLight("#9fb4ff", "#000000", 0.6));
    const key = new THREE.DirectionalLight("#f2f4ff", 2.2);
    key.position.set(4, 7, 5);
    const rim = new THREE.DirectionalLight("#4fd8ff", 1.6);
    rim.position.set(-6, 3, -4);
    scene.add(key, rim);

    const camera = new THREE.PerspectiveCamera(22, size[0] / size[1], 0.1, 60);
    camera.position.set(4.9, 2.55, 7.6);
    camera.lookAt(0, 0.45, 0);

    const k = quality === "high" ? 1.9 : 1.15;
    const rt = new THREE.WebGLRenderTarget(Math.round(608 * k), Math.round(368 * k), {
      type: THREE.HalfFloatType,
      samples: quality === "high" ? 4 : 0,
    });
    const material = new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: false, transparent: true, opacity: 0 });
    return { scene, camera, rt, material, turn };
  }, [car, quality, size]);

  useEffect(() => () => stage.rt.dispose(), [stage]);

  useFrame((state) => {
    const p = scroll.current;
    const m = plane.current;
    if (!m) return;
    const on = p > LAPTOP.boot[0] - 0.005;
    m.visible = on;
    if (!on) return;

    stage.material.opacity = smoothstep(LAPTOP.boot[0], LAPTOP.boot[0] + 0.02, p);

    // Scan in from the top, in step with the showroom car scanning out.
    const s = range(p, CAR_SCAN.in[0], CAR_SCAN.in[1]);
    car.scan.uScanY.value = s >= 1 ? -99 : lerp(1.5, -0.08, s);
    car.scan.uScanGlow.value = smoothstep(0, 0.06, s) * (1 - smoothstep(0.9, 1, s));

    // Turns into a front three-quarter as you scroll in, then sways gently
    // so it reads as a live render rather than a still.
    stage.turn.rotation.y = -0.32 + (1 - p) * 3.2 + Math.sin(state.clock.elapsedTime * 0.3) * 0.18;

    stage.scene.environment = main.environment;
    const prev = gl.getRenderTarget();
    gl.setRenderTarget(stage.rt);
    gl.render(stage.scene, stage.camera);
    gl.setRenderTarget(prev);
  });

  return (
    <mesh ref={plane} position={position} material={stage.material} visible={false}>
      <planeGeometry args={size} />
    </mesh>
  );
}
