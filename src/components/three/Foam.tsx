"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { scroll, type Quality } from "@/lib/store";
import { carX, STATION } from "@/lib/timeline";
import { mulberry32, smoothstep } from "@/lib/math";

const NOISE = /* glsl */ `
  float fHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float fNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(fHash(i), fHash(i + vec3(1, 0, 0)), f.x), mix(fHash(i + vec3(0, 1, 0)), fHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(fHash(i + vec3(0, 0, 1)), fHash(i + vec3(1, 0, 1)), f.x), mix(fHash(i + vec3(0, 1, 1)), fHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  float fFbm(vec3 p) {
    return 0.5 * fNoise(p * 6.0) + 0.3 * fNoise(p * 15.0) + 0.2 * fNoise(p * 38.0);
  }
  uniform float uCarX;
  uniform float uFoamX;
  uniform float uDryX;
`;

/**
 * Foam shell: the car's own skin, pushed out along its normals by a lumpy
 * noise field and revealed front-to-back as each point passes the foam arch,
 * then stripped off the same way at the dryer. A bump term from the same
 * noise gives it a soft, curdled surface.
 */
function useShellMaterial() {
  return useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.88, metalness: 0, envMapIntensity: 0.7 });
    const uniforms = { uCarX: { value: 0 }, uFoamX: { value: STATION.foam }, uDryX: { value: STATION.dry } };
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${NOISE}\nvarying float vAmt;\nvarying vec3 vCp;`)
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `#include <begin_vertex>
          float n = fFbm(position);
          float wx = position.x + uCarX;
          float on = smoothstep(uFoamX - 0.5, uFoamX + 0.8, wx - n * 0.6);
          float off = smoothstep(uDryX - 0.5, uDryX + 0.7, wx - n * 0.7);
          float amt = on * (1.0 - off) * smoothstep(-0.6, -0.2, normal.y) * step(0.3, position.y);
          transformed += normal * amt * (0.025 + 0.085 * n);
          transformed.y -= amt * (1.0 - abs(normal.y)) * 0.015;
          vAmt = amt;
          vCp = position;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${NOISE}\nvarying float vAmt;\nvarying vec3 vCp;`)
        .replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
          float hf = fFbm(vCp * 1.6);
          if (vAmt < 0.12 + hf * 0.45) discard;
          float band = fNoise(vCp * 2.2);
          vec3 tint = mix(vec3(0.88, 0.85, 1.0), vec3(0.84, 0.97, 1.0), step(0.5, band));
          diffuseColor.rgb *= mix(vec3(1.0), tint, 0.4 * smoothstep(0.35, 0.75, band)) * (0.8 + 0.28 * hf);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          /* glsl */ `#include <normal_fragment_maps>
          {
            vec3 sx = dFdx(-vViewPosition);
            vec3 sy = dFdy(-vViewPosition);
            vec3 r1 = cross(sy, normal);
            vec3 r2 = cross(normal, sx);
            float det = dot(sx, r1);
            float h = fFbm(vCp * 1.6) * 0.05;
            vec2 dh = vec2(dFdx(h), dFdy(h));
            normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
          }`,
        );
    };
    m.userData.uniforms = uniforms;
    return m;
  }, []);
}

const TINTS = ["#ffffff", "#f1eeff", "#e8f8ff"].map((c) => new THREE.Color(c));

type FoamPoint = { p: THREE.Vector3; n: THREE.Vector3; s: number };

/** Area-weighted points on the upward and side-facing skin (not the underside). */
function sampleSkin(geo: THREE.BufferGeometry, count: number, rand: () => number) {
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const idx = geo.getIndex()!;
  const tri = new THREE.Triangle();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const load = (i: number) => {
    a.fromBufferAttribute(pos, idx.getX(i));
    b.fromBufferAttribute(pos, idx.getX(i + 1));
    c.fromBufferAttribute(pos, idx.getX(i + 2));
    tri.set(a, b, c);
    tri.getNormal(nrm);
  };
  const cdf = new Float32Array(idx.count / 3);
  let total = 0;
  for (let i = 0; i < idx.count; i += 3) {
    load(i);
    const w = nrm.y < -0.35 || a.y < 0.3 ? 0 : tri.getArea() * (0.55 + 0.45 * Math.max(0, nrm.y));
    total += w;
    cdf[i / 3] = total;
  }
  const out: FoamPoint[] = [];
  for (let k = 0; k < count; k++) {
    const r = rand() * total;
    let lo = 0;
    let hi = cdf.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    load(lo * 3);
    let u = rand();
    let v = rand();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const p = a.clone().addScaledVector(b.clone().sub(a), u).addScaledVector(c.clone().sub(a), v);
    out.push({ p, n: nrm.clone(), s: 0.03 + rand() * rand() * 0.065 });
  }
  return out;
}

export function Foam({ shell, quality }: { shell: THREE.BufferGeometry; quality: Quality }) {
  const shellMat = useShellMaterial();
  const group = useRef<THREE.Group>(null);
  const blobs = useRef<THREE.InstancedMesh>(null);
  const count = quality === "high" ? 1800 : 800;

  // A sprinkle of clumps on top of the shell so the silhouette isn't smooth.
  const data = useMemo(() => {
    const rand = mulberry32(7);
    return sampleSkin(shell, count, rand)
      .filter((pt) => pt.n.y > 0.25)
      .map((pt) => ({
        ...pt,
        s: pt.s * 0.75,
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, rand() * 6)),
        squash: 0.5 + rand() * 0.3,
        jitter: rand(),
      }));
  }, [shell, count]);

  const blobGeo = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const blobMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, envMapIntensity: 0.7 }), []);

  useLayoutEffect(() => {
    const m = blobs.current;
    if (!m) return;
    data.forEach((_, i) => m.setColorAt(i, TINTS[i % TINTS.length]));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [data]);

  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), s: new THREE.Vector3() }), []);

  useFrame(() => {
    const x = carX(scroll.current);
    const near = x > STATION.foam - 4 && x < STATION.dry + 4;
    if (group.current) group.current.visible = near;
    if (!near) return;
    (shellMat.userData.uniforms as { uCarX: { value: number } }).uCarX.value = x;

    const m = blobs.current;
    if (!m) return;
    for (let i = 0; i < data.length; i++) {
      const d = data[i];
      const wx = x + d.p.x;
      const on = smoothstep(STATION.foam - 0.2 + d.jitter * 0.4, STATION.foam + 1.0 + d.jitter * 0.6, wx);
      const off = smoothstep(STATION.dry - 0.5 + d.jitter * 0.5, STATION.dry + 0.4 + d.jitter * 0.6, wx);
      const r = d.s * on * (1 - off);
      tmp.p.copy(d.n).multiplyScalar(0.05 * on * (1 - off) + r * 0.3).add(d.p);
      tmp.s.set(r, r * d.squash, r);
      tmp.m.compose(tmp.p, d.q, tmp.s);
      m.setMatrixAt(i, tmp.m);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <group ref={group} visible={false}>
      <mesh geometry={shell} material={shellMat} />
      <instancedMesh ref={blobs} args={[blobGeo, blobMat, data.length]} frustumCulled={false} />
    </group>
  );
}
