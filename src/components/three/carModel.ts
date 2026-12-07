"use client";

import { useLoader, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { STATION } from "@/lib/timeline";
import { plateTexture } from "./textures";

/**
 * "Car Concept" by Eric Chadwick / Darmstadt Graphics Group (CC-BY 4.0), from
 * the Khronos glTF sample assets. Re-packed with meshopt geometry and the
 * original KTX2 textures; both decoders are served from /public, no CDN.
 */
export const CAR_URL = "/models/car.glb";

/** Source model is 4.36 m long, faces +z, centred 0.238 m forward of origin. */
export const CAR_SCALE = 1.08;
const CENTER_Z = 0.238;
export const WHEEL_R = 0.38 * CAR_SCALE;

export const PAINT = new THREE.Color("#1b3274");
export const PAINT_WET = new THREE.Color("#0f1d48");

let ktx2: KTX2Loader | null = null;
function ktx2For(gl: THREE.WebGLRenderer) {
  if (!ktx2) ktx2 = new KTX2Loader().setTranscoderPath("/basis/").detectSupport(gl);
  return ktx2;
}

export function useCarGLTF(): GLTF {
  const gl = useThree((s) => s.gl);
  return useLoader(GLTFLoader, CAR_URL, (loader) => {
    loader.setKTX2Loader(ktx2For(gl));
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
}

// ---------------------------------------------------------------------------
// Shader patches
// ---------------------------------------------------------------------------

export type ScanUniforms = { uScanY: { value: number }; uScanGlow: { value: number } };
export type DirtUniforms = {
  uDirt: { value: number };
  uCarX: { value: number };
  uRinseX: { value: number };
  uCarInv: { value: THREE.Matrix4 };
  /** Cabin dust amount (0 = spotless). */
  uCabinDirt: { value: number };
  /** Car-space x of the vacuum's clean front; everything ahead of it is clean. */
  uVacX: { value: number };
};

const DIRT_GLSL = /* glsl */ `
  uniform float uDirt;
  uniform float uCarX;
  uniform float uRinseX;
  uniform float uCabinDirt;
  uniform float uVacX;
  varying vec3 vCarPos;
  varying vec3 vCarNrm;
  float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float dNoise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(dHash(i), dHash(i + vec3(1,0,0)), f.x), mix(dHash(i + vec3(0,1,0)), dHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(dHash(i + vec3(0,0,1)), dHash(i + vec3(1,0,1)), f.x), mix(dHash(i + vec3(0,1,1)), dHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float dirtMask() {
    float n = 0.5 * dNoise(vCarPos * 4.0) + 0.3 * dNoise(vCarPos * 13.0) + 0.2 * dNoise(vCarPos * 40.0);
    // An even film of road dust, heavier and streakier low down and on the
    // flanks. Each point rinses clean as it passes under the rinse arch.
    float low = smoothstep(0.85, 0.25, vCarPos.y);
    float flank = 1.0 - abs(vCarNrm.y) * 0.35;
    float rinsed = smoothstep(uRinseX - 0.4, uRinseX + 0.9, vCarPos.x + uCarX - n * 0.5);
    return clamp(0.26 + (n - 0.5) * 0.7 + low * 0.46, 0.0, 1.0) * flank * uDirt * (1.0 - rinsed * 0.94) * DIRT_AMT;
  }
  float cabinMask() {
    float n = 0.5 * dNoise(vCarPos * 6.0) + 0.3 * dNoise(vCarPos * 19.0) + 0.2 * dNoise(vCarPos * 47.0);
    // Fine dust everywhere, heavier on the floor, plus crumbs and grit on
    // anything facing up (cushions, mats). Cleared front-to-back by the
    // vacuum's sweep.
    float up = smoothstep(0.35, 0.85, vCarNrm.y);
    float floorish = smoothstep(0.5, 0.18, vCarPos.y);
    float film = clamp(0.32 + (n - 0.5) * 0.7 + floorish * 0.4, 0.0, 1.0) * 0.8;
    float crumbs = step(0.968, dHash(floor(vCarPos * 70.0))) * up * 0.7;
    float cleaned = smoothstep(uVacX - 0.1, uVacX + 0.1, vCarPos.x + (n - 0.5) * 0.3);
    return clamp(film + crumbs, 0.0, 1.0) * uCabinDirt * (1.0 - cleaned) * DIRT_AMT;
  }
`;

type DirtKind = "exterior" | "cabin";
type PatchOpts = { scan: ScanUniforms; scanDir: 1 | -1; dirt?: DirtUniforms; kind?: DirtKind; dirtAmt?: number };

/**
 * One patch for every car material:
 *  - scan: a horizontal plane that hides the car above (dir +1) or below
 *    (dir −1) it, with a glowing pixelated edge. Used to "beam" the car from
 *    the showroom into the laptop screen.
 *  - exterior dirt: dust film in car space that rinses off per pixel at the
 *    rinse arch.
 *  - cabin dirt: dust and crumbs on the interior, cleared by the vacuum.
 */
function patch(m: THREE.MeshStandardMaterial, o: PatchOpts) {
  const dirty = !!(o.dirt && o.kind);
  const amt = dirty ? (o.dirtAmt ?? 1) : 0;
  const cabin = o.kind === "cabin";
  const key = `wf-car:${o.scanDir}:${dirty ? o.kind : "clean"}:${amt}`;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, o.scan);
    if (dirty) Object.assign(shader.uniforms, o.dirt);

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vScanW;\n${dirty ? "uniform mat4 uCarInv;\nvarying vec3 vCarPos;\nvarying vec3 vCarNrm;" : ""}`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vScanW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        ${dirty ? "vCarPos = (uCarInv * vec4(vScanW, 1.0)).xyz;\nvCarNrm = normalize(mat3(uCarInv) * mat3(modelMatrix) * objectNormal);" : ""}`,
      );

    let fs = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        #define SCAN_DIR ${o.scanDir.toFixed(1)}
        #define DIRT_AMT ${amt.toFixed(2)}
        varying vec3 vScanW;
        uniform float uScanY;
        uniform float uScanGlow;
        float sHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        ${dirty ? DIRT_GLSL : ""}`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        /* glsl */ `#include <clipping_planes_fragment>
        float sJit = (sHash(floor(vScanW.xz * 34.0)) - 0.5) * 0.014;
        float sD = (vScanW.y - uScanY + sJit) * SCAN_DIR;
        if (sD > 0.0) discard;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        {
          // Flat (horizontal) panels would flood with glow as the plane
          // crosses them; keep the bright line on the upright surfaces.
          vec3 fn = normalize(cross(dFdx(vScanW), dFdy(vScanW)));
          float upright = 1.0 - 0.95 * abs(fn.y);
          float edge = (1.0 - smoothstep(0.0, 0.03, -sD)) * upright;
          float lines = step(0.9, fract(vScanW.y * 60.0)) * (1.0 - smoothstep(0.0, 0.12, -sD));
          totalEmissiveRadiance += vec3(0.3, 0.84, 1.0) * (edge * 6.0 + lines * 0.4 * upright) * uScanGlow;
        }`,
      );

    if (dirty) {
      const dust = cabin ? "vec3(0.42, 0.4, 0.36)" : "vec3(0.25, 0.22, 0.18)";
      fs = fs
        .replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
          float dm = ${cabin ? "cabinMask()" : "dirtMask()"};
          diffuseColor.rgb = mix(diffuseColor.rgb, ${dust}, dm);
          diffuseColor.a = max(diffuseColor.a, dm * 0.9);`,
        )
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.92, dm);")
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.0, dm);");
    }
    shader.fragmentShader = fs;
  };
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

const PAINT_NAME = "Paint 1 Carmine";
const ACCENT_NAME = "Paint 2 Carmine";
const EXTERIOR = new Set([PAINT_NAME, ACCENT_NAME, "Glass", "Headlight", "Brakelight", "Signallight", "Mirror"]);
const DIRTY: Record<string, number> = { [PAINT_NAME]: 1, [ACCENT_NAME]: 1, Glass: 0.55, Rim1: 0.75, Rim2: 0.75, Tireside: 0.5 };
const CABIN: Record<string, number> = { "Interior 1": 1, "Interior 2": 1, "Interior 3 Carmine": 0.9, Floormat: 1, Dashboard: 0.8, "Panel Sides": 0.8 };
/** The driver's door on the camera side (India drives on the left, so the right-hand door). */
const DOOR_NODE = "BodyDoorRColor1";

export type CarMats = {
  paint: THREE.MeshPhysicalMaterial;
  accent: THREE.MeshPhysicalMaterial;
  head: THREE.MeshStandardMaterial;
  brake: THREE.MeshStandardMaterial;
};

export type BuiltCar = {
  /** Car space: faces +x, wheels on y = 0, centred on the origin. */
  root: THREE.Group;
  scan: ScanUniforms;
  dirt: DirtUniforms | null;
  mats: CarMats;
  spin: (angle: number) => void;
  /** Opens the driver's door by `angle` radians about its front hinge. */
  door: (angle: number) => void;
  /** Exterior skin merged into one geometry in car space (foam carrier). */
  shell: THREE.BufferGeometry | null;
};

function makeGlass() {
  return new THREE.MeshPhysicalMaterial({
    name: "Glass",
    color: "#0a0e15",
    metalness: 0,
    roughness: 0.03,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.8,
  });
}

let plate: THREE.Texture | null = null;

export function buildCar(gltf: GLTF, mode: "main" | "screen"): BuiltCar {
  const model = gltf.scene.clone(true);
  const root = new THREE.Group();
  root.rotation.y = Math.PI / 2; // +z (model front) → +x (tunnel direction)
  root.scale.setScalar(CAR_SCALE);
  root.position.x = -CENTER_Z * CAR_SCALE;
  root.add(model);

  const scan: ScanUniforms = { uScanY: { value: 99 }, uScanGlow: { value: 0 } };
  const dirt: DirtUniforms | null =
    mode === "main"
      ? {
          uDirt: { value: 1 },
          uCarX: { value: 0 },
          uRinseX: { value: STATION.rinse },
          uCarInv: { value: new THREE.Matrix4() },
          uCabinDirt: { value: 1 },
          uVacX: { value: 9 },
        }
      : null;
  const scanDir = mode === "main" ? 1 : -1;
  const glass = makeGlass();
  const cache = new Map<THREE.Material, THREE.Material>();
  const found: Partial<CarMats> = {};

  const remap = (orig: THREE.Material) => {
    const hit = cache.get(orig);
    if (hit) return hit;
    const name = orig.name;
    const m = (name === "Glass" ? glass : orig.clone()) as THREE.MeshStandardMaterial;

    if (name === PAINT_NAME) {
      const p = m as THREE.MeshPhysicalMaterial;
      p.color.copy(PAINT);
      p.metalness = 0.92;
      p.roughness = 0.22;
      p.clearcoat = 1;
      p.clearcoatRoughness = 0.03;
      p.envMapIntensity = 1.9;
      found.paint = p;
    } else if (name === ACCENT_NAME) {
      const p = m as THREE.MeshPhysicalMaterial;
      p.color.set("#07080b");
      p.metalness = 0.6;
      p.roughness = 0.2;
      p.clearcoat = 1;
      p.envMapIntensity = 1.6;
      found.accent = p;
    } else if (name === "Interior 3 Carmine") {
      m.color.set("#4a3020"); // cognac hide reads warmer than carmine with blue paint
    } else if (name === "Brake") {
      m.color.set("#38c7ef");
      m.emissive.set("#000000");
    } else if (name === "Headlight") {
      m.emissive.set("#dbeeff");
      found.head = m;
    } else if (name === "Brakelight") {
      m.emissive.set("#ff1a2a");
      found.brake = m;
    } else if (name === "License") {
      if (!plate) {
        plate = plateTexture("KL 07 CK 4821");
        plate.flipY = false;
      }
      m.map = plate;
      m.color.set("#ffffff");
    }

    const kind: DirtKind | undefined = DIRTY[name] ? "exterior" : CABIN[name] ? "cabin" : undefined;
    patch(m, { scan, scanDir, dirt: dirt ?? undefined, kind, dirtAmt: DIRTY[name] ?? CABIN[name] });
    cache.set(orig, m);
    return m;
  };

  const wheels: THREE.Object3D[] = [];
  let doorNode: THREE.Object3D | null = null;
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.material = remap(mesh.material as THREE.Material);
    if (/^Wheel(Front|Rear)[LR]$/.test(o.name)) wheels.push(o);
    if (o.name === DOOR_NODE) doorNode = o;
  });

  // The door node's origin sits on its front hinge; its local z is the car's
  // vertical, and a positive turn swings the trailing edge outwards.
  const doorBase = doorNode ? (doorNode as THREE.Object3D).quaternion.clone() : null;
  const dq = new THREE.Quaternion();
  const Z = new THREE.Vector3(0, 0, 1);
  const door = (a: number) => {
    if (!doorNode || !doorBase) return;
    (doorNode as THREE.Object3D).quaternion.copy(doorBase).multiply(dq.setFromAxisAngle(Z, a));
  };

  // The fronts ship steered 30°. Straighten them, and move each caliper onto
  // a fixed hub so it doesn't spin with the wheel.
  const X = new THREE.Vector3(1, 0, 0);
  const spinners = wheels.map((w) => {
    const axle = X.clone().applyQuaternion(w.quaternion);
    const steer = new THREE.Quaternion().setFromUnitVectors(X, axle);
    const base = steer.invert().multiply(w.quaternion);
    const pad = w.children.find((c) => /BrakePad$/.test(c.name));
    if (pad && w.parent) {
      const hub = new THREE.Group();
      hub.position.copy(w.position);
      hub.quaternion.copy(base);
      w.parent.add(hub);
      hub.add(pad);
    }
    return { w, base };
  });
  const q = new THREE.Quaternion();
  // Rolling toward +x: positive rotation about the model's lateral axis.
  const spin = (a: number) => {
    q.setFromAxisAngle(X, a);
    for (const s of spinners) s.w.quaternion.copy(s.base).multiply(q);
  };
  spin(0);

  root.updateMatrixWorld(true);
  return {
    root,
    scan,
    dirt,
    mats: found as CarMats,
    spin,
    door,
    shell: mode === "main" ? mergeExterior(model) : null,
  };
}

/** Bakes the painted panels and glass into one car-space geometry. */
function mergeExterior(model: THREE.Object3D) {
  const parts: THREE.Mesh[] = [];
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || /Interior|Wheel/.test(mesh.name)) return;
    if (EXTERIOR.has((mesh.material as THREE.Material).name)) parts.push(mesh);
  });

  let vCount = 0;
  let iCount = 0;
  for (const m of parts) {
    vCount += m.geometry.getAttribute("position").count;
    iCount += m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute("position").count;
  }
  const pos = new Float32Array(vCount * 3);
  const nrm = new Float32Array(vCount * 3);
  const idx = new Uint32Array(iCount);
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  let vo = 0;
  let io = 0;
  for (const m of parts) {
    const g = m.geometry;
    const P = g.getAttribute("position");
    const N = g.getAttribute("normal");
    nm.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
      pos.set([v.x, v.y, v.z], (vo + i) * 3);
      if (N) v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      else v.set(0, 1, 0);
      nrm.set([v.x, v.y, v.z], (vo + i) * 3);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo;
    else for (let i = 0; i < P.count; i++) idx[io + i] = i + vo;
    io += g.index ? g.index.count : P.count;
    vo += P.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}
