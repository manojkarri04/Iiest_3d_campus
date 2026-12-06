/**
 * Procedural canvas textures. Shipping no bitmap assets keeps the download tiny and
 * avoids any licensing issue with photographs; every surface is generated at load time.
 */
import * as THREE from "three";
import { rng } from "./geo";

const cache = new Map<string, unknown>();
function memo<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, seed = 1) {
  const img = ctx.getImageData(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * amount;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function finish(c: HTMLCanvasElement, repeat = true, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function noiseTexture(key: string, base: string, amount: number, size = 256, blotches?: string[]) {
  return memo("noise:" + key, () => {
    const [c, ctx] = canvas(size, size);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    if (blotches) {
      const r = rng(key.length * 77 + 5);
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = blotches[Math.floor(r() * blotches.length)];
        ctx.globalAlpha = 0.07 + r() * 0.1;
        const x = r() * size,
          y = r() * size,
          s = 6 + r() * 34;
        // draw wrapped so the tile is seamless
        for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
          ctx.beginPath();
          ctx.ellipse(x + ox, y + oy, s, s * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    speckle(ctx, size, size, amount, key.length);
    return finish(c);
  });
}

export function brickTexture() {
  return memo("guestHouseBrick", () => {
    const size = 512;
    const [c, ctx] = canvas(size, size);
    const colors = ["#b98e7e", "#c9ac9d", "#a77969", "#d4b8a7"];
    const random = rng(1985);
    ctx.fillStyle = "#e0d9ce";
    ctx.fillRect(0, 0, size, size);
    for (let row = 0; row < size / 8; row++) {
      const y = row * 8;
      const offset = row % 2 ? 8 : 0;
      for (let x = -16 + offset; x < size; x += 16) {
        ctx.fillStyle = colors[Math.floor(random() * colors.length)];
        ctx.fillRect(x + 1, y + 1, 14, 6);
      }
    }
    return finish(c, false);
  });
}

export { facadeTextures } from "./facades";

/** Text on a board (signs, name plates, gate lettering). */
export function textTexture(text: string, opts: { w?: number; h?: number; bg?: string; fg?: string; font?: number; border?: string; sub?: string } = {}) {
  const { w = 512, h = 128, bg = "#1d3b2a", fg = "#f4efe1", font = 44, border = "#f4efe1", sub } = opts;
  return memo(`text:${text}:${w}:${h}:${bg}:${fg}:${font}:${sub}`, () => {
    const [c, ctx] = canvas(w, h);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 4;
      ctx.strokeRect(6, 6, w - 12, h - 12);
    }
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = font;
    do {
      ctx.font = `600 ${size}px Georgia, 'Times New Roman', serif`;
      size -= 2;
    } while (ctx.measureText(text).width > w - 36 && size > 10);
    ctx.fillText(text, w / 2, sub ? h * 0.4 : h / 2);
    if (sub) {
      ctx.font = `400 ${Math.round(size * 0.5)}px Georgia, serif`;
      ctx.globalAlpha = 0.85;
      ctx.fillText(sub, w / 2, h * 0.74);
    }
    return finish(c, false);
  });
}

/** Tileable normal map for water ripples. */
export function waterNormalTexture() {
  return memo("waterNormal", () => {
    const S = 256;
    const [c, ctx] = canvas(S, S);
    const img = ctx.createImageData(S, S);
    const h = (x: number, y: number) => {
      const u = (x / S) * Math.PI * 2,
        v = (y / S) * Math.PI * 2;
      return Math.sin(u * 3 + Math.sin(v * 2) * 1.3) * 0.5 + Math.sin(v * 5 + u * 2) * 0.3 + Math.sin(u * 9 - v * 7) * 0.15 + Math.sin(u * 17 + v * 13) * 0.07;
    };
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = h(x + 1, y) - h(x - 1, y);
        const dy = h(x, y + 1) - h(x, y - 1);
        const n = new THREE.Vector3(-dx * 2.2, -dy * 2.2, 1).normalize();
        const i = (y * S + x) * 4;
        img.data[i] = (n.x * 0.5 + 0.5) * 255;
        img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
        img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
        img.data[i + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    return finish(c, true, false);
  });
}

/** Clock face; redrawn by the clock tower once per game minute. */
export function drawClockFace(ctx: CanvasRenderingContext2D, size: number, hours: number) {
  const r = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#f6f1e2";
  ctx.beginPath();
  ctx.arc(r, r, r - 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = size * 0.035;
  ctx.strokeStyle = "#2a2622";
  ctx.stroke();
  ctx.fillStyle = "#2a2622";
  const numerals = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  ctx.font = `700 ${size * 0.1}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  numerals.forEach((n, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(n, r + Math.cos(a) * r * 0.76, r + Math.sin(a) * r * 0.76);
  });
  const hand = (angle: number, len: number, w: number) => {
    ctx.save();
    ctx.translate(r, r);
    ctx.rotate(angle);
    ctx.fillRect(-w / 2, -len, w, len + size * 0.06);
    ctx.restore();
  };
  hand(((hours % 12) / 12) * Math.PI * 2, r * 0.48, size * 0.045);
  hand((hours % 1) * Math.PI * 2, r * 0.7, size * 0.028);
  ctx.beginPath();
  ctx.arc(r, r, size * 0.035, 0, Math.PI * 2);
  ctx.fill();
}
