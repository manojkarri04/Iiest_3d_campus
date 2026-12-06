/**
 * Procedural facade textures. Each style paints a 4 × 4 tile of bays × floors three times over:
 * a colour map, a height field (turned into a normal map so frames, bands and window reveals
 * catch the sun) and an emissive map of randomly lit windows for the night.
 *
 * Colours are matched by eye to photographs of the real buildings (see /references).
 */
import * as THREE from "three";
import { rng } from "./geo";

export type WindowKind =
  | "plain" // casement in a wooden frame, sill course (Main Academic Building)
  | "grid" // window in a cream panel inside a grid of pilasters and floor bands (Sen Hall)
  | "panel" // window in a contrasting surround panel (Richardson, Macdonald, Sengupta, Wolfenden)
  | "framed" // window column framed by coloured vertical strips (numbered hostels)
  | "shutter" // tall window with louvred shutters and a hood mould (Bishop's College quadrangle)
  | "pointed" // lancet
  | "arch" // round-headed
  | "ribbon" // continuous glazing between spandrels (S&T Building)
  | "grille" // grilled window set back behind a balcony (Hostels 14–16)
  | "fins" // slot windows between vertical fins with louvre panels
  | "strip" // horizontal grilled strip windows (Guest House)
  | "williams" // weathered pale concrete with recessed windows and muted olive bands
  | "rect";

export interface FacadeSpec {
  wall: string;
  trim: string;
  /** secondary colour: panels, spandrels, mouldings */
  accent?: string;
  /** floor band colour (defaults to trim); `null` for no band */
  band?: string | null;
  glass: string;
  window: WindowKind;
  /** 0 (freshly painted) … 1 (decades of monsoon) */
  stain?: number;
  shutter?: string;
  aircon?: boolean;
}

export const FACADES: Record<string, FacadeSpec> = {
  // Main Academic Building: warm yellow render, terracotta window joinery and floor bands
  main: { wall: "#ede1ad", trim: "#9f503b", band: "#b26850", glass: "#27313a", window: "plain", stain: 0.4, aircon: true },
  // academic blocks beside it: cream with terracotta-orange fins and panels
  finblock: { wall: "#f1e3b6", trim: "#d2622b", accent: "#e07a3a", band: "#d2622b", glass: "#2a333a", window: "fins", stain: 0.35 },
  // IT & Management Sciences block: matching yellow render, red-brown bands and window AC units
  itmanagement: { wall: "#eee2b1", trim: "#a5533e", band: "#b76a52", glass: "#283238", window: "plain", stain: 0.38, aircon: true },
  // S&T Building: grey concrete bands, ribbon glazing and window-mounted AC units
  modern: { wall: "#d1d3d1", trim: "#7f8988", accent: "#bfc3c1", band: "#9fa6a5", glass: "#34434a", window: "ribbon", stain: 0.3, aircon: true },
  library: { wall: "#f1ede4", trim: "#6b3a52", band: "#e2ddd0", glass: "#2a3a44", window: "rect", stain: 0.3 },
  workshop: { wall: "#ecebe2", trim: "#d8d5c8", band: "#dcd9cc", glass: "#35352f", window: "pointed", stain: 0.7 },
  slater: { wall: "#ead9a4", trim: "#a5342c", glass: "#2f2c28", window: "pointed", stain: 0.5 },
  gymnasium: { wall: "#e9dda5", trim: "#b95f66", glass: "#342a27", window: "pointed", stain: 0.65 },
  institutehall: { wall: "#e9dda0", trim: "#a84d38", accent: "#c76140", band: null, glass: "#293238", window: "plain", stain: 0.55 },
  // Bishop's College quadrangle: weathered buff lime-wash, terracotta mouldings, brown shutters
  gothic: { wall: "#dccb90", trim: "#b8683c", accent: "#e9d9a6", band: "#b8683c", glass: "#262a2c", window: "shutter", shutter: "#734a32", stain: 1 },
  // the pink range next to Madhusudan Bhavan, with green shutters
  gothicpink: { wall: "#dfae9e", trim: "#f1e6d4", accent: "#f1e6d4", band: "#f1e6d4", glass: "#262a2c", window: "shutter", shutter: "#2f6a47", stain: 0.7 },
  // Sen / Pandya: cream panels in a maroon grid
  colonial: { wall: "#f3e6cc", trim: "#8a3128", accent: "#fbf4e4", glass: "#27303a", window: "grid", stain: 0.4 },
  // Richardson / Macdonald / Sengupta: maroon with cream window panels
  hallred: { wall: "#8e3329", trim: "#f2e4cc", band: "#f2e4cc", glass: "#27303a", window: "panel", stain: 0.45 },
  // Wolfenden: salmon pink with cream surrounds
  wolfenden: { wall: "#e7b3a4", trim: "#f6ecd8", accent: "#8a4034", band: "#f6ecd8", glass: "#2a3036", window: "panel", stain: 0.5 },
  // numbered hostels: cream with maroon window strips and slab edges
  hostel: { wall: "#f2e5c2", trim: "#8f3128", accent: "#a5563e", glass: "#27313a", window: "framed", stain: 0.5 },
  // Hostels 14 & 16: pale blue-grey walls behind peach-orange balcony parapets
  hostel14: { wall: "#d6e2e6", trim: "#f08a3c", band: null, glass: "#283640", window: "grille", stain: 0.4 },
  // Hostel 15: yellow with pink
  hostel15: { wall: "#f1c843", trim: "#d86a9a", band: null, glass: "#283640", window: "grille", stain: 0.35 },
  // 1000-seater hostel: pale facade, red framing and blue glazing
  bighostel: { wall: "#f0ece5", trim: "#9b493e", accent: "#a84d40", band: null, glass: "#294f76", window: "rect", stain: 0.2 },
  williams: { wall: "#e3e4d8", trim: "#969a75", accent: "#b9bba8", band: null, glass: "#30383a", window: "williams", stain: 0.48 },
  whitewash: { wall: "#f2f0e6", trim: "#dcd8ca", glass: "#2a3034", window: "arch", stain: 0.6 },
  // Guest House: pale green walls and trim with deep grilled windows
  guest: { wall: "#e8eadc", trim: "#809777", glass: "#35413e", window: "strip", stain: 0.35 },
  annex: { wall: "#eee9de", trim: "#d8d4ca", band: null, glass: "#244b78", window: "rect", stain: 0.2 },
  institutional: { wall: "#f0e2c6", trim: "#c96f44", glass: "#333f46", window: "plain", stain: 0.5 },
  industrial: { wall: "#8a4633", trim: "#d9d2c2", glass: "#3a4a52", window: "rect", stain: 0.6 },
  tower: { wall: "#f3ead6", trim: "#b5403a", glass: "#1f2a30", window: "arch", stain: 0.4 },
  // off-campus Shibpur: near-white so each house can be tinted its own colour
  context: { wall: "#f1ede3", trim: "#d6d0c2", glass: "#2a3238", window: "rect", stain: 0.55 },
};

const cache = new Map<string, { map: THREE.Texture; normalMap: THREE.Texture; emissiveMap: THREE.Texture }>();

function canvas(s: number) {
  const c = document.createElement("canvas");
  c.width = c.height = s;
  return [c, c.getContext("2d", { willReadFrequently: true })!] as const;
}
function tex(c: HTMLCanvasElement, srgb: boolean) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const grey = (v: number) => `rgb(${v},${v},${v})`;
const WALL = 128; // height-field level of the wall plane
const CURTAINS = ["#b9a58a", "#8d6b5a", "#6f8a8d", "#c9c2b0", "#9a4f48", "#58708a"];
const GLOWS = ["#ffd9a0", "#ffe7c2", "#fff3d6", "#cfe4ff", "#ffe0a8"];

/** Small phones get half-resolution facades. */
function facadeSize() {
  if (typeof navigator === "undefined") return 1024;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  return (mem !== undefined && mem <= 4) || /Android|iPhone|iPad/i.test(navigator.userAgent) ? 512 : 1024;
}

export function facadeTextures(style: string) {
  const hit = cache.get(style);
  if (hit) return hit;
  const spec = FACADES[style] ?? FACADES.institutional;
  const S = facadeSize(),
    N = 4,
    C = S / N,
    HS = 512; // height + emissive maps stay at 512
  const [cc, c] = canvas(S);
  const [hc, h] = canvas(HS);
  const [ec, e] = canvas(HS);
  h.scale(HS / S, HS / S);
  e.scale(HS / S, HS / S);
  const r = rng(style.length * 131 + style.charCodeAt(0) * 7 + style.charCodeAt(style.length - 1));
  const stain = spec.stain ?? 0.4;
  const band = spec.band === undefined ? spec.trim : spec.band;
  const accent = spec.accent ?? spec.trim;

  c.fillStyle = spec.wall;
  c.fillRect(0, 0, S, S);
  h.fillStyle = grey(WALL);
  h.fillRect(0, 0, S, S);
  e.fillStyle = "#000";
  e.fillRect(0, 0, S, S);

  // subtle large-scale tone variation in the plaster
  for (let i = 0; i < 36; i++) {
    const x = r() * S,
      y = r() * S,
      rad = C * (0.3 + r() * 0.6);
    for (const ox of [-S, 0, S])
      for (const oy of [-S, 0, S]) {
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        const dark = r() < 0.6;
        g.addColorStop(0, dark ? `rgba(70,58,40,${0.05 + stain * 0.07})` : "rgba(255,250,235,0.07)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = g;
        c.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      }
  }

  /** Flat rectangle on the colour map and (optionally) the height field. */
  const R = (col: string, x: number, y: number, w: number, hh: number, lift?: number) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, hh);
    if (lift !== undefined) {
      h.fillStyle = grey(lift);
      h.fillRect(x, y, w, hh);
    }
  };
  /** Soft shadow under a projecting element. */
  const shade = (x: number, y: number, w: number, hh: number, a = 0.28) => {
    const g = c.createLinearGradient(0, y, 0, y + hh);
    g.addColorStop(0, `rgba(20,14,8,${a})`);
    g.addColorStop(1, "rgba(20,14,8,0)");
    c.fillStyle = g;
    c.fillRect(x, y, w, hh);
  };
  const aircon = (x: number, y: number, w: number, hh: number) => {
    R("#c3c0b5", x, y, w, hh, 196);
    R("#565d5d", x + w * 0.08, y + hh * 0.16, w * 0.84, hh * 0.52, 218);
    R("#e5e0d4", x + w * 0.08, y + hh * 0.78, w * 0.84, hh * 0.08, 208);
    shade(x, y + hh, w, C * 0.025, 0.3);
  };
  /** Rain streak running down from (x, y). */
  const streak = (x: number, y: number, w: number, len: number, a: number, green = false) => {
    const g = c.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, green ? `rgba(48,58,36,${a})` : `rgba(46,40,30,${a})`);
    g.addColorStop(1, "rgba(46,40,30,0)");
    c.fillStyle = g;
    c.fillRect(x, y, w, len);
  };

  interface PaneOpts {
    lit: boolean;
    glow: string;
    mullV?: number;
    mullH?: number;
    frame?: string;
    path?: () => void;
    grille?: boolean;
  }
  /** A glazed opening: recessed in the height field, shaded, sometimes curtained, lit at night. */
  const pane = (x: number, y: number, w: number, hh: number, o: PaneOpts) => {
    const clip = (ctx: CanvasRenderingContext2D, body: () => void) => {
      ctx.save();
      ctx.beginPath();
      if (o.path) {
        // re-issue the path on this context
        pathCtx = ctx;
        o.path();
      } else ctx.rect(x, y, w, hh);
      ctx.clip();
      body();
      ctx.restore();
    };
    clip(h, () => {
      h.fillStyle = grey(52);
      h.fillRect(x - 2, y - 40, w + 4, hh + 44);
    });
    clip(c, () => {
      c.fillStyle = spec.glass;
      c.fillRect(x - 2, y - 40, w + 4, hh + 44);
      const g = c.createLinearGradient(0, y, 0, y + hh);
      g.addColorStop(0, "rgba(0,0,0,0.35)");
      g.addColorStop(0.55, "rgba(90,120,140,0.10)");
      g.addColorStop(1, "rgba(150,180,195,0.20)");
      c.fillStyle = g;
      c.fillRect(x - 2, y - 40, w + 4, hh + 44);
      if (r() < 0.4) {
        // curtain or blind
        c.fillStyle = CURTAINS[Math.floor(r() * CURTAINS.length)];
        c.globalAlpha = 0.5 + r() * 0.25;
        if (r() < 0.5) c.fillRect(x, y, w * (0.35 + r() * 0.4), hh);
        else c.fillRect(x, y, w, hh * (0.3 + r() * 0.5));
        c.globalAlpha = 1;
      }
      if (r() < 0.3) {
        c.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.25})`; // an opened casement shows the dark room
        c.fillRect(x + (r() < 0.5 ? 0 : w / 2), y, w / 2, hh);
      }
      if (o.grille) {
        c.strokeStyle = "rgba(225,225,215,0.5)";
        c.lineWidth = Math.max(1, C / 200);
        const n = Math.max(3, Math.round(w / (C * 0.05)));
        for (let i = 1; i < n; i++) {
          c.beginPath();
          c.moveTo(x + (w * i) / n, y);
          c.lineTo(x + (w * i) / n, y + hh);
          c.stroke();
        }
        for (let i = 1; i < 3; i++) {
          c.beginPath();
          c.moveTo(x, y + (hh * i) / 3);
          c.lineTo(x + w, y + (hh * i) / 3);
          c.stroke();
        }
      }
      // reveal shadow cast by the lintel and the left jamb
      shade(x - 2, y - 40, w + 4, 40 + hh * 0.16, 0.6);
      c.fillStyle = "rgba(0,0,0,0.22)";
      c.fillRect(x, y, Math.max(2, w * 0.035), hh);
    });
    clip(e, () => {
      e.fillStyle = o.lit ? o.glow : "#000";
      e.fillRect(x - 2, y - 40, w + 4, hh + 44);
      if (o.lit) {
        e.fillStyle = "rgba(0,0,0,0.35)";
        e.fillRect(x, y + hh * 0.7, w, hh * 0.3);
      }
    });
    if (o.frame) {
      const t = Math.max(2, C * 0.012);
      c.fillStyle = o.frame;
      h.fillStyle = grey(96);
      for (let i = 1; i <= (o.mullV ?? 0); i++) {
        const mx = x + (w * i) / ((o.mullV ?? 0) + 1) - t / 2;
        c.fillRect(mx, y, t, hh);
        h.fillRect(mx, y, t, hh);
      }
      for (let i = 1; i <= (o.mullH ?? 0); i++) {
        const my = y + (hh * i) / ((o.mullH ?? 0) + 1) - t / 2;
        c.fillRect(x, my, w, t);
        h.fillRect(x, my, w, t);
      }
    }
  };
  let pathCtx: CanvasRenderingContext2D = c;
  /** Pointed / round arch outline on whichever context `pane` is clipping. */
  const archPath = (l: number, rr: number, top: number, spring: number, bot: number, pointed: boolean) => () => {
    const k = pathCtx;
    k.moveTo(l, bot);
    k.lineTo(l, spring);
    if (pointed) {
      k.quadraticCurveTo(l, top + (spring - top) * 0.35, (l + rr) / 2, top);
      k.quadraticCurveTo(rr, top + (spring - top) * 0.35, rr, spring);
    } else k.arc((l + rr) / 2, spring, (rr - l) / 2, Math.PI, 0);
    k.lineTo(rr, bot);
    k.closePath();
  };

  for (let row = 0; row < N; row++) {
    for (let col = 0; col < N; col++) {
      const x = col * C,
        y = row * C;
      const lit = r() < 0.5;
      const glow = GLOWS[Math.floor(r() * GLOWS.length)];
      const wx = x + C * 0.26,
        ww = C * 0.48,
        wy = y + C * 0.2,
        wh = C * 0.55;
      const bh = C * 0.055; // floor band height
      if (band) {
        R(band, x, y + C - bh, C, bh, 176);
        R("rgba(255,255,255,0.18)", x, y + C - bh, C, Math.max(1, bh * 0.18));
        shade(x, y + C - bh * 0.25, C, bh * 0.25, 0.3);
      }
      switch (spec.window) {
        case "plain": {
          R(band ?? spec.trim, x, wy + wh + C * 0.02, C, C * 0.028, 160); // sill course
          shade(x, wy + wh + C * 0.048, C, C * 0.03, 0.22);
          R(spec.wall, wx - C * 0.05, wy - C * 0.05, ww + C * 0.1, C * 0.03, 190); // chajja edge
          shade(wx - C * 0.05, wy - C * 0.02, ww + C * 0.1, C * 0.07, 0.38);
          R(spec.trim, wx - C * 0.018, wy - C * 0.018, ww + C * 0.036, wh + C * 0.036, 112);
          pane(wx, wy, ww, wh, { lit, glow, frame: spec.trim, mullV: 3, mullH: 2 });
          if (spec.aircon && r() < 0.38) {
            aircon(wx + ww * 0.72, wy + wh + C * 0.075, C * 0.2, C * 0.085);
          }
          break;
        }
        case "rect": {
          R(spec.trim, wx - C * 0.02, wy - C * 0.02, ww + C * 0.04, wh + C * 0.04, 150);
          pane(wx, wy, ww, wh, { lit, glow, frame: spec.trim, mullV: 1, mullH: 1, grille: r() < 0.5 });
          R(spec.trim, wx - C * 0.05, wy + wh, ww + C * 0.1, C * 0.03, 176);
          shade(wx - C * 0.05, wy + wh + C * 0.03, ww + C * 0.1, C * 0.03, 0.25);
          break;
        }
        case "grid": {
          const pw = C * 0.05;
          R(spec.trim, x, y, pw, C, 205); // pilasters
          R(spec.trim, x + C - pw, y, pw, C, 205);
          R(spec.trim, x, y + C - C * 0.07, C, C * 0.07, 196); // floor band
          shade(x + pw, y, C - pw * 2, C * 0.05, 0.25);
          R("rgba(0,0,0,0.10)", x + C * 0.13, y + C * 0.1, C * 0.74, C * 0.72);
          R(accent, x + C * 0.15, y + C * 0.12, C * 0.7, C * 0.68, 112);
          R(spec.trim, wx - C * 0.045, wy + C * 0.02, ww + C * 0.09, wh - C * 0.04, 140);
          R("#f7efe0", wx - C * 0.02, wy + C * 0.045, ww + C * 0.04, wh - C * 0.09, 120);
          pane(wx, wy + C * 0.065, ww, wh - C * 0.13, { lit, glow, frame: "#e9e2d0", mullV: 1, mullH: 1 });
          break;
        }
        case "panel": {
          R(spec.trim, wx - C * 0.1, wy - C * 0.08, ww + C * 0.2, wh + C * 0.17, 158);
          shade(wx - C * 0.1, wy + wh + C * 0.09, ww + C * 0.2, C * 0.035, 0.3);
          if (spec.accent) R(spec.accent, wx - C * 0.03, wy - C * 0.03, ww + C * 0.06, wh + C * 0.06, 120);
          pane(wx, wy, ww, wh, { lit, glow, frame: "#ece4d2", mullV: 1, mullH: 1 });
          R(spec.trim, wx - C * 0.12, wy + wh + C * 0.06, ww + C * 0.24, C * 0.03, 186);
          break;
        }
        case "framed": {
          R(spec.trim, x, y + C - C * 0.085, C, C * 0.085, 200); // slab edge
          shade(x, y, C, C * 0.06, 0.3);
          // coloured strips running the full floor height either side of the window
          R(spec.trim, wx - C * 0.075, y, C * 0.045, C - C * 0.085, 168);
          R(spec.trim, wx + ww + C * 0.03, y, C * 0.045, C - C * 0.085, 168);
          R("#f8f0dc", wx - C * 0.03, wy - C * 0.03, ww + C * 0.06, wh + C * 0.06, 150);
          pane(wx, wy, ww * 0.62, wh, { lit, glow, frame: "#e6dfcd", mullV: 1, mullH: 1, grille: true });
          // louvred timber shutter leaf
          R(accent, wx + ww * 0.62, wy, ww * 0.38, wh, 118);
          c.strokeStyle = "rgba(0,0,0,0.28)";
          c.lineWidth = 1;
          for (let yy = wy + 3; yy < wy + wh; yy += Math.max(3, C * 0.022)) {
            c.beginPath();
            c.moveTo(wx + ww * 0.62, yy);
            c.lineTo(wx + ww, yy);
            c.stroke();
          }
          R(spec.trim, wx - C * 0.06, wy - C * 0.06, ww + C * 0.12, C * 0.03, 196); // chajja
          shade(wx - C * 0.06, wy - C * 0.03, ww + C * 0.12, C * 0.06, 0.35);
          break;
        }
        case "shutter": {
          const sx = wx + C * 0.03,
            sw = ww - C * 0.06,
            sy = wy - C * 0.04,
            sh = wh + C * 0.1;
          // stepped label (hood) moulding
          R(spec.trim, sx - C * 0.07, sy - C * 0.075, sw + C * 0.14, C * 0.035, 200);
          R(spec.trim, sx - C * 0.07, sy - C * 0.075, C * 0.03, C * 0.16, 200);
          R(spec.trim, sx + sw + C * 0.04, sy - C * 0.075, C * 0.03, C * 0.16, 200);
          shade(sx - C * 0.04, sy - C * 0.04, sw + C * 0.08, C * 0.05, 0.4);
          R(accent, sx - C * 0.035, sy - C * 0.03, sw + C * 0.07, sh + C * 0.05, 150);
          pane(sx, sy, sw, sh * 0.3, { lit, glow, frame: "#40342a", mullV: 3, mullH: 1 });
          // closed louvred shutters below a glazed fanlight
          const open = r() < 0.25;
          R(spec.shutter ?? "#6e4630", sx, sy + sh * 0.3, sw, sh * 0.7, 108);
          if (open) pane(sx + sw * 0.5, sy + sh * 0.3, sw * 0.5, sh * 0.7, { lit, glow });
          c.strokeStyle = "rgba(0,0,0,0.3)";
          c.lineWidth = 1;
          for (let yy = sy + sh * 0.3 + 3; yy < sy + sh; yy += Math.max(3, C * 0.02)) {
            c.beginPath();
            c.moveTo(sx, yy);
            c.lineTo(sx + (open ? sw * 0.5 : sw), yy);
            c.stroke();
          }
          R("rgba(0,0,0,0.35)", sx + sw / 2 - 1, sy + sh * 0.3, 2, sh * 0.7);
          R(spec.trim, sx - C * 0.06, sy + sh + C * 0.01, sw + C * 0.12, C * 0.035, 190); // sill
          shade(sx - C * 0.06, sy + sh + C * 0.045, sw + C * 0.12, C * 0.04, 0.3);
          break;
        }
        case "arch":
        case "pointed": {
          const pointed = spec.window === "pointed";
          const top = wy - C * (pointed ? 0.11 : 0.03),
            spring = wy + C * (pointed ? 0.1 : 0.19);
          pathCtx = c;
          c.fillStyle = spec.trim;
          c.beginPath();
          archPath(wx - C * 0.04, wx + ww + C * 0.04, top - C * 0.04, spring, wy + wh, pointed)();
          c.fill();
          pathCtx = h;
          h.fillStyle = grey(180);
          h.beginPath();
          archPath(wx - C * 0.04, wx + ww + C * 0.04, top - C * 0.04, spring, wy + wh, pointed)();
          h.fill();
          pane(wx, top, ww, wy + wh - top, { lit, glow, path: archPath(wx, wx + ww, top, spring, wy + wh, pointed) });
          c.strokeStyle = spec.trim;
          c.lineWidth = Math.max(2, C * 0.014);
          c.beginPath();
          c.moveTo(wx + ww / 2, top + C * 0.04);
          c.lineTo(wx + ww / 2, wy + wh);
          c.moveTo(wx, wy + wh * 0.45);
          c.lineTo(wx + ww, wy + wh * 0.45);
          c.stroke();
          R(spec.trim, wx - C * 0.06, wy + wh, ww + C * 0.12, C * 0.035, 186);
          shade(wx - C * 0.06, wy + wh + C * 0.035, ww + C * 0.12, C * 0.035, 0.28);
          break;
        }
        case "ribbon": {
          // recessed spandrel with concrete slab lines and continuous glazing above
          R(accent, x, y + C * 0.62, C, C * 0.38, 190);
          R(spec.wall, x, y + C * 0.62, C, C * 0.035, 205);
          R(spec.wall, x, y + C - C * 0.04, C, C * 0.04, 205);
          shade(x, y, C, C * 0.1, 0.45);
          pane(x + C * 0.03, y + C * 0.1, C * 0.94, C * 0.5, { lit, glow, frame: "#d9d3c2", mullV: 3, mullH: 1 });
          R(spec.wall, x, y, C * 0.03, C * 0.62, 150);
          R(spec.wall, x + C * 0.97, y, C * 0.03, C * 0.62, 150);
          if (spec.aircon && r() < 0.42) aircon(x + C * 0.74, y + C * 0.68, C * 0.2, C * 0.12);
          break;
        }
        case "grille": {
          // wall seen behind a balcony: door + grilled window in deep shade
          shade(x, y, C, C * 0.3, 0.42);
          pane(wx - C * 0.12, wy + C * 0.04, ww * 0.55, wh - C * 0.05, { lit, glow, grille: true, frame: "#d9d5c8", mullV: 1 });
          R("#6b4a36", wx + ww * 0.62, wy - C * 0.02, ww * 0.42, wh + C * 0.19, 110); // door
          R("rgba(0,0,0,0.25)", wx + ww * 0.62, wy - C * 0.02, 2, wh + C * 0.19);
          R(spec.trim, x, y + C * 0.94, C, C * 0.06, 170);
          break;
        }
        case "fins": {
          const fw = C * 0.06;
          R(spec.trim, x, y, fw, C, 215); // vertical fins on the bay lines
          R(spec.trim, x + C - fw, y, fw, C, 215);
          R(spec.trim, x + C / 2 - fw / 2, y, fw, C, 205);
          shade(x + fw, y, C - fw * 2, C * 0.06, 0.3);
          for (const ox of [C * 0.1, C * 0.56]) {
            pane(x + ox, wy - C * 0.02, C * 0.34, wh * 0.72, { lit, glow, frame: "#5a3a2a", mullV: 1, mullH: 1 });
            // louvre panel below the window
            R(spec.wall, x + ox, wy + wh * 0.74, C * 0.34, wh * 0.36, 140);
            for (let k = 0; k < 4; k++) R("rgba(60,40,25,0.5)", x + ox + C * 0.02, wy + wh * 0.78 + k * wh * 0.085, C * 0.3, wh * 0.035, 96);
          }
          break;
        }
        case "strip": {
          R(spec.trim, x, y + C - C * 0.05, C, C * 0.05, 186);
          const sy = wy + C * 0.08,
            sh = wh * 0.72;
          R(spec.trim, x + C * 0.1, sy - C * 0.045, C * 0.8, C * 0.035, 200); // lintel band
          shade(x + C * 0.1, sy - C * 0.01, C * 0.8, C * 0.05, 0.35);
          pane(x + C * 0.14, sy, C * 0.72, sh, { lit, glow, grille: true, frame: spec.trim, mullV: 3, mullH: 1 });
          R(spec.trim, x + C * 0.1, sy + sh, C * 0.8, C * 0.035, 200); // sill band
          shade(x + C * 0.1, sy + sh + C * 0.035, C * 0.8, C * 0.035, 0.25);
          break;
        }
        case "williams": {
          R(spec.trim, x, y, C * 0.065, C, 175);
          R("rgba(0,0,0,0.12)", x + C * 0.065, y, C * 0.015, C);
          R(spec.accent ?? spec.wall, x, y + C * 0.94, C, C * 0.06, 170);
          shade(wx - C * 0.05, wy - C * 0.04, ww + C * 0.1, wh * 0.8 + C * 0.08, 0.42);
          R(spec.accent ?? spec.wall, wx - C * 0.05, wy - C * 0.04, ww + C * 0.1, wh * 0.8 + C * 0.08, 155);
          pane(wx, wy, ww, wh * 0.72, { lit, glow, frame: "#737867", grille: true, mullV: 2, mullH: 1 });
          break;
        }
      }
      // weathering: streaks below sills and bands, heavier on old lime-wash
      const n = Math.round(2 + stain * 7);
      for (let i = 0; i < n; i++) {
        const sx = x + r() * C;
        const top = r() < 0.6 ? wy + wh + C * 0.03 : y + r() * C * 0.1;
        streak(sx, top, C * (0.008 + r() * 0.03), C * (0.08 + r() * 0.3) * (0.5 + stain), (0.05 + r() * 0.16) * (0.4 + stain), stain > 0.65 && r() < 0.5);
      }
    }
  }
  // soot and algae gathering along the floor lines of very weathered walls
  if (stain > 0.55) {
    for (let i = 0; i < 90 * stain; i++) {
      const row = Math.floor(r() * N);
      const x = r() * S,
        w = C * (0.05 + r() * 0.25);
      streak(x, row * C + r() * C * 0.05, w, C * (0.04 + r() * 0.14), 0.08 + r() * 0.14, r() < 0.5);
    }
  }
  // fine grain
  const img = c.getImageData(0, 0, S, S);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const nse = (r() - 0.5) * 13;
    d[i] += nse;
    d[i + 1] += nse;
    d[i + 2] += nse;
  }
  c.putImageData(img, 0, 0);

  // height field → tangent-space normal map
  const hd = h.getImageData(0, 0, HS, HS).data;
  const [nc, nctx] = canvas(HS);
  const nimg = nctx.createImageData(HS, HS);
  const at = (px: number, py: number) => hd[(((py + HS) % HS) * HS + ((px + HS) % HS)) * 4] / 255;
  for (let py = 0; py < HS; py++)
    for (let px = 0; px < HS; px++) {
      const dx = (at(px + 1, py) - at(px - 1, py)) * 2.6;
      const dy = (at(px, py + 1) - at(px, py - 1)) * 2.6;
      const l = Math.hypot(dx, dy, 1);
      const i = (py * HS + px) * 4;
      nimg.data[i] = (-dx / l) * 127 + 128;
      nimg.data[i + 1] = (dy / l) * 127 + 128;
      nimg.data[i + 2] = (1 / l) * 127 + 128;
      nimg.data[i + 3] = 255;
    }
  nctx.putImageData(nimg, 0, 0);

  const out = { map: tex(cc, true), normalMap: tex(nc, false), emissiveMap: tex(ec, true) };
  cache.set(style, out);
  return out;
}
