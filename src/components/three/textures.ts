import * as THREE from "three";

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

function finish(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Indian number plate, the same vehicle the HUD and dashboard track. */
export function plateTexture(text: string) {
  const [c, g] = canvas(512, 112);
  g.fillStyle = "#f4f4f0";
  g.beginPath();
  g.roundRect(0, 0, 512, 112, 14);
  g.fill();
  g.strokeStyle = "#111";
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(6, 6, 500, 100, 10);
  g.stroke();
  g.fillStyle = "#1f3f9b";
  g.fillRect(12, 12, 46, 88);
  g.fillStyle = "#fff";
  g.font = "700 22px Helvetica, Arial, sans-serif";
  g.textAlign = "center";
  g.fillText("IND", 35, 92);
  g.fillStyle = "#111";
  g.font = "700 64px 'Helvetica Neue', Arial, sans-serif";
  g.fillText(text, 285, 78);
  return finish(c);
}

/** Gantry signage: index + station name. */
export function signTexture(index: string, name: string, color: string) {
  const [c, g] = canvas(1024, 256);
  g.fillStyle = "#07080c";
  g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = "rgba(255,255,255,0.08)";
  g.lineWidth = 4;
  g.strokeRect(2, 2, 1020, 252);
  g.fillStyle = color;
  g.font = "600 54px 'Helvetica Neue', Arial, sans-serif";
  g.textBaseline = "middle";
  g.fillText(index, 56, 130);
  g.fillStyle = "#eef0f6";
  g.font = "600 110px 'Helvetica Neue', Arial, sans-serif";
  g.fillText(name, 180, 134);
  return finish(c);
}

/** Soft contact shadow under the car. */
export function shadowTexture() {
  const [c, g] = canvas(256, 128);
  const grad = g.createRadialGradient(128, 64, 4, 128, 64, 124);
  grad.addColorStop(0, "rgba(0,0,0,0.95)");
  grad.addColorStop(0.55, "rgba(0,0,0,0.6)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.setTransform(1, 0, 0, 0.5, 0, 32);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return finish(c);
}
