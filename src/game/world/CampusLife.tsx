"use client";
import { useMemo } from "react";
import { CylinderCollider, RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { buildingByName, CEMETERY_SITE_POSITION, landmarkById } from "@/data/landmarks";
import { GREENS, ROADS, WATER, inCampus } from "@/lib/campus";
import { GeoBuilder } from "@/lib/geoBuilder";
import { P2, closestOnSegment, distToPolyline } from "@/lib/geo";
import { ENTRANCES, EXTRA_KEEP_OUT, blocked } from "@/lib/placement";
import { textTexture } from "@/lib/textures";
import { paintMaterial } from "./materials";

/**
 * Statues, the open-air stage site, the old cemetery and everyday campus clutter (tea stall,
 * scooters, notice boards, cycle rickshaws, the cricket square).
 *
 * Appearance follows the photographs in references/campus-roads-and-vegetation. Most positions
 * are approximate; the cemetery uses the coordinates supplied for its campus location.
 */

const BRONZE = "#9c5b3d";
type Paint = (color: string) => GeoBuilder;

/** Nearest free ground to (x, z): spirals outwards until nothing is in the way. */
function freeSpot(x: number, z: number, clear = 3): P2 {
  for (let ring = 0; ring < 14; ring++) {
    for (let k = 0; k < Math.max(1, ring * 6); k++) {
      const a = (k / Math.max(1, ring * 6)) * Math.PI * 2;
      const px = x + Math.cos(a) * ring * 3,
        pz = z + Math.sin(a) * ring * 3;
      if (!blocked(px, pz, { building: clear + 1.5, road: clear, water: clear })) return [px, pz];
    }
  }
  return [x, z];
}

const mat4 = (x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(sx, sy, sz));

/** Stylised standing figure in a long robe, about 2.3 m tall, feet at height y. */
function figure(g: GeoBuilder, x: number, y: number, z: number, rot: number, pose: "robe" | "folded" | "dress") {
  const cyl = new THREE.CylinderGeometry(0.5, 1, 1, 10);
  const sph = new THREE.SphereGeometry(1, 10, 8);
  const R = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationY(rot));
  const add = (geo: THREE.BufferGeometry, m: THREE.Matrix4) => g.add(geo, R.clone().multiply(m));
  add(cyl, mat4(0, 0.65, 0, 0.52, 1.3, 0.42)); // skirt of the robe
  add(cyl, mat4(0, 1.6, 0, 0.62, 0.7, 0.42)); // torso
  add(sph, mat4(0, 2.02, 0, 0.3, 0.12, 0.2)); // shoulders
  add(sph, mat4(0, 2.22, 0.02, 0.15, 0.19, 0.17)); // head
  if (pose === "robe") {
    add(sph, mat4(0, 2.14, 0.1, 0.13, 0.2, 0.1)); // beard
    add(cyl, mat4(0.33, 1.5, 0.02, 0.17, 1.0, 0.17, 0, 0.08)); // arm under the shawl
    add(cyl, mat4(-0.3, 1.62, 0.16, 0.15, 0.6, 0.15, 0, -0.9));
    add(cyl, mat4(0.1, 1.15, -0.12, 0.5, 1.9, 0.14)); // shawl falling behind
  } else if (pose === "folded") {
    add(sph, mat4(0, 2.4, 0, 0.19, 0.11, 0.19)); // turban
    add(cyl, mat4(0, 1.72, 0.2, 0.13, 0.62, 0.13, 0, Math.PI / 2)); // folded arms
  } else {
    add(sph, mat4(0, 2.3, -0.06, 0.2, 0.17, 0.2)); // hair
    add(cyl, mat4(0.3, 1.45, 0.05, 0.14, 0.85, 0.14, 0, 0.1));
    add(cyl, mat4(-0.3, 1.45, 0.05, 0.14, 0.85, 0.14, 0, -0.1));
  }
}

interface Board {
  x: number;
  y: number;
  z: number;
  rot: number;
  w: number;
  h: number;
  text: string;
  sub?: string;
  bg?: string;
}

function build() {
  const paints = new Map<string, GeoBuilder>();
  const P: Paint = (c) => {
    let g = paints.get(c);
    if (!g) paints.set(c, (g = new GeoBuilder()));
    return g;
  };
  const boards: Board[] = [];
  const solids: [number, number, number, number][] = [];
  /** Reserve ground so trees, lamps and benches stay clear; optionally make it solid. */
  const keep = (x: number, z: number, r: number, solidR = 0, h = 3) => {
    EXTRA_KEEP_OUT.push([x, z, r]);
    if (solidR) solids.push([x, z, solidR, h]);
  };

  // ── statues ───────────────────────────────────────────────────────────────
  // Sister Nivedita: in front of the ladies' hostel that carries her name (institute's caption)
  const nh = ENTRANCES.get("Sister Nivedita Ladies' Hostel");
  if (nh) {
    const [x, z] = freeSpot(nh.pos[0] + nh.normal[0] * 11 + 7, nh.pos[1] + nh.normal[1] * 11, 1.5);
    const rot = Math.atan2(nh.normal[0], nh.normal[1]);
    P("#8d8f8c").box(x, 0.35, z, 2.4, 0.7, 2.4, rot);
    P("#7c7e7b").box(x, 0.85, z, 1.5, 0.3, 1.5, rot);
    figure(P(BRONZE), x, 1.0, z, rot, "dress");
    keep(x, z, 5, 1.2);
    boards.push({ x: x + Math.sin(rot) * 1.22, y: 0.36, z: z + Math.cos(rot) * 1.22, rot, w: 1.5, h: 0.42, text: "SISTER NIVEDITA", sub: "Margaret Elizabeth Noble · 1867–1911", bg: "#2a2c2b" });
  }
  // Place Tagore at the landward point shown on the middle of the nearby shore in the screenshot.
  const tagore = landmarkById("tagore-statue");
  const target = tagore?.position ?? ([164.3, -98.5] as P2);
  const pond = WATER.filter((w) => w.campus).sort((a, b) => Math.hypot(a.center[0] - target[0], a.center[1] - target[1]) - Math.hypot(b.center[0] - target[0], b.center[1] - target[1]))[0];
  if (pond) {
    let best: P2 | null = null,
      bd = Infinity;
    for (let a = 0; a < 40; a++) {
      const ang = (a / 40) * Math.PI * 2;
      for (let rad = 8; rad < 60; rad += 2) {
        const p: P2 = [pond.center[0] + Math.cos(ang) * rad, pond.center[1] + Math.sin(ang) * rad];
        const d = distToPolyline(p[0], p[1], pond.pts, true);
        const targetDistance = Math.hypot(p[0] - target[0], p[1] - target[1]);
        if (!blocked(p[0], p[1], { building: 4, road: 2.5, water: 2.5 }) && d > 3 && d < 7 && targetDistance + d * 0.05 < bd) {
          bd = targetDistance + d * 0.05;
          best = p;
        }
      }
    }
    const [x, z] = best ?? freeSpot(target[0], target[1], 5);
    const rot = Math.atan2(x - pond.center[0], z - pond.center[1]); // faces away from the water
    P("#b9b4a6").box(x, 0.03, z, 7.5, 0.06, 6, rot);
    P("#8d8f8c").box(x, 0.3, z, 3, 0.6, 3, rot);
    P("#7c7e7b").box(x, 0.72, z, 1.7, 0.24, 1.7, rot);
    figure(P(BRONZE), x, 0.84, z, rot, "robe");
    keep(x, z, 6, 1.4);
    boards.push({ x: x + Math.sin(rot) * 1.52, y: 0.32, z: z + Math.cos(rot) * 1.52, rot, w: 1.7, h: 0.4, text: "RABINDRANATH TAGORE", sub: "1861–1941", bg: "#2a2c2b" });
  }
  // The gymnasium shares Slater Hall; mark its entrance instead of inventing a second building.
  const slater = ENTRANCES.get("Slater Hall");
  if (slater) {
    const rot = Math.atan2(slater.normal[0], slater.normal[1]);
    const sx = slater.pos[0] + slater.normal[0] * 2.4;
    const sz = slater.pos[1] + slater.normal[1] * 2.4;
    for (const side of [-1, 1]) {
      P("#8f3128").box(sx + Math.cos(rot) * side * 1.45, 1.35, sz - Math.sin(rot) * side * 1.45, 0.12, 2.7, 0.12, rot);
    }
    boards.push({
      x: sx,
      y: 2.3,
      z: sz,
      rot,
      w: 3.2,
      h: 0.55,
      text: "SLATER HALL",
      sub: "GYMNASIUM ENTRANCE",
      bg: "#8f3128",
    });
  }
  // Swami Vivekananda: tall tapered red pedestal, between the Guest House and the Clock Tower
  {
    const [x, z] = freeSpot(66, -84, 2);
    const rot = Math.PI * 0.9;
    const ped = new THREE.CylinderGeometry(0.72, 1.05, 2.6, 4);
    P("#b04a44").add(ped, mat4(x, 1.3, z, 1, 1, 1, rot + Math.PI / 4));
    P("#8e3a35").box(x, 2.68, z, 1.25, 0.16, 1.25, rot);
    P("#8e3a35").box(x, 0.1, z, 2.2, 0.2, 2.2, rot);
    figure(P(BRONZE), x, 2.76, z, rot, "folded");
    keep(x, z, 5, 1.1, 5);
    boards.push({ x: x + Math.sin(rot) * 0.72, y: 1.5, z: z + Math.cos(rot) * 0.72, rot, w: 0.8, h: 0.5, text: "SWAMI VIVEKANANDA", sub: "1863–1902", bg: "#1f2021" });
  }

  // ── Badal Sarkar open-air stage site: red brick plaque wall, paved apron, potted plants ──
  {
    const [x, z] = freeSpot(128, -128, 4);
    const rot = 0.5;
    const c = Math.cos(rot),
      s = Math.sin(rot);
    const at = (a: number, o: number): P2 => [x + c * a + s * o, z - s * a + c * o];
    P("#a8442f").box(x, 0.75, z, 2.6, 1.5, 0.5, rot);
    keep(x, z, 8, 1.2, 1.6);
    P("#8f3826").box(x, 1.54, z, 2.8, 0.1, 0.62, rot);
    const [ax, az] = at(0, 2.6);
    P("#b9b4a6").box(ax, 0.05, az, 7, 0.1, 5, rot);
    boards.push({ x: x + s * 0.27, y: 0.9, z: z + c * 0.27, rot, w: 1.9, h: 0.85, text: "BADAL SARKAR OPEN AIR STAGE", sub: "site · alumnus, playwright and director", bg: "#26282a" });
    for (let k = -2; k <= 2; k++) {
      const [px, pz] = at(k * 1.3 + 3.4, 0.9);
      P("#a4553a").prism(px, pz, 0.2, 0, 0.32, 8);
      P("#3f7a34").add(new THREE.ConeGeometry(0.42, 0.9, 7), mat4(px, 0.75, pz, 1, 1, 1));
    }
  }

  // ── mid-nineteenth-century cemetery at the user-provided coordinates ──
  {
    const [x, z] = CEMETERY_SITE_POSITION;
    const W = 22,
      D = 15;
    keep(x, z, 15);
    const wall = P("#efe3c4"),
      cap = P("#c9573a");
    for (const [cx, cz, w, d] of [
      [0, -D / 2, W, 0.3],
      [0, D / 2, W, 0.3],
      [-W / 2, 0, 0.3, D],
      [W / 2, 0, 0.3, D * 0.7],
    ] as [number, number, number, number][]) {
      wall.box(x + cx, 0.4, z + cz, w, 0.8, d);
      cap.box(x + cx, 0.86, z + cz, w + 0.12, 0.12, d + 0.12);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cap.box(x + (sx * W) / 2, 0.55, z + (sz * D) / 2, 0.6, 1.1, 0.6);
    const slab = P("#b9bab4"),
      dark = P("#6e706c");
    const graves: [number, number, number, number][] = [
      [-7, -4, 2.2, 0], [-3, -3.5, 2.0, 0.15], [1.5, -4.5, 2.3, 0], [6, -3, 2.0, -0.1], [-6, 1, 2.1, 0.1], [-1.5, 2, 2.4, 0], [3.5, 1.5, 2.0, 0.2], [7.5, 3.5, 2.2, 0], [-4, 5, 2.0, 0], [1, 5.2, 2.1, -0.15],
    ];
    graves.forEach(([gx, gz, len, rot], i) => {
      slab.box(x + gx, 0.12, z + gz, 1.1, 0.24, len, rot);
      dark.box(x + gx, 0.25, z + gz, 0.7, 0.03, len - 0.5, rot);
      if (i % 3 === 0) {
        // raised chest tomb with a small headstone
        slab.box(x + gx, 0.5, z + gz, 0.9, 0.6, len - 0.3, rot);
        slab.box(x + gx, 1.0, z + gz - len / 2 + 0.2, 0.7, 0.6, 0.16, rot);
      }
    });
    boards.push({ x: x + W / 2 + 0.2, y: 1.5, z: z + D * 0.42, rot: Math.PI / 2, w: 2.4, h: 0.7, text: "CEMETERY", sub: "site coordinates supplied · model approximate", bg: "#1d3b2a" });
    P("#23272b").box(x + W / 2 + 0.2, 0.75, z + D * 0.42, 0.08, 1.5, 0.08);
  }

  // ── Study Park: shaded desks and a paved reading court inside the mapped recreation ground ──
  const studyPark = GREENS.find((g) => g.id === 517922494);
  if (studyPark) {
    const [x, z] = studyPark.center;
    const rot = 0.18;
    const c = Math.cos(rot),
      s = Math.sin(rot);
    const at = (a: number, o: number): P2 => [x + c * a + s * o, z - s * a + c * o];
    keep(x, z, 16);
    P("#b9b4a6").box(x, 0.04, z, 18, 0.08, 12, rot);
    const timber = P("#765638"),
      shade = P("#75664b");
    for (const a of [-5, 5]) {
      for (const o of [-2.7, 2.7]) {
        const [px, pz] = at(a, o);
        timber.box(px, 1.45, pz, 0.2, 2.9, 0.2, rot);
      }
    }
    for (const y of [2.85, 3.05]) timber.box(x, y, z, 10.4, 0.14, 5.8, rot);
    for (let i = -4; i <= 4; i++) {
      const [px, pz] = at(i * 1.15, 0);
      shade.box(px, 3.16, pz, 0.08, 0.08, 5.7, rot);
    }
    for (const a of [-3, 3]) {
      const [tx, tz] = at(a, 0);
      timber.box(tx, 0.95, tz, 2.3, 0.12, 0.9, rot);
      for (const o of [-0.32, 0.32]) {
        const [bx, bz] = at(a, o);
        timber.box(bx, 0.48, bz, 0.1, 0.9, 0.1, rot);
      }
      const [sx, sz] = at(a, 1.35);
      timber.box(sx, 0.52, sz, 2.5, 0.12, 0.34, rot);
      for (const o of [-0.85, 0.85]) {
        const [bx, bz] = at(a + o, 1.35);
        timber.box(bx, 0.25, bz, 0.1, 0.5, 0.1, rot);
      }
    }
    const [bx, bz] = at(0, 7.6);
    for (const a of [-1.1, 1.1]) {
      const [px, pz] = at(a, 7.6);
      timber.box(px, 0.8, pz, 0.12, 1.6, 0.12, rot);
    }
    boards.push({ x: bx, y: 1.25, z: bz, rot, w: 2.5, h: 0.7, text: "STUDY PARK", sub: "quiet reading · shaded seating", bg: "#24533e" });
  }

  // ── cricket square in the middle of the Oval ──
  const oval = GREENS.find((g) => g.name === "Oval");
  if (oval) {
    const [x, z] = oval.center;
    keep(x, z, 12);
    P("#c9b98a").box(x, 0.045, z, 3.05, 0.03, 20.1, 0.35);
    P("#d8cba0").box(x, 0.05, z, 2.6, 0.03, 18, 0.35);
    for (const e of [-1, 1]) {
      const sx = x + Math.sin(0.35) * e * 10.06,
        sz = z + Math.cos(0.35) * e * 10.06;
      for (const o of [-0.11, 0, 0.11]) P("#f2efe6").box(sx + Math.cos(0.35) * o, 0.4, sz - Math.sin(0.35) * o, 0.035, 0.72, 0.035);
      P("#f5f5f0").box(sx - Math.sin(0.35) * e * 1.22, 0.068, sz - Math.cos(0.35) * e * 1.22, 2.64, 0.01, 0.06, 0.35); // crease
    }
  }

  // ── tea stalls: tin-roofed kiosk, counter, kettle, benches ──
  const stall = (x0: number, z0: number, rot: number, name: string) => {
    const [x, z] = freeSpot(x0, z0, 2.5);
    const c = Math.cos(rot),
      s = Math.sin(rot);
    const at = (a: number, o: number): [number, number] => [x + c * a + s * o, z - s * a + c * o];
    P("#2f6f8f").box(x, 1.1, z, 3, 2.2, 2.2, rot); // painted timber cabin
    keep(x, z, 6, 1.6, 2.4);
    P("#8a8d90").box(...([at(0, 0.5)[0], 2.42, at(0, 0.5)[1]] as [number, number, number]), 3.8, 0.08, 3.6, rot); // tin roof
    P("#6b4a36").box(...([at(0, 1.35)[0], 0.95, at(0, 1.35)[1]] as [number, number, number]), 2.8, 0.1, 0.6, rot); // counter
    P("#1c1c1e").box(...([at(0, 1.12)[0], 1.55, at(0, 1.12)[1]] as [number, number, number]), 2.5, 1.0, 0.08, rot); // serving hatch
    P("#c9c9c4").prism(...at(-0.8, 1.4), 0.14, 1.0, 1.26, 8); // kettle
    for (const o of [-0.3, 0, 0.3]) P("#e8e4d6").prism(...at(0.5 + o, 1.42), 0.045, 1.0, 1.1, 6); // clay cups
    for (const sgn of [-1, 1]) {
      P("#7a5a40").box(...([at(sgn * 2.2, 3)[0], 0.45, at(sgn * 2.2, 3)[1]] as [number, number, number]), 0.35, 0.06, 2, rot);
      for (const o of [-0.85, 0.85]) P("#5a4230").box(...([at(sgn * 2.2, 3 + o)[0], 0.22, at(sgn * 2.2, 3 + o)[1]] as [number, number, number]), 0.3, 0.44, 0.08, rot);
    }
    boards.push({ x: at(0, 1.72)[0], y: 2.2, z: at(0, 1.72)[1], rot, w: 2.6, h: 0.4, text: name, bg: "#b5402e" });
  };
  const am = landmarkById("amenities-centre");
  if (am) stall(am.position[0] - 22, am.position[1] + 14, 2.2, "TEA · SNACKS · CHAI");
  const h9 = buildingByName("Hostel 9");
  if (h9) stall(h9.center[0] + 34, h9.center[1] + 30, 0.4, "CHA · BISCUIT · MAGGI");

  // ── scooters and motorbikes parked by the busiest entrances ──
  for (const name of ["Main Academic Building", "Science & Technology Building", "Ramanujan Central Library", "Hostel 14", "Sen Hall", "Richardson Hall", "Hostel 9", "Wolfenden Hall"]) {
    const e = ENTRANCES.get(name);
    if (!e) continue;
    const px = -e.normal[1],
      pz = e.normal[0];
    const rot = Math.atan2(e.normal[0], e.normal[1]);
    const cols = ["#b23a2c", "#2c4f8a", "#1f1f22", "#d9d5c8", "#3f7a52", "#8a8d90"];
    for (let k = 0; k < 5; k++) {
      const x = e.pos[0] + e.normal[0] * 4.2 - px * (8.5 + k * 0.95),
        z = e.pos[1] + e.normal[1] * 4.2 - pz * (8.5 + k * 0.95);
      if (blocked(x, z, { building: 0.8, road: 0.3 })) continue;
      const body = P(cols[(k + name.length) % cols.length]);
      body.box(x, 0.62, z, 0.36, 0.3, 1.25, rot); // body + seat
      body.box(x + e.normal[0] * 0.5, 0.78, z + e.normal[1] * 0.5, 0.34, 0.6, 0.16, rot); // front apron
      P("#1c1c1e").box(x - e.normal[0] * 0.12, 0.86, z - e.normal[1] * 0.12, 0.3, 0.1, 0.7, rot);
      P("#1c1c1e").box(x + e.normal[0] * 0.56, 1.1, z + e.normal[1] * 0.56, 0.62, 0.05, 0.05, rot); // handlebar
      for (const o of [-0.5, 0.52]) P("#151517").add(new THREE.CylinderGeometry(0.24, 0.24, 0.11, 10), mat4(x + e.normal[0] * o, 0.24, z + e.normal[1] * o, 1, 1, 1, rot, Math.PI / 2));
    }
  }

  // ── notice boards under a little tin canopy near the academic entrances ──
  for (const [name, text, sub] of [
    ["Main Academic Building", "NOTICE BOARD", "class routine · examinations · REBECA"],
    ["Ramanujan Central Library", "LIBRARY NOTICES", "new arrivals · timings"],
  ] as const) {
    const e = ENTRANCES.get(name);
    if (!e) continue;
    const px = -e.normal[1],
      pz = e.normal[0];
    const x = e.pos[0] + e.normal[0] * 9.5 + px * 9,
      z = e.pos[1] + e.normal[1] * 9.5 + pz * 9;
    const rot = Math.atan2(e.normal[0], e.normal[1]);
    for (const o of [-1.1, 1.1]) P("#23272b").box(x + px * o, 1.1, z + pz * o, 0.08, 2.2, 0.08, rot);
    P("#5a4230").box(x, 1.45, z, 2.3, 1.2, 0.06, rot);
    P("#8a8d90").box(x, 2.25, z, 2.7, 0.05, 0.7, rot);
    const papers = ["#f4f1e6", "#f6e9a8", "#cfe3f2", "#f2d0d0", "#e6f0d2"];
    for (let k = 0; k < 6; k++) P(papers[k % papers.length]).box(x + px * (-0.8 + (k % 3) * 0.8) + e.normal[0] * 0.04, 1.2 + Math.floor(k / 3) * 0.42, z + pz * (-0.8 + (k % 3) * 0.8) + e.normal[1] * 0.04, 0.5, 0.34, 0.02, rot);
    boards.push({ x: x + e.normal[0] * 0.05, y: 1.95, z: z + e.normal[1] * 0.05, rot, w: 2.2, h: 0.24, text, sub, bg: "#1d3b2a" });
  }

  // ── cycle rickshaws waiting outside the First Gate ──
  const fg = landmarkById("first-gate");
  if (fg) {
    // line them up along the kerb of the public road nearest the gate, on the campus side
    let seg: { p: P2; dx: number; dz: number; w: number } | null = null,
      bd = Infinity;
    for (const rd of ROADS) {
      if (rd.campus || rd.kind === "footway" || rd.kind === "path") continue;
      for (let i = 0; i < rd.pts.length - 1; i++) {
        const c = closestOnSegment(fg.position[0], fg.position[1], rd.pts[i], rd.pts[i + 1]);
        const d = Math.hypot(c[0] - fg.position[0], c[1] - fg.position[1]);
        const l = Math.hypot(rd.pts[i + 1][0] - rd.pts[i][0], rd.pts[i + 1][1] - rd.pts[i][1]) || 1;
        if (d < bd && !inCampus(c[0], c[1])) {
          bd = d;
          seg = { p: c, dx: (rd.pts[i + 1][0] - rd.pts[i][0]) / l, dz: (rd.pts[i + 1][1] - rd.pts[i][1]) / l, w: rd.width };
        }
      }
    }
    const sg = seg ?? { p: [fg.position[0], fg.position[1] - 8] as P2, dx: 1, dz: 0, w: 8 };
    const tx = sg.dx,
      tz = sg.dz;
    // kerb side that faces the gate
    const side = (fg.position[0] - sg.p[0]) * -tz + (fg.position[1] - sg.p[1]) * tx > 0 ? 1 : -1;
    const ox = -tz * side,
      oz = tx * side;
    const bx = sg.p[0] + ox * (sg.w / 2 - 1.3),
      bz = sg.p[1] + oz * (sg.w / 2 - 1.3);
    for (let k = 0; k < 3; k++) {
      const x = bx + tx * (7 + k * 3.2),
        z = bz + tz * (7 + k * 3.2);
      const rot = Math.atan2(tx, tz);
      const seat = P(["#b23a2c", "#2c6f4f", "#2c4f8a"][k]);
      seat.box(x - tx * 0.5, 0.75, z - tz * 0.5, 1.05, 0.5, 0.95, rot); // passenger seat
      seat.box(x - tx * 0.95, 1.15, z - tz * 0.95, 1.05, 0.7, 0.1, rot); // back rest
      P(["#e0b23a", "#d9d5c8", "#e0b23a"][k]).box(x - tx * 0.55, 1.78, z - tz * 0.55, 1.15, 0.06, 1.2, rot); // hood
      for (const o of [-0.5, 0.5]) P("#23272b").box(x - tx * 1.05 + ox * o, 1.45, z - tz * 1.05 + oz * o, 0.04, 0.7, 0.04, rot);
      P("#23272b").box(x + tx * 0.6, 0.6, z + tz * 0.6, 0.06, 0.06, 1.5, rot); // frame
      P("#23272b").box(x + tx * 1.25, 0.95, z + tz * 1.25, 0.5, 0.05, 0.05, rot); // handlebar
      P("#3a2a1e").box(x + tx * 0.5, 0.92, z + tz * 0.5, 0.26, 0.07, 0.3, rot); // saddle
      const wheel = new THREE.TorusGeometry(0.34, 0.035, 5, 14);
      for (const [a, o] of [[1.3, 0], [-0.55, 0.56], [-0.55, -0.56]] as [number, number][]) P("#151517").add(wheel, mat4(x + tx * a + ox * o, 0.36, z + tz * a + oz * o, 1, 1, 1, rot + Math.PI / 2));
    }
  }

  return { paints: [...paints.entries()].map(([color, g]) => ({ color, geo: g.build() })), boards, solids };
}

function BoardMesh({ b }: { b: Board }) {
  const tex = useMemo(() => textTexture(b.text, { w: 512, h: Math.max(64, Math.round((512 * b.h) / b.w)), bg: b.bg ?? "#1d3b2a", font: 40, sub: b.sub, border: "" }), [b]);
  return (
    <mesh position={[b.x, b.y, b.z]} rotation={[0, b.rot, 0]}>
      <planeGeometry args={[b.w, b.h]} />
      <meshStandardMaterial map={tex} roughness={0.8} side={THREE.DoubleSide} />
    </mesh>
  );
}

export function CampusLife() {
  const built = useMemo(build, []);
  return (
    <group>
      {built.paints.map((p) => (
        <mesh key={p.color} geometry={p.geo} material={paintMaterial(p.color)} castShadow receiveShadow />
      ))}
      {built.boards.map((b, i) => (
        <BoardMesh key={i} b={b} />
      ))}
      <RigidBody type="fixed" colliders={false}>
        {built.solids.map(([x, z, r, h], i) => (
          <CylinderCollider key={i} args={[h / 2, r]} position={[x, h / 2, z]} />
        ))}
      </RigidBody>
    </group>
  );
}
