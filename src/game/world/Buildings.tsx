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
import { brickTexture, textTexture } from "@/lib/textures";
import { M, facadeMaterial, paintMaterial } from "./materials";

const BAY: Record<string, number> = { main: 3.8, colonial: 3.4, gothic: 4.4, modern: 4.2, hostel: 3.2, institutional: 3.6, industrial: 5, library: 4.2, williams: 4, workshop: 5.2, slater: 4.6, hallred: 3.4, hostel14: 3.4, whitewash: 3.8, tower: 5, context: 3.6, finblock: 4, itmanagement: 3.8, gothicpink: 4.4, wolfenden: 3.4, hostel15: 3.4, bighostel: 6.5, guest: 4, gymnasium: 4.4, institutehall: 4.2, annex: 4.2 };
const SNT_ENTRY_WIDTH = 20;
const SNT_ENTRY_DEPTH = 8.4;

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

function edgeLengthAt(pts: P2[], position: P2) {
  let nearest = Infinity;
  let length = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      c = pts[(i + 1) % pts.length];
    const distance = Math.hypot((a[0] + c[0]) / 2 - position[0], (a[1] + c[1]) / 2 - position[1]);
    if (distance < nearest) {
      nearest = distance;
      length = Math.hypot(c[0] - a[0], c[1] - a[1]);
    }
  }
  return length;
}

function annexFront(b: Building) {
  const e = ENTRANCES.get(b.name);
  if (!e) return null;
  const frontageWidth = edgeLengthAt(b.pts, e.pos);
  const px = -e.normal[1],
    pz = e.normal[0];
  const at = (along: number, out: number): P2 => [e.pos[0] + px * along + e.normal[0] * out, e.pos[1] + pz * along + e.normal[1] * out];
  const wingDepth = 6.2;
  const wingWidth = Math.min(13, frontageWidth * 0.52);
  const towerRadius = Math.min(3.8, frontageWidth * 0.2);
  return {
    at,
    rot: Math.atan2(e.normal[0], e.normal[1]),
    wingAlong: frontageWidth * 0.23,
    wingDepth,
    wingOut: wingDepth / 2 - 0.15,
    wingWidth,
    towerAlong: -frontageWidth / 2 + towerRadius,
    towerRadius,
  };
}

function addWilliamsRearCore(B: Builders, b: Building) {
  const e = ENTRANCES.get(b.name);
  if (!e) return;

  const nx = e.normal[0],
    nz = e.normal[1],
    px = -nz,
    pz = nx;
  const frontDepth = Math.abs((e.pos[0] - b.center[0]) * nx + (e.pos[1] - b.center[1]) * nz);
  const width = 9,
    projection = 4.4,
    overlap = 1.2,
    depth = projection + overlap,
    centerOut = frontDepth + (projection - overlap) / 2;
  const cx = b.center[0] - nx * centerOut,
    cz = b.center[1] - nz * centerOut,
    rot = Math.atan2(nx, nz);
  const H = b.height,
    floorHeight = H / b.meta.levels;
  const backPoint = (along: number, out: number): P2 => [cx + px * along - nx * out, cz + pz * along - nz * out];
  const wall = P(B, "#b9bdb3"),
    trim = P(B, "#82897c");

  wall.box(cx, H / 2, cz, width, H, depth, rot);
  B.collider.box(cx, H / 2, cz, width, H, depth, rot);
  wall.box(cx, H + 0.25, cz, width + 0.45, 0.5, depth + 0.45, rot);

  const faceOut = depth / 2 + 0.08;
  for (let floor = 0; floor < b.meta.levels; floor++) {
    const y = floor * floorHeight + floorHeight * 0.57;
    for (const along of [-2.45, 0, 2.45]) {
      const [x, z] = backPoint(along, faceOut);
      B.dark.box(x, y, z, 1.25, 1.55, 0.12, rot);
      trim.box(x, y + 0.83, z, 1.42, 0.1, 0.16, rot);
      trim.box(x, y - 0.83, z, 1.42, 0.1, 0.16, rot);
    }
    if (floor > 0) {
      const [x, z] = backPoint(0, faceOut);
      trim.box(x, floor * floorHeight, z, width + 0.2, 0.12, 0.16, rot);
    }
  }
  for (const along of [-width / 2 + 0.1, width / 2 - 0.1]) {
    const [x, z] = backPoint(along, faceOut);
    trim.box(x, H / 2, z, 0.24, H, 0.18, rot);
  }

  for (let floor = 1; floor < b.meta.levels; floor += 2) {
    const y = floor * floorHeight + 0.12;
    const [sx, sz] = backPoint(0, depth / 2 + 0.72);
    trim.box(sx, y, sz, width + 1, 0.22, 1.55, rot);
    B.collider.box(sx, y, sz, width + 1, 0.22, 1.55, rot);
    const railColor = P(B, "#747b70");
    const [rx, rz] = backPoint(0, depth / 2 + 1.42);
    railColor.box(rx, y + 0.52, rz, width + 1, 0.1, 0.1, rot);
    for (let along = -width / 2; along <= width / 2; along += 1.4) {
      const [x, z] = backPoint(along, depth / 2 + 1.42);
      railColor.box(x, y + 0.26, z, 0.07, 0.62, 0.07, rot);
    }
  }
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
  main: { chajja: { d: 0.5, w: 0.6, y: 0.835, color: "#e7d7a6" }, slab: { off: 0.1, h: 0.14, color: "#b26850" }, roofClutter: true },
  annex: { slab: { off: 0.12, h: 0.16, color: "#dedbd4" }, eave: { off: 0.45, color: "#dedbd4" }, roofClutter: false },
  institutehall: {
    pilaster: { w: 0.28, d: 0.18, color: "#c76140" },
    slab: { off: 0.16, h: 0.2, color: "#c76140" },
    chajja: { d: 0.28, w: 0.82, y: 0.86, color: "#a84d38" },
    eave: { off: 0.42, color: "#a84d38" },
    roofClutter: false,
  },
  finblock: { pilaster: { w: 0.24, d: 0.55, color: "#d2622b", mid: true }, slab: { off: 0.2, h: 0.22, color: "#f1e3b6" }, eave: { off: 0.7, color: "#f1e3b6" }, roofClutter: true },
  itmanagement: { slab: { off: 0.14, h: 0.18, color: "#b76a52" }, chajja: { d: 0.38, w: 0.72, y: 0.84, color: "#e7d7a6" }, eave: { off: 0.5, color: "#e7d7a6" }, roofClutter: true },
  modern: { slab: { off: 0.32, h: 0.2, color: "#aeb2b0" }, eave: { off: 0.6, color: "#aeb2b0" }, roofClutter: true },
  library: { slab: { off: 0.12, h: 0.16, color: "#e2ddd0" }, roofClutter: true },
  colonial: { pilaster: { w: 0.32, d: 0.14, color: "#8a3128" }, slab: { off: 0.2, h: 0.24, color: "#8a3128" }, eave: { off: 0.75, color: "#8a3128" }, roofClutter: true },
  hallred: { slab: { off: 0.16, h: 0.18, color: "#f2e4cc" }, eave: { off: 0.75, color: "#7a2a22" }, roofClutter: true },
  wolfenden: { slab: { off: 0.16, h: 0.18, color: "#f6ecd8" }, eave: { off: 0.7, color: "#8a4034" }, roofClutter: true },
  hostel: { slab: { off: 0.28, h: 0.26, color: "#8f3128" }, chajja: { d: 0.42, w: 0.62, y: 0.86, color: "#8f3128" }, eave: { off: 0.6, color: "#8f3128" }, roofClutter: true },
  hostel14: { balcony: { off: 1.15, h: 1.0, color: "#f08a3c", slab: "#f0e6d2" }, eave: { off: 1.25, color: "#f0e6d2" }, roofClutter: true },
  hostel15: { balcony: { off: 1.1, h: 0.95, color: "#f1c843", slab: "#d86a9a" }, eave: { off: 1.2, color: "#d86a9a" }, roofClutter: true },
  bighostel: { slab: { off: 0.16, h: 0.2, color: "#9b493e" }, pilaster: { w: 0.5, d: 0.45, color: "#9b493e" }, eave: { off: 0.55, color: "#f0ece5" }, roofClutter: false },
  williams: { slab: { off: 0.14, h: 0.16, color: "#b9bba8" }, eave: { off: 0.55, color: "#969a75" }, roofClutter: true },
  guest: { chajja: { d: 0.5, w: 0.84, y: 0.73, color: "#809777" }, eave: { off: 0.45, color: "#809777" }, roofClutter: false },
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
  if (b.name === "Lt. Williams Hall") addWilliamsRearCore(B, b);
  if (innerCourtyard) {
    B.roof.poly(pts, H, 5, [innerCourtyard]);
  } else {
    B.roof.poly(pts, H, 5);
  }
  if (b.name === "Institute Hall") {
    instituteHallNorthFacade(B, b);
  }
  // parapet
  const isGothic = style === "gothic" || style === "gothicpink";
  const heritage = isGothic || style === "workshop" || style === "slater" || style === "gymnasium";
  // masonry colour of turrets, battlements and buttresses for the three Gothic-revival treatments
  const G = style === "gothic" ? B.buff : style === "gothicpink" ? P(B, "#d6a394") : style === "gymnasium" ? P(B, "#b95f66") : style === "slater" ? B.red : B.trim;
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
        turret(c[0], c[1], style === "slater" || style === "gymnasium" ? 0.75 : 1.15, H + 2.4);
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
  if (e && style !== "tower" && b.name !== "1000-Seater Boys' Hostel" && b.name !== "Main Academic Building") {
    const rot = Math.atan2(e.normal[0], e.normal[1]);
    const isScienceBuilding = b.name === "Science & Technology Building";
    const big = style === "itmanagement";
    const dw = big ? 3 : style === "guest" ? 2.8 : style === "institutehall" ? 3.2 : style === "williams" ? 5.4 : 1.8,
      dh = big ? 3.6 : style === "institutehall" ? 2.8 : 2.5;
    if (!isScienceBuilding) {
      (style === "williams" ? B.glass : B.dark).box(e.pos[0] + e.normal[0] * 0.06, dh / 2 + 0.3, e.pos[1] + e.normal[1] * 0.06, dw, dh, 0.14, rot);
      B.trim.box(e.pos[0] + e.normal[0] * 0.08, dh + 0.55, e.pos[1] + e.normal[1] * 0.08, dw + 0.8, 0.5, 0.3, rot);
      if (style === "williams") {
        const px = -e.normal[1],
          pz = e.normal[0],
          mullion = P(B, "#747b70");
        for (const along of [-dw / 6, dw / 6]) {
          mullion.box(e.pos[0] + e.normal[0] * 0.15 + px * along, dh / 2 + 0.3, e.pos[1] + e.normal[1] * 0.15 + pz * along, 0.08, dh - 0.2, 0.12, rot);
        }
      }
    }
    if (["colonial", "hostel", "williams", "institutional", "institutehall", "hallred", "hostel14", "hostel15", "wolfenden", "guest", "finblock"].includes(style)) {
      // projecting entrance canopy on two posts, as on Sen, Williams and Wolfenden halls
      const frontLength = style === "guest" || style === "williams" ? edgeLengthAt(b.pts, e.pos) : 0;
      const cw = style === "guest" ? Math.max(8, frontLength - 1.2) : style === "williams" ? Math.min(17, frontLength - 1.2) : style === "institutehall" ? 8.5 : dw + 3.2;
      const canopy = style === "guest" || style === "finblock" || style === "institutional" || style === "institutehall" || style === "williams" ? P(B, FACADES[style].trim) : B.red;
      if (style === "institutehall") {
        const tx = -e.normal[1], tz = e.normal[0];
        const point = (along: number, out: number, y: number): [number, number, number] => [
          e.pos[0] + tx * along + e.normal[0] * out,
          y,
          e.pos[1] + tz * along + e.normal[1] * out,
        ];
        const half = cw / 2;
        const back = 0.25, front = 3.2;
        const eaveY = dh + 0.95, ridgeY = dh + 1.75;
        const tileRoof = P(B, "#a84d38");
        tileRoof.quad(point(-half, back, eaveY), point(0, back, ridgeY), point(0, front, ridgeY), point(-half, front, eaveY));
        tileRoof.quad(point(0, back, ridgeY), point(half, back, eaveY), point(half, front, eaveY), point(0, front, ridgeY));
        const tileLines = P(B, "#c16b4b");
        for (let out = 0.65; out < front; out += 0.5) {
          tileLines.quad(point(-half, out, eaveY + 0.02), point(0, out, ridgeY + 0.02), point(0, out + 0.035, ridgeY + 0.02), point(-half, out + 0.035, eaveY + 0.02));
          tileLines.quad(point(0, out, ridgeY + 0.02), point(half, out, eaveY + 0.02), point(half, out + 0.035, eaveY + 0.02), point(0, out + 0.035, ridgeY + 0.02));
        }
        const posts = P(B, FACADES[style].trim);
        for (const along of [-half + 0.25, half - 0.25]) {
          const [x, y, z] = point(along, front - 0.1, dh / 2);
          posts.box(x, y, z, 0.32, dh, 0.32, rot);
        }
      } else if (style === "williams") {
        const px = -e.normal[1],
          pz = e.normal[0],
          roofDepth = 4.8,
          fascia = P(B, "#878c69"),
          columns = P(B, "#b9bba8");
        const point = (along: number, out: number): P2 => [e.pos[0] + px * along + e.normal[0] * out, e.pos[1] + pz * along + e.normal[1] * out];
        const [rx, rz] = point(0, roofDepth / 2);
        canopy.box(rx, dh + 0.65, rz, cw, 0.34, roofDepth, rot);
        B.collider.box(rx, dh + 0.65, rz, cw, 0.34, roofDepth, rot);
        const [fx, fz] = point(0, roofDepth - 0.08);
        fascia.box(fx, dh + 1.3, fz, cw, 1.05, 0.28, rot);
        B.collider.box(fx, dh + 1.3, fz, cw, 1.05, 0.28, rot);
        for (const along of [-cw / 2 + 0.4, cw / 2 - 0.4]) {
          const [x, z] = point(along, roofDepth - 0.35);
          columns.box(x, (dh + 1.1) / 2, z, 0.42, dh + 1.1, 0.42, rot);
          B.collider.box(x, (dh + 1.1) / 2, z, 0.42, dh + 1.1, 0.42, rot);
          columns.box(x, 0.2, z, 0.72, 0.4, 0.72, rot);
        }
      } else {
        canopy.box(e.pos[0] + e.normal[0] * 1.6, dh + 0.75, e.pos[1] + e.normal[1] * 1.6, cw, 0.32, 3.2, rot);
        for (const o of [-cw / 2 + 0.3, cw / 2 - 0.3]) B.trim.box(e.pos[0] + e.normal[0] * 2.9 - e.normal[1] * o, (dh + 0.6) / 2, e.pos[1] + e.normal[1] * 2.9 + e.normal[0] * o, 0.3, dh + 0.6, 0.3, rot);
      }
    }
    if (!isScienceBuilding) {
      for (let s = 0; s < 2; s++) B.trim.box(e.pos[0] + e.normal[0] * (0.7 + s * 0.45), 0.3 - s * 0.15 - 0.02, e.pos[1] + e.normal[1] * (0.7 + s * 0.45), dw + (style === "institutehall" ? 3.4 : style === "williams" ? 10 : 2.2), 0.16, 1.5, rot);
    }
    if (style === "itmanagement") {
      // The projecting entrance block is centered on the IT & Management facade.
      const px = -e.normal[1],
        pz = e.normal[0];
      const bw = 17,
        bd = 7.5,
        bh = levelHeight(style) * 2 + 1.1;
      const W = P(B, FACADES[style].wall);
      const at = (along: number, out: number): [number, number] => [e.pos[0] + px * along + e.normal[0] * out, e.pos[1] + pz * along + e.normal[1] * out];
      const cx = at(0, bd / 2)[0],
        cz = at(0, bd / 2)[1];
      const porch = 4.2; // clear height of the open ground-floor porch
      // upper storey: a solid cream box carried on columns
      W.box(cx, (bh + porch) / 2, cz, bw, bh - porch, bd, rot);
      B.trim.box(cx, bh + 0.12, cz, bw + 0.5, 0.24, bd + 0.5, rot); // coping
      B.trim.box(cx, porch - 0.1, cz, bw + 0.3, 0.2, bd + 0.3, rot);
      // terracotta signboard (lettering is drawn by <ITManagementSign>)
      const [sgx, sgz] = at(0, bd + 0.06);
      P(B, "#b4502e").box(sgx, porch + 1.75, sgz, bw - 3, 2.5, 0.16, rot);
      // row of small square windows above the board, in orange frames
      for (let k = -3; k <= 3; k++) {
        const [wx, wz] = at(k * 2.05, bd + 0.05);
        P(B, "#a95a43").box(wx, bh - 1.05, wz, 1.15, 1.15, 0.1, rot);
        B.dark.box(wx + e.normal[0] * 0.04, bh - 1.05, wz + e.normal[1] * 0.04, 0.85, 0.85, 0.1, rot);
      }
      // side walls of the upper storey get windows too
      for (const sgn of [-1, 1]) for (const o of [1.8, 4.6]) {
        const [wx, wz] = at(sgn * (bw / 2 + 0.03), o);
        B.dark.box(wx, porch + 2.2, wz, 0.1, 1.6, 1.3, rot);
      }
      // columns
      const column = P(B, "#302e2b");
      for (const o of [-bw / 2 + 0.5, -3.4, 3.4, bw / 2 - 0.5]) {
        for (const out of [bd - 0.45, bd / 2]) {
          const [x, z] = at(o, out);
          column.box(x, porch / 2, z, 0.7, porch, 0.7, rot);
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
    // Front elevation and side service details follow the user-provided photographs.
    const rot = Math.atan2(e.normal[0], e.normal[1]);
    const px = -e.normal[1],
      pz = e.normal[0];
    const at = (along: number, out: number): [number, number] => [e.pos[0] + px * along + e.normal[0] * out, e.pos[1] + pz * along + e.normal[1] * out];
    const frontageWidth = edgeLengthAt(pts, e.pos);
    const bandWidth = Math.min(10.6, frontageWidth - 0.8);
    const curtainWidth = Math.min(10, frontageWidth - 1.6);
    const [gx, gz] = at(0, 0.25);
    const glassBottom = 4.1,
      glassHeight = 4.8,
      glassY = glassBottom + glassHeight / 2;
    B.glass.box(gx, glassY, gz, curtainWidth, glassHeight, 0.3, rot);
    for (let k = -2; k <= 2; k++) {
      const [mx, mz] = at((k * curtainWidth) / 5, 0.42);
      B.trim.box(mx, glassY, mz, 0.08, glassHeight, 0.06, rot);
    }
    B.trim.box(gx, glassY, gz, curtainWidth, 0.08, 0.38, rot);

    const [slotBandX, slotBandZ] = at(0, 0.28);
    P(B, "#8f7680").box(slotBandX, 10.02, slotBandZ, Math.min(10.2, bandWidth), 1.45, 0.42, rot);
    const [slotX, slotZ] = at(0, 0.52);
    B.dark.box(slotX, 10.02, slotZ, Math.min(8.6, bandWidth - 1.6), 0.9, 0.08, rot);
    const [slotGlassX, slotGlassZ] = at(0, 0.59);
    B.glass.box(slotGlassX, 10.02, slotGlassZ, Math.min(7.8, bandWidth - 2.4), 0.58, 0.04, rot);
    for (let k = -3; k <= 3; k++) {
      const [mx, mz] = at((k * Math.min(7.8, bandWidth - 2.4)) / 6, 0.62);
      B.trim.box(mx, 10.02, mz, 0.045, 0.58, 0.04, rot);
    }

    const [sx, sz] = at(0, 0.9);
    P(B, "#6b3a52").box(sx, 3.35, sz, bandWidth, 1.1, 1.6, rot);
    const [fx, fz] = at(0, 0.5);
    P(B, "#8f7680").box(fx, H - 0.9, fz, bandWidth, 1.3, 0.8, rot);
    const [dx, dz] = at(0, 0.3);
    B.glass.box(dx, 1.45, dz, 6, 2.7, 0.2, rot);
    for (let k = -2; k <= 2; k++) {
      const [mx, mz] = at(k * 1.2, 0.44);
      B.trim.box(mx, 1.45, mz, 0.06, 2.45, 0.05, rot);
    }
    if (frontageWidth > 25) {
      const [tx, tz] = at(-9, 1.2);
      B.trim.box(tx, (H + 1.6) / 2, tz, 7.5, H + 1.6, 3.4, rot);
      const [wx, wz] = at(-9, 2.95);
      B.glass.box(wx, H * 0.62, wz, 2.4, H * 0.55, 0.1, rot);
      B.collider.box(tx, (H + 1.6) / 2, tz, 7.5, H + 1.6, 3.4, rot);
      const [cx, cz] = at(10, 1.5);
      B.trim.prism(cx, cz, 6.2, 0, 3.9, 20);
      B.trim.prism(cx, cz, 6.5, 3.9, 4.15, 20);
      for (const y of [0.6, 1.25, 1.9, 2.55, 3.2, 3.82]) B.trim.prism(cx, cz, 6.23, y, y + 0.04, 20);
      for (let k = -2; k <= 2; k++) {
        const a = rot + k * 0.28;
        B.glass.box(cx + Math.sin(a) * 6.22, 2.1, cz + Math.cos(a) * 6.22, 1.5, 1.3, 0.08, a);
      }
      B.collider.prism(cx, cz, 6.3, 0, 4.1, 12);
    }

    const libraryEdges = edgesOf(pts, BAY.library);
    const frontEdge = libraryEdges.reduce((best, edge) => {
      const d = Math.hypot((edge.a[0] + edge.c[0]) / 2 - e.pos[0], (edge.a[1] + edge.c[1]) / 2 - e.pos[1]);
      const bestD = Math.hypot((best.a[0] + best.c[0]) / 2 - e.pos[0], (best.a[1] + best.c[1]) / 2 - e.pos[1]);
      return d < bestD ? edge : best;
    });
    const serviceEdge = libraryEdges.filter(
      (edge) =>
        edge !== frontEdge &&
        (edge.a === frontEdge.a || edge.a === frontEdge.c || edge.c === frontEdge.a || edge.c === frontEdge.c),
    ).sort((a, b) => b.len - a.len)[0];
    if (serviceEdge) {
      const faceAngle = Math.atan2(serviceEdge.nx, serviceEdge.nz);
      const pointOnSide = (t: number, out: number): [number, number] => [
        serviceEdge.a[0] + (serviceEdge.c[0] - serviceEdge.a[0]) * t + serviceEdge.nx * out,
        serviceEdge.a[1] + (serviceEdge.c[1] - serviceEdge.a[1]) * t + serviceEdge.nz * out,
      ];
      const [doorX, doorZ] = pointOnSide(0.13, 0.12);
      P(B, "#65745e").box(doorX, 1.3, doorZ, 1.35, 2.5, 0.18, faceAngle);
      const [doorTrimX, doorTrimZ] = pointOnSide(0.13, 0.23);
      B.trim.box(doorTrimX, 2.62, doorTrimZ, 1.55, 0.16, 0.3, faceAngle);

      for (const t of [0.31, 0.46, 0.61, 0.76]) {
        const [ax, az] = pointOnSide(t, 0.23);
        const [grilleX, grilleZ] = pointOnSide(t, 0.49);
        P(B, "#d5d4ce").box(ax, 1.42, az, 1.2, 0.76, 0.48, faceAngle);
        B.dark.box(grilleX, 1.42, grilleZ, 0.78, 0.44, 0.04, faceAngle);
        for (const y of [1.24, 1.36, 1.48, 1.6]) B.trim.box(grilleX, y, grilleZ, 0.7, 0.025, 0.05, faceAngle);
      }
    }
  }
  if (b.name === "Science & Technology Building" && e) {
    const rot = Math.atan2(e.normal[0], e.normal[1]);
    const px = -e.normal[1],
      pz = e.normal[0];
    const at = (along: number, out: number): P2 => [e.pos[0] + px * along + e.normal[0] * out, e.pos[1] + pz * along + e.normal[1] * out];
    const frontageWidth = edgeLengthAt(pts, e.pos);
    const width = Math.min(SNT_ENTRY_WIDTH, frontageWidth - 2);
    const depth = SNT_ENTRY_DEPTH;
    const centerOut = depth / 2;
    const entryCenter = at(0, centerOut);
    const coral = P(B, "#d77c76");
    const pale = P(B, "#d1d3d0");
    const ledge = P(B, "#b8bfbd");
    const columns = P(B, "#6b858b");

    // Raised coral frame and pale, slit-windowed panel above the glazed entrance.
    pale.box(entryCenter[0], 11.1, entryCenter[1], width - 5, 8.2, depth, rot);
    for (const side of [-1, 1]) {
      const sideCenter = at(side * (width / 2 - 1.15), centerOut);
      coral.box(sideCenter[0], 10.35, sideCenter[1], 2.3, 10.5, depth, rot);
    }
    coral.box(entryCenter[0], 6.45, entryCenter[1], width, 1.55, depth, rot);
    for (const y of [8.5, 11.05, 13.6]) {
      const windowCenter = at(0, depth + 0.08);
      B.glass.box(windowCenter[0], y, windowCenter[1], width - 7, 0.4, 0.14, rot);
      for (const along of [-5, -2.5, 0, 2.5, 5]) {
        const [x, z] = at(along, depth + 0.17);
        B.trim.box(x, y, z, 0.08, 0.4, 0.12, rot);
      }
    }
    for (const y of [7.3, 10.0, 12.6, 15.35]) {
      ledge.box(entryCenter[0], y, entryCenter[1], width + 1.2, 0.28, depth + 0.6, rot);
    }

    const glassCenter = at(0, 0.12);
    B.glass.box(glassCenter[0], 1.95, glassCenter[1], width - 5, 3.9, 0.14, rot);
    for (const along of [-6, -3, 0, 3, 6]) {
      const [x, z] = at(along, 0.24);
      B.trim.box(x, 1.95, z, 0.08, 3.9, 0.12, rot);
    }

    for (const along of [-width / 2 + 1.2, -width / 6, width / 6, width / 2 - 1.2]) {
      const [x, z] = at(along, depth - 1.1);
      columns.prism(x, z, 0.48, 0, 5.65, 16, rot);
      B.collider.prism(x, z, 0.48, 0, 5.65, 16, rot);
    }
    ledge.box(entryCenter[0], 5.7, entryCenter[1], width + 0.8, 0.36, depth + 0.5, rot);
    for (let step = 0; step < 5; step++) {
      const [x, z] = at(0, depth + 2.1 - step * 0.72);
      const y = 0.14 + step * 0.23;
      ledge.box(x, y, z, width + 1.2, 0.28, 0.82, rot);
      B.collider.box(x, y, z, width + 1.2, 0.28, 0.82, rot);
    }

    // Keep the dark stair tower at the end of the block.
    // stair tower: at the footprint end furthest "left" of the entrance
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
    P(B, "#535b5f").box(tx, (H + 3) / 2, tz, 8, H + 3, 9, rot);
    for (let lv = 0; lv < b.meta.levels; lv++) for (const o of [-2, 2]) B.dark.box(tx + e.normal[0] * 4.52 + px * o, lv * levelHeight(style) + 2, tz + e.normal[1] * 4.52 + pz * o, 1.5, 1.5, 0.06, rot);
    B.collider.box(tx, (H + 3) / 2, tz, 8, H + 3, 9, rot);
  }
  if (b.name === "1000-Seater Boys' Hostel" && e) {
    const rot = Math.atan2(e.normal[0], e.normal[1]);
    const px = -e.normal[1],
      pz = e.normal[0];
    const at = (along: number, out: number): P2 => [e.pos[0] + px * along + e.normal[0] * out, e.pos[1] + pz * along + e.normal[1] * out];
    const atriumWidth = 14;
    const [glassX, glassZ] = at(0, 0.38);
    B.glass.box(glassX, H / 2, glassZ, atriumWidth, H, 0.4, rot);
    B.collider.box(glassX, H / 2, glassZ, atriumWidth, H, 0.8, rot);
    for (const along of [-7.3, 7.3]) {
      const [x, z] = at(along, 0.52);
      B.red.box(x, H / 2, z, 0.55, H, 0.55, rot);
    }
    for (const along of [-4.7, 0, 4.7]) {
      const [x, z] = at(along, 0.61);
      B.trim.box(x, H / 2, z, 0.22, H, 0.55, rot);
    }
    for (let level = 1; level < b.meta.levels; level++) {
      const [x, z] = at(0, 0.62);
      B.red.box(x, level * levelHeight(style), z, atriumWidth + 0.3, 0.18, 0.62, rot);
    }

    const [doorX, doorZ] = at(0, 0.68);
    B.dark.box(doorX, 2.2, doorZ, 8, 4.4, 0.08, rot);
    const canopy = new THREE.CylinderGeometry(1, 1, 1, 40);
    const [canopyX, canopyZ] = at(0, 4.55);
    const canopyMatrix = new THREE.Matrix4().compose(
      new THREE.Vector3(canopyX, 5.5, canopyZ),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot),
      new THREE.Vector3(10.5, 0.42, 4.4),
    );
    B.trim.add(canopy, canopyMatrix);
    for (const along of [-7.5, -2.5, 2.5, 7.5]) {
      const [x, z] = at(along, 7.4);
      B.trim.prism(x, z, 0.34, 0, 5.3, 12);
      B.collider.prism(x, z, 0.34, 0, 5.3, 12);
    }
    for (let step = 0; step < 3; step++) {
      const [x, z] = at(0, 9.1 - step * 0.72);
      B.trim.box(x, 0.16 + step * 0.22, z, 17, 0.32, 0.78, rot);
      B.collider.box(x, 0.16 + step * 0.22, z, 17, 0.32, 0.78, rot);
    }
  }
  if (b.name === "Boys' Hostel Block" && e) {
    const rot = Math.atan2(e.normal[0], e.normal[1]);
    const px = -e.normal[1],
      pz = e.normal[0];
    const frontageWidth = edgeLengthAt(pts, e.pos);
    const at = (along: number, out: number): P2 => [e.pos[0] + px * along + e.normal[0] * out, e.pos[1] + pz * along + e.normal[1] * out];
    const balconyWidth = Math.min(9, frontageWidth * 0.38);
    const balconyAlong = frontageWidth * 0.25;
    const storeyHeight = H / b.meta.levels;
    const balcony = P(B, FACADES.hostel.trim);
    for (let level = 1; level < b.meta.levels; level++) {
      const y = level * storeyHeight;
      const [slabX, slabZ] = at(balconyAlong, 1.05);
      balcony.box(slabX, y - 0.08, slabZ, balconyWidth, 0.2, 2.1, rot);
      const [railX, railZ] = at(balconyAlong, 2.03);
      balcony.box(railX, y + 0.43, railZ, balconyWidth, 0.86, 0.16, rot);
      for (const side of [-1, 1]) {
        const [returnX, returnZ] = at(balconyAlong + side * (balconyWidth / 2 - 0.08), 1.05);
        balcony.box(returnX, y + 0.43, returnZ, 0.16, 0.86, 2.1, rot);
      }
    }
  }
  if (b.name === "Academic Annex") {
    const front = annexFront(b);
    if (front) {
      const wingHeight = 4.8;
      const [wx, wz] = front.at(front.wingAlong, front.wingOut);
      P(B, "#dcc67b").box(wx, wingHeight / 2, wz, front.wingWidth, wingHeight, front.wingDepth, front.rot);
      B.trim.box(wx, wingHeight - 0.12, wz, front.wingWidth + 0.35, 0.24, front.wingDepth + 0.3, front.rot);
      B.collider.box(wx, wingHeight / 2, wz, front.wingWidth, wingHeight, front.wingDepth, front.rot);
      for (const k of [-1, 0, 1]) {
        const [vx, vz] = front.at(front.wingAlong + k * front.wingWidth * 0.27, front.wingDepth - 0.1);
        B.dark.box(vx, 3.0, vz, Math.min(1.7, front.wingWidth * 0.2), 0.55, 0.08, front.rot);
      }

      const [cx, cz] = front.at(front.towerAlong, 0.25);
      B.glass.prism(cx, cz, front.towerRadius, 0, H + 0.2, 16, front.rot);
      B.collider.prism(cx, cz, front.towerRadius, 0, H + 0.2, 16, front.rot);
      for (const y of [H * 0.27, H * 0.52, H * 0.77]) {
        P(B, "#16447e").prism(cx, cz, front.towerRadius + 0.12, y - 0.18, y + 0.18, 16, front.rot);
      }
      const [doorX, doorZ] = front.at(front.towerAlong, front.towerRadius + 0.28);
      B.dark.box(doorX, 1.65, doorZ, 2.5, 3.1, 0.1, front.rot);
      for (let i = 0; i < 3; i++) {
        const [stepX, stepZ] = front.at(front.towerAlong, front.towerRadius + 1.15 - i * 0.7);
        B.trim.box(stepX, 0.15 + i * 0.3, stepZ, 5.4, 0.3, 0.78, front.rot);
        B.collider.box(stepX, 0.15 + i * 0.3, stepZ, 5.4, 0.3, 0.78, front.rot);
      }
    }
  }
  B.collider.extrude(pts, -1, H);
  B.collider.poly(pts, H, 4);
}

/** Sign on the relocated IT & Management entrance block. */
function ITManagementSign() {
  const e = ENTRANCES.get("IT & Management Sciences Block");
  const tex = useMemo(() => textTexture("IT & MANAGEMENT SCIENCES", { w: 2048, h: 320, bg: "#b4502e", fg: "#fbf3e4", font: 78, border: "", sub: "DEPARTMENT OF INFORMATION TECHNOLOGY" }), []);
  if (!e) return null;
  return (
    <mesh position={[e.pos[0] + e.normal[0] * 7.66, 5.95, e.pos[1] + e.normal[1] * 7.66]} rotation={[0, Math.atan2(e.normal[0], e.normal[1]), 0]}>
      <planeGeometry args={[13.6, 2.2]} />
      <meshStandardMaterial map={tex} roughness={0.85} />
    </mesh>
  );
}

function ScienceTechnologySigns() {
  const building = BUILDINGS.find((b) => b.name === "Science and Technology Building");
  const e = ENTRANCES.get("Science and Technology Building");
  const instituteSign = useMemo(() => textTexture("ACHARYA SATYENDRA NATH BOSE BHAVAN", { w: 2048, h: 240, bg: "#d77c76", fg: "#fff8ef", font: 62, border: "", sub: "IIEST SHIBPUR" }), []);
  const bankSign = useMemo(() => textTexture("UCO BANK", { w: 768, h: 160, bg: "#e1c765", fg: "#30465d", font: 82, border: "" }), []);
  if (!building || !e) return null;

  const rotation = Math.atan2(e.normal[0], e.normal[1]);
  const px = -e.normal[1],
    pz = e.normal[0];
  const width = Math.min(SNT_ENTRY_WIDTH, edgeLengthAt(building.pts, e.pos) - 2);
  const at = (along: number, out: number, y: number): [number, number, number] => [
    e.pos[0] + px * along + e.normal[0] * out,
    y,
    e.pos[1] + pz * along + e.normal[1] * out,
  ];

  return (
    <>
      <mesh position={at(0, SNT_ENTRY_DEPTH + 0.14, 6.45)} rotation={[0, rotation, 0]}>
        <planeGeometry args={[width - 2, 1.15]} />
        <meshStandardMaterial map={instituteSign} roughness={0.9} />
      </mesh>
      <mesh position={at(width / 2 - 1.8, 0.65, 2.7)} rotation={[0, rotation, 0]}>
        <planeGeometry args={[2.8, 0.72]} />
        <meshStandardMaterial map={bankSign} roughness={0.9} />
      </mesh>
    </>
  );
}

function GuestHouseFrontage() {
  const building = BUILDINGS.find((b) => b.name === "University Guest House");
  const e = ENTRANCES.get("University Guest House");
  const brick = useMemo(() => new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.95, side: THREE.DoubleSide }), []);
  const frame = useMemo(() => paintMaterial(FACADES.guest.trim), []);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: FACADES.guest.glass, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }), []);
  const sign = useMemo(() => textTexture("GUEST HOUSE", { w: 768, h: 160, bg: "#466451", fg: "#f7f3e8", font: 86, border: "" }), []);
  if (!building || !e) return null;

  const rotation = Math.atan2(e.normal[0], e.normal[1]);
  const frontageLength = edgeLengthAt(building.pts, e.pos);
  const panelWidth = Math.min(12, frontageLength - 1);
  const panelHeight = building.height - 0.5;

  return (
    <>
      <group position={[e.pos[0] + e.normal[0] * 0.06, 0, e.pos[1] + e.normal[1] * 0.06]} rotation={[0, rotation, 0]}>
        <mesh position={[0, building.height / 2, 0]} material={brick}>
          <planeGeometry args={[panelWidth, panelHeight]} />
        </mesh>
        <mesh position={[0, building.height - 1.6, 0.12]} material={frame}>
          <boxGeometry args={[4.8, 1.9, 0.14]} />
        </mesh>
        <mesh position={[0, building.height - 1.6, 0.21]} material={glass}>
          <planeGeometry args={[4.48, 1.55]} />
        </mesh>
        {[-1.5, -0.5, 0.5, 1.5].map((x) => (
          <mesh key={x} position={[x, building.height - 1.6, 0.25]} material={frame}>
            <boxGeometry args={[0.07, 1.5, 0.06]} />
          </mesh>
        ))}
        {[-0.38, 0.38].map((y) => (
          <mesh key={y} position={[0, building.height - 1.6 + y, 0.25]} material={frame}>
            <boxGeometry args={[4.45, 0.07, 0.06]} />
          </mesh>
        ))}
        <mesh position={[0, building.height - 0.52, 0.42]} material={frame}>
          <boxGeometry args={[5.4, 0.22, 0.82]} />
        </mesh>
      </group>
      <group position={[e.pos[0] + e.normal[0] * 0.3, building.height, e.pos[1] + e.normal[1] * 0.3]} rotation={[0, rotation, 0]}>
        {[-2.8, 2.8].map((x) => (
          <mesh key={x} position={[x, 0.56, 0]} material={frame}>
            <boxGeometry args={[0.12, 1.15, 0.12]} />
          </mesh>
        ))}
        <mesh position={[0, 1.12, 0.04]}>
          <planeGeometry args={[6.6, 1.1]} />
          <meshBasicMaterial map={sign} />
        </mesh>
      </group>
    </>
  );
}

function AcademicAnnexSign() {
  const building = BUILDINGS.find((b) => b.name === "Academic Annex");
  const front = building ? annexFront(building) : null;
  const sign = useMemo(() => textTexture("ACADEMIC ANNEX", { w: 768, h: 140, bg: "#51432d", fg: "#f1d77c", font: 62, border: "" }), []);
  if (!front) return null;
  const [x, z] = front.at(front.wingAlong, front.wingOut + front.wingDepth / 2 + 0.08);
  return (
    <mesh position={[x, 1.45, z]} rotation={[0, front.rot, 0]}>
      <planeGeometry args={[Math.min(5.5, front.wingWidth * 0.8), 0.9]} />
      <meshStandardMaterial map={sign} roughness={0.85} />
    </mesh>
  );
}

function BoysHostelSign() {
  const building = BUILDINGS.find((b) => b.name === "1000-Seater Boys' Hostel");
  const e = ENTRANCES.get("1000-Seater Boys' Hostel");
  const sign = useMemo(() => textTexture("1000 SEATER BOYS' HOSTEL", { w: 1024, h: 160, bg: "#392d22", fg: "#f1d77c", font: 58, border: "" }), []);
  if (!building || !e) return null;
  const px = -e.normal[1],
    pz = e.normal[0];
  const x = e.pos[0] + px * -14 + e.normal[0] * 0.53;
  const z = e.pos[1] + pz * -14 + e.normal[1] * 0.53;
  return (
    <mesh position={[x, 4.2, z]} rotation={[0, Math.atan2(e.normal[0], e.normal[1]), 0]}>
      <planeGeometry args={[8.4, 1.4]} />
      <meshStandardMaterial map={sign} roughness={0.85} />
    </mesh>
  );
}

function WilliamsHallSign() {
  const building = BUILDINGS.find((b) => b.name === "Lt. Williams Hall");
  const e = ENTRANCES.get("Lt. Williams Hall");
  const sign = useMemo(() => textTexture("LT. WILLIAMS HALL OF RESIDENCE", { w: 1024, h: 128, bg: "#878c69", fg: "#f0f0df", font: 58, border: "" }), []);
  if (!building || !e) return null;
  const width = Math.min(17, edgeLengthAt(building.pts, e.pos) - 1.2);
  return (
    <mesh position={[e.pos[0] + e.normal[0] * 4.92, 3.8, e.pos[1] + e.normal[1] * 4.92]} rotation={[0, Math.atan2(e.normal[0], e.normal[1]), 0]}>
      <planeGeometry args={[width - 0.6, 0.78]} />
      <meshBasicMaterial map={sign} />
    </mesh>
  );
}

function NameBoard({ b }: { b: Building }) {
  const e = ENTRANCES.get(b.name);
  const tex = useMemo(() => textTexture(b.name.toUpperCase(), { w: 512, h: 112, sub: b.meta.verification === "approx" ? "approximate / unverified" : undefined }), [b]);
  if (!e || b.name === "University Guest House" || b.name === "Academic Annex" || b.name === "Lt. Williams Hall" || b.name === "1000-Seater Boys' Hostel" || b.name === "Main Academic Building" || b.name === "IT & Management Sciences Block") return null;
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

function instituteHallNorthFacade(B: Builders, b: Building) {
  const { minX, maxX, minZ } = b.box;
  const frontZ = minZ - 0.14;
  const cx = (minX + maxX) / 2;
  const trim = P(B, FACADES.institutehall.trim);

  for (const x of [cx - 5, cx, cx + 5]) {
    const width = 3.5, height = 2.2, y = 1.55;
    B.dark.box(x, y, frontZ, width, height, 0.14);
    trim.box(x, y - height / 2, frontZ - 0.02, width + 0.22, 0.14, 0.18);
    for (let i = 0; i < 12; i++) {
      const slatY = y - height / 2 + 0.17 + i * 0.16;
      P(B, "#78604b").box(x, slatY, frontZ - 0.1, width - 0.12, 0.035, 0.04);
    }
  }

  const grille = P(B, "#6c6258");
  for (const offset of [-6.2, -2.2, 2.2, 6.2]) {
    const x = cx + offset, y = b.height - 2.05, width = 2.2, height = 1.05;
    B.dark.box(x, y, frontZ, width, height, 0.14);
    trim.box(x, y + height / 2, frontZ - 0.03, width + 0.24, 0.12, 0.18);
    trim.box(x, y - height / 2, frontZ - 0.03, width + 0.24, 0.12, 0.18);
    trim.box(x - width / 2, y, frontZ - 0.03, 0.12, height, 0.18);
    trim.box(x + width / 2, y, frontZ - 0.03, 0.12, height, 0.18);
    for (const dy of [-0.25, 0.15]) grille.box(x, y + dy, frontZ - 0.13, width, 0.045, 0.04);
    for (const dx of [-0.55, 0, 0.55]) grille.box(x + dx, y, frontZ - 0.13, 0.045, height, 0.04);
  }

  P(B, "#155889").box(cx, b.height - 1.05, minZ - 0.2, 5.3, 0.95, 0.1);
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
      <ComputerCentreSign />
      <ITManagementSign />
      <ScienceTechnologySigns />
      <BoysHostelSign />
      <WilliamsHallSign />
      <GuestHouseFrontage />
      <AcademicAnnexSign />
      <GymnasiumEntrance />
      <GymnasiumSign />
      <InstituteHallSign />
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

function InstituteHallSign() {
  const hall = BUILDINGS.find((building) => building.name === "Institute Hall");
  const tex = useMemo(() => textTexture("INSTITUTE HALL", { w: 1024, h: 180, bg: "#155889", fg: "#f4f0dc", font: 132, border: "" }), []);
  if (!hall) return null;
  return (
    <mesh position={[hall.center[0], hall.height - 1.05, hall.box.minZ - 0.26]} rotation={[0, Math.PI, 0]}>
      <planeGeometry args={[5.2, 0.92]} />
      <meshStandardMaterial map={tex} roughness={0.8} />
    </mesh>
  );
}

/** White lettering on the Library's plum sign band, as in the reference photos. */
function LibrarySign() {
  const e = ENTRANCES.get("Ramanujan Central Library");
  const tex = useMemo(() => textTexture("RAMANUJAN CENTRAL LIBRARY", { w: 1024, h: 100, bg: "#6b3a52", fg: "#f4f1ea", font: 60, border: "" }), []);
  if (!e) return null;
  return (
    <mesh position={[e.pos[0] + e.normal[0] * 1.72, 3.35, e.pos[1] + e.normal[1] * 1.72]} rotation={[0, Math.atan2(e.normal[0], e.normal[1]), 0]}>
      <planeGeometry args={[9.6, 0.9]} />
      <meshStandardMaterial map={tex} roughness={0.8} />
    </mesh>
  );
}

function ComputerCentreSign() {
  const e = ENTRANCES.get("Ramanujan Central Library");
  const library = BUILDINGS.find((b) => b.name === "Ramanujan Central Library");
  const tex = useMemo(() => textTexture("COMPUTER CENTRE", { w: 640, h: 80, bg: "#8f7680", fg: "#f4f1ea", font: 46, border: "" }), []);
  if (!e || !library) return null;
  return (
    <mesh position={[e.pos[0] + e.normal[0] * 0.93, library.height - 0.9, e.pos[1] + e.normal[1] * 0.93]} rotation={[0, Math.atan2(e.normal[0], e.normal[1]), 0]}>
      <planeGeometry args={[6.4, 0.56]} />
      <meshStandardMaterial map={tex} roughness={0.8} />
    </mesh>
  );
}

function pointedArch(width: number, height: number) {
  const shape = new THREE.Shape();
  const half = width / 2;
  const spring = height * 0.62;
  shape.moveTo(-half, 0);
  shape.lineTo(-half, spring);
  shape.quadraticCurveTo(-half, height * 0.24, 0, height);
  shape.quadraticCurveTo(half, height * 0.24, half, spring);
  shape.lineTo(half, 0);
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

function GymnasiumEntrance() {
  const e = ENTRANCES.get("Gymnasium");
  const frame = useMemo(() => pointedArch(4.1, 5.1), []);
  const door = useMemo(() => pointedArch(3.35, 4.45), []);
  if (!e) return null;
  const rotation = Math.atan2(e.normal[0], e.normal[1]);
  return (
    <group position={[e.pos[0], 0.45, e.pos[1]]} rotation={[0, rotation, 0]}>
      <mesh geometry={frame} position={[0, 0, 0.12]} material={paintMaterial("#b95f66")} />
      <mesh geometry={door} position={[0, 0.12, 0.2]} material={M.dark} />
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} position={[0, 0.1 + i * 0.18, 2.45 - i * 0.48]}>
          <boxGeometry args={[5.2, 0.18, 0.62]} />
          <primitive object={M.concrete} attach="material" />
        </mesh>
      ))}
    </group>
  );
}

function GymnasiumSign() {
  const e = ENTRANCES.get("Gymnasium");
  const letters = useMemo(
    () => ["G", "Y", "M"].map((letter) => textTexture(letter, { w: 128, h: 128, bg: "#244366", fg: "#f4f1e7", font: 92, border: "" })),
    [],
  );
  if (!e) return null;
  const rotation = Math.atan2(e.normal[0], e.normal[1]);
  const tangent: P2 = [-e.normal[1], e.normal[0]];
  return (
    <group>
      {letters.map((texture, i) => (
        <mesh
          key={i}
          position={[e.pos[0] + tangent[0] * 3.2 + e.normal[0] * 0.16, 4.9 - i * 1.15, e.pos[1] + tangent[1] * 3.2 + e.normal[1] * 0.16]}
          rotation={[0, rotation, 0]}
        >
          <planeGeometry args={[0.78, 0.92]} />
          <meshBasicMaterial map={texture} />
        </mesh>
      ))}
    </group>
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
