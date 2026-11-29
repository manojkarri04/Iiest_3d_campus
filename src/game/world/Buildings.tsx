"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { RigidBody, TrimeshCollider } from "@react-three/rapier";
import { BUILDINGS, Building, BuildingStyle, levelHeight } from "@/data/landmarks";
import { CONTEXT_BUILDINGS } from "@/lib/campus";
import { GeoBuilder } from "@/lib/geoBuilder";
import { P2, distToPolyline, offsetPoly, pointInPoly, rng, signedArea } from "@/lib/geo";
import { FACADES } from "@/lib/facades";
import { FILL_HOUSES } from "@/lib/context";
import { ENTRANCES } from "@/lib/placement";
import { textTexture } from "@/lib/textures";
import { M, facadeMaterial, paintMaterial } from "./materials";

const BAY: Record<string, number> = { main: 3.8, colonial: 3.4, gothic: 4.4, modern: 4.2, hostel: 3.2, institutional: 3.6, industrial: 5, library: 4.2, williams: 3.3, workshop: 5.2, slater: 4.6, hallred: 3.4, hostel14: 3.4, whitewash: 3.8, tower: 5, context: 3.6, finblock: 4, gothicpink: 4.4, wolfenden: 3.4, hostel15: 3.4, bighostel: 3.4, guest: 4 };

/** Textured facade walls: whole bays per edge so windows never get cut at corners. */
function facadeWalls(b: GeoBuilder, pts: P2[], height: number, levels: number, bay: number, rand: () => number) {
  const v0 = Math.floor(rand() * 4) / 4;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const c = pts[(i + 1) % pts.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 0.2) continue;
    const bays = Math.max(1, Math.round(len / bay));
    const u0 = Math.floor(rand() * 4) / 4;
    b.wall(a, c, 0, height, [u0, v0, u0 + bays / 4, v0 + levels / 4]);
  }
}

interface Builders {
  facades: Map<string, GeoBuilder>;
  roof: GeoBuilder;
  trim: GeoBuilder;
  red: GeoBuilder;
  buff: GeoBuilder;
  glass: GeoBuilder;
  dark: GeoBuilder;
  collider: GeoBuilder;
  /** flat painted details, one builder per colour */
  paint: Map<string, GeoBuilder>;
}
const newBuilders = (collider = new GeoBuilder()): Builders => ({ facades: new Map(), roof: new GeoBuilder(), trim: new GeoBuilder(), red: new GeoBuilder(), buff: new GeoBuilder(), glass: new GeoBuilder(), dark: new GeoBuilder(), collider, paint: new Map() });
/** Builder for a flat paint colour. */
function P(B: Builders, color: string) {
  let g = B.paint.get(color);
  if (!g) B.paint.set(color, (g = new GeoBuilder()));
  return g;
}

interface Edge {
  a: P2;
  c: P2;
  len: number;
  ux: number;
  uz: number;
  /** outward normal */
  nx: number;
  nz: number;
  rot: number;
  bays: number;
}
function edgesOf(pts: P2[], bay: number): Edge[] {
  const out: Edge[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      c = pts[(i + 1) % pts.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 0.2) continue;
    const ux = (c[0] - a[0]) / len,
      uz = (c[1] - a[1]) / len;
    let nx = uz,
      nz = -ux;
    if (pointInPoly((a[0] + c[0]) / 2 + nx * 0.4, (a[1] + c[1]) / 2 + nz * 0.4, pts)) {
      nx = -nx;
      nz = -nz;
    }
    out.push({ a, c, len, ux, uz, nx, nz, rot: -Math.atan2(uz, ux), bays: Math.max(1, Math.round(len / bay)) });
  }
  return out;
}
/** Horizontal band projecting `off` metres from the footprint between y0 and y1. */
function ring(g: GeoBuilder, pts: P2[], off: number, y0: number, y1: number) {
  const o = offsetPoly(pts, off);
  g.extrude(o, y0, y1);
  g.poly(o, y1, 4, [pts]);
  g.poly(o, y0, 4, [pts]);
}

/**
 * Real relief on top of the painted facade: projecting slab edges, sunshades (chajjas) over the
 * windows, pilasters and fins on the bay lines, balcony parapets. These are what make a wall read
 * as a building rather than a decal when the sun rakes across it.
 */
interface Feat {
  /** slab edge at every floor line */
  slab?: { off: number; h: number; color: string };
  /** continuous balcony per upper floor: slab + solid parapet */
  balcony?: { off: number; h: number; color: string; slab: string };
  /** vertical member on every bay line (and mid-bay when `mid`) */
  pilaster?: { w: number; d: number; color: string; mid?: boolean };
  /** sunshade over each window: width as a fraction of the bay, height as a fraction of the storey */
  chajja?: { d: number; w: number; y: number; color: string };
  /** overhanging roof slab */
  eave?: { off: number; color: string };
  roofClutter?: boolean;
}
const FEATS: Record<string, Feat> = {
  main: { chajja: { d: 0.5, w: 0.6, y: 0.835, color: "#e7d7a6" }, slab: { off: 0.1, h: 0.14, color: "#d9c084" }, roofClutter: true },
  finblock: { pilaster: { w: 0.24, d: 0.55, color: "#d2622b", mid: true }, slab: { off: 0.2, h: 0.22, color: "#f1e3b6" }, eave: { off: 0.7, color: "#f1e3b6" }, roofClutter: true },
  modern: { slab: { off: 0.32, h: 0.2, color: "#f0e2bc" }, eave: { off: 0.6, color: "#f0e2bc" }, roofClutter: true },
  library: { slab: { off: 0.12, h: 0.16, color: "#e2ddd0" }, roofClutter: true },
  colonial: { pilaster: { w: 0.32, d: 0.14, color: "#8a3128" }, slab: { off: 0.2, h: 0.24, color: "#8a3128" }, eave: { off: 0.75, color: "#8a3128" }, roofClutter: true },
  hallred: { slab: { off: 0.16, h: 0.18, color: "#f2e4cc" }, eave: { off: 0.75, color: "#7a2a22" }, roofClutter: true },
  wolfenden: { slab: { off: 0.16, h: 0.18, color: "#f6ecd8" }, eave: { off: 0.7, color: "#8a4034" }, roofClutter: true },
  hostel: { slab: { off: 0.28, h: 0.26, color: "#8f3128" }, chajja: { d: 0.42, w: 0.62, y: 0.86, color: "#8f3128" }, eave: { off: 0.6, color: "#8f3128" }, roofClutter: true },
  hostel14: { balcony: { off: 1.15, h: 1.0, color: "#f08a3c", slab: "#f0e6d2" }, eave: { off: 1.25, color: "#f0e6d2" }, roofClutter: true },
  hostel15: { balcony: { off: 1.1, h: 0.95, color: "#f1c843", slab: "#d86a9a" }, eave: { off: 1.2, color: "#d86a9a" }, roofClutter: true },
  bighostel: { balcony: { off: 0.9, h: 1.0, color: "#8a4a3c", slab: "#eadcc4" }, eave: { off: 1.0, color: "#eadcc4" }, roofClutter: true },
  williams: { slab: { off: 0.14, h: 0.14, color: "#e3ece2" }, roofClutter: true },
  guest: { chajja: { d: 0.5, w: 0.84, y: 0.73, color: "#d9773f" }, eave: { off: 0.55, color: "#d9773f" }, roofClutter: true },
  institutional: { chajja: { d: 0.45, w: 0.6, y: 0.835, color: "#c96f44" }, slab: { off: 0.12, h: 0.16, color: "#c96f44" }, roofClutter: true },
  whitewash: { roofClutter: false },
};

function addDetails(B: Builders, b: Building, rand: () => number) {
  const style = b.meta.style;
  const f = FEATS[style];
  if (!f) return;
  const H = b.height,
    L = b.meta.levels,
    LH = H / L,
    pts = b.pts;
  const E = edgesOf(pts, BAY[style]);
  if (f.slab) {
    const g = P(B, f.slab.color);
    for (let lv = 1; lv < L; lv++) ring(g, pts, f.slab.off, lv * LH - f.slab.h / 2, lv * LH + f.slab.h / 2);
  }
  if (f.balcony) {
    const par = P(B, f.balcony.color),
      slab = P(B, f.balcony.slab);
    const o = offsetPoly(pts, f.balcony.off);
    for (let lv = 1; lv < L; lv++) {
      const y = lv * LH;
      ring(slab, pts, f.balcony.off + 0.06, y - 0.16, y);
      par.extrude(o, y, y + f.balcony.h);
      ring(slab, pts, f.balcony.off + 0.03, y + f.balcony.h, y + f.balcony.h + 0.07); // coping
    }
    // slender columns carrying the balconies
    const col = P(B, f.balcony.slab);
    for (const e of E) {
      if (e.len < 6) continue;
      const n = Math.max(1, Math.round(e.len / 7));
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        col.box(e.a[0] + (e.c[0] - e.a[0]) * t + e.nx * (f.balcony.off - 0.15), H / 2, e.a[1] + (e.c[1] - e.a[1]) * t + e.nz * (f.balcony.off - 0.15), 0.3, H, 0.3, e.rot);
      }
    }
  }
  if (f.eave) ring(P(B, f.eave.color), pts, f.eave.off, H - 0.16, H + 0.06);
  if (f.pilaster) {
    const g = P(B, f.pilaster.color);
    const { w, d, mid } = f.pilaster;
    for (const e of E) {
      if (e.len < 2.5) continue;
      const n = e.bays * (mid ? 2 : 1);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        g.box(e.a[0] + (e.c[0] - e.a[0]) * t + e.nx * (d / 2), H / 2 + 0.25, e.a[1] + (e.c[1] - e.a[1]) * t + e.nz * (d / 2), w, H - 0.5, d, e.rot);
      }
    }
  }
  if (f.chajja) {
    const g = P(B, f.chajja.color);
    const { d, w, y } = f.chajja;
    for (const e of E) {
      if (e.len < 2.5) continue;
      const bw = e.len / e.bays;
      for (let k = 0; k < e.bays; k++) {
        const t = (k + 0.5) / e.bays;
        const x = e.a[0] + (e.c[0] - e.a[0]) * t + e.nx * (d / 2),
          z = e.a[1] + (e.c[1] - e.a[1]) * t + e.nz * (d / 2);
        for (let lv = 0; lv < L; lv++) g.box(x, (lv + y) * LH, z, bw * w, 0.09, d, e.rot);
      }
    }
  }
  if (f.roofClutter && b.area > 180) {
    // stair-head room and black PVC water tanks, as on every flat roof in Bengal
    const wall = P(B, FACADES[style]?.wall ?? "#e8e0cc");
    const tank = P(B, "#1b1b1d");
    const spot = (clear: number): P2 | null => {
      for (let tries = 0; tries < 40; tries++) {
        const x = b.box.minX + rand() * (b.box.maxX - b.box.minX),
          z = b.box.minZ + rand() * (b.box.maxZ - b.box.minZ);
        if (pointInPoly(x, z, pts) && distToPolyline(x, z, pts, true) > clear) return [x, z];
      }
      return null;
    };
    const rot = E.length ? E.reduce((m, e) => (e.len > m.len ? e : m)).rot : 0;
    const heads = Math.min(3, Math.max(1, Math.round(b.area / 1400)));
    for (let i = 0; i < heads; i++) {
      const s = spot(3.2);
      if (!s) break;
      wall.box(s[0], H + 1.5, s[1], 4.2, 3, 3.4, rot);
      B.trim.box(s[0], H + 3.08, s[1], 4.8, 0.16, 4, rot);
      // a pair of tanks on the stair-head roof
      for (const o of [-1, 1]) tank.prism(s[0] + Math.cos(rot) * o * 1.1, s[1] - Math.sin(rot) * o * 1.1, 0.72, H + 3.16, H + 4.5, 10);
    }
    const tanks = Math.min(5, Math.round(b.area / 700));
    for (let i = 0; i < tanks; i++) {
      const s = spot(2);
      if (!s) break;
      B.trim.box(s[0], H + 0.3, s[1], 1.7, 0.6, 1.7, rot);
      tank.prism(s[0], s[1], 0.72, H + 0.6, H + 1.95, 10);
      tank.prism(s[0], s[1], 0.3, H + 1.95, H + 2.08, 8);
    }
  }
}

function addBuilding(B: Builders, b: Building, rand: () => number) {
  const style = b.meta.style;
  const H = b.height;
  const pts = b.pts;
  const isSPM = b.name.toLowerCase().includes("spm") || b.name.includes("1000");
  const innerCourtyard: P2[] | null = isSPM
    ? pts.map((p) => [
        b.center[0] + (p[0] - b.center[0]) * 0.46,
        b.center[1] + (p[1] - b.center[1]) * 0.46,
      ])
    : null;

  if (!B.facades.has(style)) B.facades.set(style, new GeoBuilder());
  {
    // every building weathers a little differently: nudge brightness and warmth per building
    const fb = B.facades.get(style)!;
    const v = 0.9 + rand() * 0.1,
      warm = (rand() - 0.5) * 0.05;
    fb.tint(v + warm, v, v - warm);
    facadeWalls(fb, pts, H, b.meta.levels, BAY[style], rand);

    // If hollow quadrangle (SPM Hall): build inner facade walls overlooking the courtyard!
    if (innerCourtyard) {
      facadeWalls(fb, innerCourtyard, H, b.meta.levels, BAY[style], rand);
    }
  }
  addDetails(B, b, rand);

  // Roof: if courtyard exists, cut the inner hole using earcut holes triangulation!
  if (innerCourtyard) {
    B.roof.poly(pts, H, 5, [innerCourtyard]);
  } else {
    B.roof.poly(pts, H, 5);
  }
  // parapet
  const isGothic = style === "gothic" || style === "gothicpink";
  const heritage = isGothic || style === "workshop" || style === "slater";
  // masonry colour of turrets, battlements and buttresses for the three Gothic-revival treatments
  const G = style === "gothic" ? B.buff : style === "gothicpink" ? P(B, "#d6a394") : style === "slater" ? B.red : B.trim;
  const accent = heritage ? G : style === "tower" || style === "hostel" || style === "colonial" || style === "hallred" ? B.red : B.trim;
  const flatTop = !!FEATS[style]?.eave || style === "modern" || style === "williams" || style === "main";
  (heritage ? G : B.trim).extrude(pts, H, H + (heritage ? 0.5 : 0.9));
  // plinth and cornice bands
  const plinth = offsetPoly(pts, 0.18);
  B.trim.extrude(plinth, 0, 0.55);
  B.trim.poly(plinth, 0.55, 4, [pts]);
  if (!flatTop) {
    const cor = offsetPoly(pts, 0.4);
    accent.extrude(cor, H - 0.3, H + 0.12);
    accent.poly(cor, H + 0.12, 4, [pts]);
    accent.poly(cor, H - 0.3, 4, [pts]);
  }
  if (heritage) {
    // Octagonal crenellated corner turrets and battlements, as on the old Bishop's College
    // buildings (references/madhusudan-bhavan).
    const sign = signedArea(pts) > 0 ? 1 : -1;
    const turret = (x: number, z: number, r: number, top: number) => {
      G.prism(x, z, r, 0, top, 8, Math.PI / 8);
      G.prism(x, z, r + 0.16, top - 0.5, top - 0.25, 8, Math.PI / 8);
      for (let k = 0; k < 8; k += 2) {
        const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
        G.box(x + Math.cos(a) * r * 0.82, top + 0.3, z + Math.sin(a) * r * 0.82, 0.5, 0.6, 0.5, -a);
      }
    };
    for (let i = 0; i < pts.length; i++) {
      const p = pts[(i + pts.length - 1) % pts.length];
      const c = pts[i];
      const q = pts[(i + 1) % pts.length];
      const cross = ((c[0] - p[0]) * (q[1] - c[1]) - (c[1] - p[1]) * (q[0] - c[0])) * sign;
      if (cross > 0.5) {
        turret(c[0], c[1], style === "slater" ? 0.75 : 1.15, H + 2.4);
        if (!isGothic) {
          // conical spirelets on the Workshop turrets / pinnacles on Slater Hall
          G.prism(c[0], c[1], 0.7, H + 2.4, H + 3.3, 8);
          G.prism(c[0], c[1], 0.42, H + 3.3, H + 4.3, 8);
          G.prism(c[0], c[1], 0.16, H + 4.3, H + 5.4, 6);
        }
      }
    }
    if (!isGothic) {
      // stepped buttresses on every bay line (official photos of the Workshop and Slater Hall)
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i],
          c = pts[(i + 1) % pts.length];
        const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (len < 4) continue;
        const bays = Math.max(1, Math.round(len / BAY[style]));
        const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
        let nx = (c[1] - a[1]) / len,
          nz = -(c[0] - a[0]) / len;
        if (pointInPoly((a[0] + c[0]) / 2 + nx, (a[1] + c[1]) / 2 + nz, pts)) {
          nx = -nx;
          nz = -nz;
        }
        for (let k = 1; k < bays; k++) {
          const t = k / bays;
          const x = a[0] + (c[0] - a[0]) * t,
            z = a[1] + (c[1] - a[1]) * t;
          G.box(x + nx * 0.45, H * 0.36, z + nz * 0.45, 0.7, H * 0.72, 0.9, rot);
          G.box(x + nx * 0.25, H * 0.5 + H * 0.36, z + nz * 0.25, 0.6, H * 0.28 + 0.4, 0.5, rot);
        }
      }
    }
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        c = pts[(i + 1) % pts.length];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const n = Math.floor(len / 1.6);
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      for (let k = 1; k < n; k += 1) {
        const t = k / n;
        G.box(a[0] + (c[0] - a[0]) * t, H + 0.8, a[1] + (c[1] - a[1]) * t, 0.8, 0.7, 0.35, rot);
      }
    }
    if (b.name === "Madhusudan Bhavan") {
      // three-storey gatehouse with twin turrets on the side facing the Oval (north)
      let best = -1,
        bestN = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i],
          c = pts[(i + 1) % pts.length];
        const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
        const mz = (a[1] + c[1]) / 2 - len * 0.01;
        if (len > 15 && mz < bestN) {
          bestN = mz;
          best = i;
        }
      }
      if (best >= 0) {
        const a = pts[best],
          c = pts[(best + 1) % pts.length];
        const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
        const ux = (c[0] - a[0]) / len,
          uz = (c[1] - a[1]) / len;
        let nx = uz,
          nz = -ux;
        const mx = (a[0] + c[0]) / 2,
          mz = (a[1] + c[1]) / 2;
        if (pointInPoly(mx + nx, mz + nz, pts)) {
          nx = -nx;
          nz = -nz;
        }
        const W = 9,
          D = 3.2,
          GH = H + 4.6;
        const corner = (su: number, sn: number): P2 => [mx + ux * su * (W / 2) + nx * sn, mz + uz * su * (W / 2) + nz * sn];
        const ring4 = [corner(-1, -1.5), corner(1, -1.5), corner(1, D), corner(-1, D)];
        const g = B.facades.get("gothic")!;
        for (let i = 0; i < 4; i++) g.wall(ring4[i], ring4[(i + 1) % 4], 0, GH, [0.25, 0, 0.75, 0.75]);
        B.roof.poly(ring4, GH, 5);
        G.extrude(ring4, GH, GH + 0.5);
        for (let k = -3; k <= 3; k++) G.box(mx + ux * k * 1.25 + nx * D, GH + 0.85, mz + uz * k * 1.25 + nz * D, 0.7, 0.7, 0.35, -Math.atan2(uz, ux));
        turret(...corner(-1, D), 1.45, GH + 3.2);
        turret(...corner(1, D), 1.45, GH + 3.2);
        // terracotta string courses, a hood over the doorway and bands round the turrets
        const TC = P(B, "#b8683c");
        for (const y of [H * 0.5, H, GH - 0.25]) ring(TC, ring4, 0.1, y - 0.11, y + 0.11);
        for (const su of [-1, 1]) for (const y of [H * 0.5, H, GH - 0.25, GH + 2.3]) TC.prism(...corner(su, D), 1.58, y - 0.1, y + 0.1, 8, Math.PI / 8);
        {
          const r0 = Math.atan2(nx, nz);
          const ox = mx + nx * (D + 0.14),
            oz = mz + nz * (D + 0.14);
          for (const sgn of [-1, 1]) {
            // two leaning members make the pointed arch over the door
            const g = new THREE.BoxGeometry(2.5, 0.3, 0.22);
            const m = new THREE.Matrix4().compose(new THREE.Vector3(ox + ux * sgn * 0.98, 5.05, oz + uz * sgn * 0.98), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r0, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -sgn * 0.62 * Math.sign(ux * Math.cos(r0) - uz * Math.sin(r0) || 1)))), new THREE.Vector3(1, 1, 1));
            TC.add(g, m);
            TC.box(ox + ux * sgn * 1.95, 2.2, oz + uz * sgn * 1.95, 0.3, 4.4, 0.22, r0);
          }
        }
        // great pointed doorway
        const rot = Math.atan2(nx, nz);
        B.dark.box(mx + nx * (D + 0.05), 2.1, mz + nz * (D + 0.05), 3.4, 4.2, 0.12, rot);
        G.box(mx + nx * (D + 0.08), 4.5, mz + nz * (D + 0.08), 4.4, 0.5, 0.25, rot);
        for (let s = 0; s < 3; s++) G.box(mx + nx * (D + 0.5 + s * 0.4), 0.36 - s * 0.12, mz + nz * (D + 0.5 + s * 0.4), 5.4, 0.14, 0.9, rot);
        B.collider.extrude(ring4, -1, GH);
      }
    }
  }
  if (style === "industrial") {
    // north-light (saw-tooth) roof monitors
    const cx = b.center[0],
      cz = b.center[1];
    const w = b.box.maxX - b.box.minX,
      d = b.box.maxZ - b.box.minZ;
    const n = Math.max(2, Math.floor(w / 9));
    for (let k = 0; k < n; k++) {
      const x = b.box.minX + ((k + 0.5) / n) * w;
      if (!pointInPoly(x, cz, pts)) continue;
      B.roof.box(x, H + 0.9, cz, (w / n) * 0.55, 1.8, d * 0.55, 0);
    }
    void cx;
  }
  // door, canopy and entrance steps
  const e = ENTRANCES.get(b.name);
  if (e && style !== "tower") {
    const rot = Math.atan2(e.normal[0], e.normal[1]);
    const big = style === "main";
    const dw = big ? 3 : 1.8,
      dh = big ? 3.6 : 2.5;
    B.dark.box(e.pos[0] + e.normal[0] * 0.06, dh / 2 + 0.3, e.pos[1] + e.normal[1] * 0.06, dw, dh, 0.14, rot);
    B.trim.box(e.pos[0] + e.normal[0] * 0.08, dh + 0.55, e.pos[1] + e.normal[1] * 0.08, dw + 0.8, 0.5, 0.3, rot);
    if (["colonial", "hostel", "williams", "institutional", "hallred", "hostel14", "hostel15", "bighostel", "wolfenden", "guest", "finblock"].includes(style)) {
      // projecting entrance canopy on two posts, as on Sen, Williams and Wolfenden halls
      const cw = dw + 3.2;
      const canopy = style === "williams" ? P(B, "#58b77f") : style === "guest" || style === "finblock" || style === "institutional" ? P(B, FACADES[style].trim) : B.red;
      canopy.box(e.pos[0] + e.normal[0] * 1.6, dh + 0.75, e.pos[1] + e.normal[1] * 1.6, cw, 0.32, 3.2, rot);
      for (const o of [-cw / 2 + 0.3, cw / 2 - 0.3]) B.trim.box(e.pos[0] + e.normal[0] * 2.9 - e.normal[1] * o, (dh + 0.6) / 2, e.pos[1] + e.normal[1] * 2.9 + e.normal[0] * o, 0.3, dh + 0.6, 0.3, rot);
    }
    for (let s = 0; s < 2; s++) B.trim.box(e.pos[0] + e.normal[0] * (0.7 + s * 0.45), 0.3 - s * 0.15 - 0.02, e.pos[1] + e.normal[1] * (0.7 + s * 0.45), dw + 2.2, 0.16, 1.5, rot);
    if (style === "main") {
      // Projecting entrance block with the red-brown signboard (official photo: main building
      // viewed from the Parade Ground).
      const px = -e.normal[1],
        pz = e.normal[0];
      const bw = 17,
        bd = 7.5,
        bh = levelHeight(style) * 2 + 1.1;
      const W = P(B, FACADES.main.wall);
      const at = (along: number, out: number): [number, number] => [e.pos[0] + px * along + e.normal[0] * out, e.pos[1] + pz * along + e.normal[1] * out];
      const cx = at(0, bd / 2)[0],
        cz = at(0, bd / 2)[1];
      const porch = 4.2; // clear height of the open ground-floor porch
      // upper storey: a solid cream box carried on columns
      W.box(cx, (bh + porch) / 2, cz, bw, bh - porch, bd, rot);
      B.trim.box(cx, bh + 0.12, cz, bw + 0.5, 0.24, bd + 0.5, rot); // coping
      B.trim.box(cx, porch - 0.1, cz, bw + 0.3, 0.2, bd + 0.3, rot);
      // terracotta signboard (lettering is drawn by <MainSign>)
      const [sgx, sgz] = at(0, bd + 0.06);
      P(B, "#b4502e").box(sgx, porch + 1.75, sgz, bw - 3, 2.5, 0.16, rot);
      // row of small square windows above the board, in orange frames
      for (let k = -3; k <= 3; k++) {
        const [wx, wz] = at(k * 2.05, bd + 0.05);
        P(B, "#c8642f").box(wx, bh - 1.05, wz, 1.15, 1.15, 0.1, rot);
        B.dark.box(wx + e.normal[0] * 0.04, bh - 1.05, wz + e.normal[1] * 0.04, 0.85, 0.85, 0.1, rot);
      }
      // side walls of the upper storey get windows too
      for (const sgn of [-1, 1]) for (const o of [1.8, 4.6]) {
        const [wx, wz] = at(sgn * (bw / 2 + 0.03), o);
        B.dark.box(wx, porch + 2.2, wz, 0.1, 1.6, 1.3, rot);
      }
      // columns
      for (const o of [-bw / 2 + 0.5, -3.4, 3.4, bw / 2 - 0.5]) {
        for (const out of [bd - 0.45, bd / 2]) {
          const [x, z] = at(o, out);
          W.box(x, porch / 2, z, 0.7, porch, 0.7, rot);
          B.collider.box(x, 2, z, 0.8, 4, 0.8, rot);
        }
      }
      // collapsible iron gate across the doorway
      const [gx, gz] = at(0, 0.5);
      B.dark.box(gx, 1.9, gz, 5.6, 3.4, 0.08, rot);
    } else if (big) {
      // columned portico
      const ph = Math.min(H, levelHeight(style) * 2) - 0.4;
      const depth = 4;
      const px = -e.normal[1],
        pz = e.normal[0]; // along the facade
      const cols = [-4.5, -1.9, 1.9, 4.5];
      for (const o of cols) {
        const x = e.pos[0] + e.normal[0] * depth + px * o;
        const z = e.pos[1] + e.normal[1] * depth + pz * o;
        B.trim.box(x, ph / 2, z, 0.62, ph, 0.62, rot);
        B.trim.box(x, 0.3, z, 0.95, 0.6, 0.95, rot);
        B.trim.box(x, ph - 0.2, z, 0.9, 0.4, 0.9, rot);
        B.collider.box(x, ph / 2, z, 0.7, ph, 0.7, rot);
      }
      const mx = e.pos[0] + e.normal[0] * (depth / 2 + 0.2),
        mz = e.pos[1] + e.normal[1] * (depth / 2 + 0.2);
      B.trim.box(mx, ph + 0.35, mz, 10.6, 0.7, depth + 1, rot);
      B.trim.box(mx, ph + 0.95, mz, 10, 0.5, depth + 0.4, rot);
    }
  }
  if ((b.name === "Macdonald Hall" || b.name === "Sen Hall") && e) {
    // Round stair drum over the entrance: cream on Macdonald, pale green on Sen Hall (official photos).
    const sen = b.name === "Sen Hall";
    const R = sen ? 4.2 : 3.4;
    const cx = e.pos[0] + e.normal[0] * (R * 0.35),
      cz = e.pos[1] + e.normal[1] * (R * 0.35);
    const drum = P(B, sen ? "#cfe2cc" : "#f2e4cc");
    drum.prism(cx, cz, R, 3.2, H + 1.1, 20);
    P(B, sen ? "#8a3128" : "#7a2a22").prism(cx, cz, R + 0.35, H + 1.1, H + 1.3, 20);
    P(B, sen ? "#8a3128" : "#7a2a22").prism(cx, cz, R + 0.5, 3.0, 3.2, 20);
    const base = Math.atan2(e.normal[0], e.normal[1]);
    for (let lv = 1; lv < b.meta.levels; lv++)
      for (let k = -2; k <= 2; k++) {
        const a = base + k * 0.42;
        B.dark.box(cx + Math.sin(a) * (R - 0.02), lv * (H / b.meta.levels) + 1.75, cz + Math.cos(a) * (R - 0.02), 0.95, 1.5, 0.1, a);
      }
    for (const k of [-1, 1]) {
      const a = base + k * 0.75;
      drum.box(cx + Math.sin(a) * (R - 0.25), 1.6, cz + Math.cos(a) * (R - 0.25), 0.45, 3.2, 0.45, a);
    }
    B.collider.prism(cx, cz, R, 3, H, 10);
  }
  if (b.name === "Sister Nivedita Ladies' Hostel") {
    // stepped massing: a set-back top storey (official photo)
    const inset = offsetPoly(pts, -3.2);
    const LH = H / b.meta.levels;
    facadeWalls(B.facades.get(style)!, inset, LH, 1, BAY[style], rand);
    const fb = B.facades.get(style)!;
    // lift the walls just added: facadeWalls builds from y = 0
    for (let i = fb.pos.length - inset.length * 12 + 1; i < fb.pos.length; i += 3) fb.pos[i] += H;
    B.roof.poly(inset, H + LH, 5);
    B.red.extrude(offsetPoly(inset, 0.3), H + LH - 0.2, H + LH + 0.1);
    B.trim.extrude(inset, H + LH, H + LH + 0.7);
  }
  if (b.name === "Ramanujan Central Library" && e) {
    // Entrance composition from the reference thumbnails (references/ramanujan-central-library):
    // glass curtain wall over the doors, plum sign band and upper fascia, a tall cream block to the
    // right with a glazed slot, and a single-storey quarter-round wing to the left.
    const rot = Math.atan2(e.normal[0], e.normal[1]);
    const px = -e.normal[1],
      pz = e.normal[0];
    const at = (along: number, out: number): [number, number] => [e.pos[0] + px * along + e.normal[0] * out, e.pos[1] + pz * along + e.normal[1] * out];
    const [gx, gz] = at(0, 0.25);
    B.glass.box(gx, 3.9 + (H - 5.4) / 2, gz, 10, H - 5.4, 0.3, rot); // curtain wall
    for (let k = -2; k <= 2; k++) B.trim.box(...at(k * 2, 0.42).slice(0, 1) as [number], 3.9 + (H - 5.4) / 2, at(k * 2, 0.42)[1], 0.08, H - 5.4, 0.06, rot);
    const [sx, sz] = at(0, 0.9);
    B.red.box(sx, 3.35, sz, 10.6, 1.1, 1.6, rot); // sign band doubling as door canopy
    const [fx, fz] = at(0, 0.5);
    B.red.box(fx, H - 0.9, fz, 10.6, 1.3, 0.8, rot); // upper fascia
    const [dx, dz] = at(0, 0.3);
    B.glass.box(dx, 1.45, dz, 6, 2.7, 0.2, rot); // glazed doors
    const [tx, tz] = at(-9, 1.2);
    B.trim.box(tx, (H + 1.6) / 2, tz, 7.5, H + 1.6, 3.4, rot); // tall block
    const [wx, wz] = at(-9, 2.95);
    B.glass.box(wx, H * 0.62, wz, 2.4, H * 0.55, 0.1, rot);
    B.collider.box(tx, (H + 1.6) / 2, tz, 7.5, H + 1.6, 3.4, rot);
    const [cx, cz] = at(10, 1.5);
    B.trim.prism(cx, cz, 6.2, 0, 3.9, 20); // curved single-storey wing
    B.trim.prism(cx, cz, 6.5, 3.9, 4.15, 20);
    for (let k = -2; k <= 2; k++) {
      const a = rot + k * 0.28;
      B.glass.box(cx + Math.sin(a) * 6.22, 2.1, cz + Math.cos(a) * 6.22, 1.5, 1.3, 0.08, a);
    }
    B.collider.prism(cx, cz, 6.3, 0, 4.1, 12);
  }
  if (b.name === "Science & Technology Building" && e) {
    // red ribbed dome over the main entrance and the terracotta stair tower at the end of the block
    const rot = Math.atan2(e.normal[0], e.normal[1]);
    const dome = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(e.pos[0] + e.normal[0] * 4.5, 3.4, e.pos[1] + e.normal[1] * 4.5), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(9, 4.2, 6.5));
    B.red.add(dome, m);
    B.trim.box(e.pos[0] + e.normal[0] * 4.5, 1.7, e.pos[1] + e.normal[1] * 4.5, 17, 3.4, 8.6, rot);
    for (let k = -3; k <= 3; k++) B.dark.box(e.pos[0] + e.normal[0] * 8.82 - e.normal[1] * k * 2.2, 1.6, e.pos[1] + e.normal[1] * 8.82 + e.normal[0] * k * 2.2, 1.6, 2.6, 0.06, rot);
    B.collider.box(e.pos[0] + e.normal[0] * 4.5, 3.6, e.pos[1] + e.normal[1] * 4.5, 17, 7.2, 8.6, rot);
    // stair tower: at the footprint end furthest "left" of the entrance
    const px = -e.normal[1],
      pz = e.normal[0];
    let far = pts[0],
      best = -Infinity;
    for (const q of pts) {
      const d = (q[0] - e.pos[0]) * px + (q[1] - e.pos[1]) * pz + ((q[0] - b.center[0]) * e.normal[0] + (q[1] - b.center[1]) * e.normal[1]) * 0.5;
      if (d > best) {
        best = d;
        far = q;
      }
    }
    const tx = far[0] + px * 2.5 + e.normal[0] * 1.5,
      tz = far[1] + pz * 2.5 + e.normal[1] * 1.5;
    B.red.box(tx, (H + 3) / 2, tz, 8, H + 3, 9, rot);
    for (let lv = 0; lv < b.meta.levels; lv++) for (const o of [-2, 2]) B.dark.box(tx + e.normal[0] * 4.52 + px * o, lv * levelHeight(style) + 2, tz + e.normal[1] * 4.52 + pz * o, 1.5, 1.5, 0.06, rot);
    B.collider.box(tx, (H + 3) / 2, tz, 8, H + 3, 9, rot);
  }
  B.collider.extrude(pts, -1, H);
  B.collider.poly(pts, H, 4);
}

/** White lettering on the Main Building's terracotta signboard. */
function MainSign() {
  const e = ENTRANCES.get("Main Academic Building");
  const tex = useMemo(() => textTexture("INDIAN INSTITUTE OF ENGINEERING SCIENCE AND TECHNOLOGY, SHIBPUR", { w: 2048, h: 320, bg: "#b4502e", fg: "#fbf3e4", font: 64, border: "", sub: "भारतीय अभियांत्रिकी विज्ञान एवं प्रौद्योगिकी संस्थान, शिबपुर" }), []);
  if (!e) return null;
  return (
    <mesh position={[e.pos[0] + e.normal[0] * 7.66, 5.95, e.pos[1] + e.normal[1] * 7.66]} rotation={[0, Math.atan2(e.normal[0], e.normal[1]), 0]}>
      <planeGeometry args={[13.6, 2.2]} />
      <meshStandardMaterial map={tex} roughness={0.85} />
    </mesh>
  );
}

function NameBoard({ b }: { b: Building }) {
  const e = ENTRANCES.get(b.name);
  const tex = useMemo(() => textTexture(b.name.toUpperCase(), { w: 512, h: 112, sub: b.meta.verification === "approx" ? "approximate / unverified" : undefined }), [b]);
  if (!e) return null;
  const px = -e.normal[1],
    pz = e.normal[0];
  const x = e.pos[0] + e.normal[0] * 6.5 + px * 6.5;
  const z = e.pos[1] + e.normal[1] * 6.5 + pz * 6.5;
  const rot = Math.atan2(e.normal[0], e.normal[1]);
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      {[-1.35, 1.35].map((o) => (
        <mesh key={o} position={[o, 0.8, 0]} material={M.iron} castShadow>
          <boxGeometry args={[0.09, 1.6, 0.09]} />
        </mesh>
      ))}
      <mesh position={[0, 1.45, 0.05]}>
        <planeGeometry args={[3, 0.66]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.45, -0.05]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[3, 0.66]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.45, 0]} material={M.iron}>
        <boxGeometry args={[3.08, 0.74, 0.06]} />
      </mesh>
    </group>
  );
}

/**
 * Baked ambient occlusion: a soft dark skirt on the ground around every footprint and a
 * grime gradient up the first metre of wall. It reads as contact shadow / AO at no
 * post-processing cost, so it works on every quality tier.
 */
function contactAO(buildings: Building[]) {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], a0: number, a1: number) => {
    const i = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    col.push(0, 0, 0, a0, 0, 0, 0, a0, 0, 0, 0, a1, 0, 0, 0, a1);
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (const b of buildings) {
    const out = offsetPoly(b.pts, 2.6);
    const skin = offsetPoly(b.pts, 0.03);
    const n = b.pts.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      quad([b.pts[i][0], 0.075, b.pts[i][1]], [b.pts[j][0], 0.075, b.pts[j][1]], [out[j][0], 0.075, out[j][1]], [out[i][0], 0.075, out[i][1]], 0.5, 0);
      quad([skin[i][0], 0.56, skin[i][1]], [skin[j][0], 0.56, skin[j][1]], [skin[j][0], 2.4, skin[j][1]], [skin[i][0], 2.4, skin[i][1]], 0.3, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

/** All campus buildings, merged into one mesh per facade style (+ shared roof/trim meshes). */
export function Buildings() {
  const built = useMemo(() => {
    const B = newBuilders();
    const rand = rng(1856);
    // Buildings with a GLB override keep their collider here but are drawn by ModelOverrides
    // (which falls back to <ProceduralBuilding> if the file is missing).
    const hidden = newBuilders(B.collider);
    for (const b of BUILDINGS) {
      if (b.meta.custom) continue; // dedicated component
      addBuilding(b.meta.model ? hidden : B, b, rand);
    }
    return {
      facades: [...B.facades.entries()].map(([style, g]) => ({ style: style as BuildingStyle, geo: g.build() })),
      roof: B.roof.build(),
      trim: B.trim.build(),
      red: B.red.build(),
      buff: B.buff.build(),
      glass: B.glass.build(),
      dark: B.dark.build(),
      paint: [...B.paint.entries()].map(([color, g]) => ({ color, geo: g.build() })),
      collider: B.collider.trimesh(),
      ao: contactAO(BUILDINGS.filter((b) => !b.meta.custom)),
    };
  }, []);
  const aoMat = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), []);

  return (
    <group>
      {built.facades.map((f) => (
        <mesh key={f.style} geometry={f.geo} material={facadeMaterial(f.style)} castShadow receiveShadow />
      ))}
      <mesh geometry={built.roof} material={M.roof} castShadow receiveShadow />
      <mesh geometry={built.trim} material={M.trim} castShadow receiveShadow />
      <mesh geometry={built.red} material={M.redTrim} castShadow receiveShadow />
      <mesh geometry={built.buff} material={M.buff} castShadow receiveShadow />
      <mesh geometry={built.glass} material={M.glass} />
      {built.paint.map((p) => (
        <mesh key={p.color} geometry={p.geo} material={paintMaterial(p.color)} castShadow receiveShadow />
      ))}
      {/* LibrarySign and MainSign are rendered in their dedicated building components */}
      <mesh geometry={built.dark} material={M.dark} />
      <mesh geometry={built.ao} material={aoMat} renderOrder={2} />
      {BUILDINGS.filter((b) => !b.meta.custom).map((b) => (
        <NameBoard key={b.id} b={b} />
      ))}
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={built.collider} />
      </RigidBody>
    </group>
  );
}

/** White lettering on the Library's plum sign band, as in the reference photos. */
function LibrarySign() {
  const e = ENTRANCES.get("Ramanujan Central Library");
  const tex = useMemo(() => textTexture("RAMANUJAN CENTRAL LIBRARY", { w: 1024, h: 100, bg: "#8f3128", fg: "#f4f1ea", font: 60, border: "" }), []);
  if (!e) return null;
  return (
    <mesh position={[e.pos[0] + e.normal[0] * 1.72, 3.35, e.pos[1] + e.normal[1] * 1.72]} rotation={[0, Math.atan2(e.normal[0], e.normal[1]), 0]}>
      <planeGeometry args={[9.6, 0.9]} />
      <meshStandardMaterial map={tex} roughness={0.8} />
    </mesh>
  );
}

const CONTEXT_PAINT: [number, number, number][] = [
  [1, 0.97, 0.9], [0.98, 0.93, 0.74], [0.96, 0.84, 0.8], [0.82, 0.9, 0.95], [0.84, 0.93, 0.84], [0.93, 0.93, 0.93], [0.95, 0.86, 0.7], [0.8, 0.8, 0.78], [0.98, 0.9, 0.82], [0.88, 0.85, 0.95],
];

/** Off-campus Shibpur buildings: plain backdrop blocks from OSM footprints, no collision. */
export function ContextBuildings() {
  const geo = useMemo(() => {
    const walls = new GeoBuilder();
    const roof = new GeoBuilder();
    const tanks = new GeoBuilder();
    const rand = rng(77);
    for (const b of CONTEXT_BUILDINGS) {
      const levels = b.levels ?? 2 + Math.floor(rand() * 3);
      const H = levels * 3.2;
      // Shibpur's houses are painted every colour going; faded by sun and rain
      const hue = CONTEXT_PAINT[Math.floor(rand() * CONTEXT_PAINT.length)];
      const fade = 0.86 + rand() * 0.18;
      walls.tint(hue[0] * fade, hue[1] * fade, hue[2] * fade);
      facadeWalls(walls, b.pts, H, levels, BAY.context, rand);
      roof.poly(b.pts, H, 5);
    }
    // houses lining the streets that OSM maps without buildings
    for (const hse of FILL_HOUSES) {
      const H = hse.levels * 3.1 + rand() * 0.5;
      const hue = CONTEXT_PAINT[Math.floor(rand() * CONTEXT_PAINT.length)];
      const fade = 0.86 + rand() * 0.18;
      walls.tint(hue[0] * fade, hue[1] * fade, hue[2] * fade);
      facadeWalls(walls, hse.pts, H, hse.levels, BAY.context, rand);
      roof.poly(hse.pts, H, 5);
      walls.extrude(offsetPoly(hse.pts, 0.02), H, H + 0.7, 400); // parapet
      if (rand() < 0.5) {
        // stair-head room, usually with a water tank on it
        const [ax, az] = hse.pts[0],
          [bx, bz] = hse.pts[2];
        const mx = ax + (bx - ax) * 0.3,
          mz = az + (bz - az) * 0.3;
        walls.box(mx, H + 1.25, mz, 2.6, 2.5, 2.6, -Math.atan2(hse.pts[1][1] - az, hse.pts[1][0] - ax), 400);
        if (rand() < 0.7) tanks.prism(mx, mz, 0.6, H + 2.5, H + 3.6, 8);
      }
    }
    return { walls: walls.build(), roof: roof.build(), tanks: tanks.build() };
  }, []);
  return (
    <group>
      <mesh geometry={geo.walls} material={facadeMaterial("context")} castShadow />
      <mesh geometry={geo.roof} material={M.roof} />
      <mesh geometry={geo.tanks} material={paintMaterial("#1b1b1d")} />
    </group>
  );
}

/** One building on its own (visual only) – the graceful fallback for a failed GLB override. */
export function ProceduralBuilding({ b }: { b: Building }) {
  const built = useMemo(() => {
    const B = newBuilders();
    addBuilding(B, b, rng(b.id));
    return { facade: B.facades.get(b.meta.style)!.build(), roof: B.roof.build(), trim: B.trim.build(), red: B.red.build(), paint: [...B.paint.entries()].map(([color, g]) => ({ color, geo: g.build() })) };
  }, [b]);
  return (
    <group>
      <mesh geometry={built.facade} material={facadeMaterial(b.meta.style)} castShadow receiveShadow />
      <mesh geometry={built.roof} material={M.roof} castShadow />
      <mesh geometry={built.trim} material={M.trim} castShadow />
      <mesh geometry={built.red} material={M.redTrim} castShadow />
      {built.paint.map((p) => (
        <mesh key={p.color} geometry={p.geo} material={paintMaterial(p.color)} castShadow />
      ))}
    </group>
  );
}
