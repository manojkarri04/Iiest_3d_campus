"use client";
import { useMemo } from "react";
import { CylinderCollider, RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { buildingByName, CEMETERY_SITE_POSITION, landmarkById } from "@/data/landmarks";
import { GREENS, ROADS, WATER, inCampus, latLonToWorld } from "@/lib/campus";
import { GeoBuilder } from "@/lib/geoBuilder";
import { P2, closestOnSegment, distToPolyline, offsetPoly } from "@/lib/geo";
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
  const addIronGrill = (points: P2[]) => {
    const iron = P("#292e31");
    const height = 1.5;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      if (length === 0) continue;
      const rotation = Math.atan2(-dz, dx);
      const midpointX = (a[0] + b[0]) / 2;
      const midpointZ = (a[1] + b[1]) / 2;

      for (const y of [0.12, height - 0.06]) {
        iron.box(midpointX, y, midpointZ, length, 0.1, 0.1, rotation);
      }

      const postCount = Math.max(1, Math.ceil(length / 4.5));
      for (let post = 0; post <= postCount; post++) {
        const t = post / postCount;
        iron.box(a[0] + dx * t, height / 2, a[1] + dz * t, 0.11, height, 0.11, rotation);
      }

      for (let distance = 1.5; distance < length; distance += 1.5) {
        const t = distance / length;
        iron.box(a[0] + dx * t, height / 2, a[1] + dz * t, 0.045, height - 0.2, 0.045, rotation);
      }
    }
  };

  const ovalBoundary = GREENS.find((area) => area.name === "Oval");
  if (ovalBoundary) addIronGrill(ovalBoundary.pts);
  const bidishaBoundary = WATER.find((area) => area.name === "Bidisha Lake");
  if (bidishaBoundary) addIronGrill(bidishaBoundary.pts);
  const neemLakeBoundary = WATER.find((area) => area.name === "Neem Lake");
  if (neemLakeBoundary) {
    addIronGrill(neemLakeBoundary.pts);
    const plantingRows = [offsetPoly(neemLakeBoundary.pts, 1.8), offsetPoly(neemLakeBoundary.pts, 3.2)];
    const leaves = P("#4d8049");
    const flowerColors = ["#e87591", "#f0d45b", "#fff1dc", "#a68ac5"];
    const leafGeometry = new THREE.SphereGeometry(0.28, 7, 5);
    const flowerGeometry = new THREE.SphereGeometry(0.075, 6, 5);
    const flowerOffsets = [[-0.18, -0.07], [0.12, -0.12], [0, 0.18]];
    let flowerIndex = 0;
    for (let row = 0; row < plantingRows.length; row++) {
      const plantingLine = plantingRows[row];
      let nextPlant = row === 0 ? 0.55 : 1.1;
      for (let i = 0; i < plantingLine.length; i++) {
        const a = plantingLine[i];
        const b = plantingLine[(i + 1) % plantingLine.length];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const length = Math.hypot(dx, dz);
        let distance = nextPlant;
        while (distance < length) {
          const t = distance / length;
          const x = a[0] + dx * t;
          const z = a[1] + dz * t;
          distance += 1.1;
          if (blocked(x, z, { building: 1.6, road: 1.5, water: 0 })) continue;
          leaves.add(leafGeometry, mat4(x, 0.23, z, 1.6, 0.8, 1.6));
          const flowers = P(flowerColors[flowerIndex++ % flowerColors.length]);
          for (const [ox, oz] of flowerOffsets) {
            flowers.add(flowerGeometry, mat4(x + ox, 0.43, z + oz, 1, 1, 1));
          }
          keep(x, z, 0.8);
        }
        nextPlant = distance - length;
      }
    }
  }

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
  // Swami Vivekananda: tall tapered red pedestal, between the Guest House and the Clock Tower
  {
    const [x, z] = freeSpot(66, 84, 2);
    const rot = Math.PI * 0.9;
    const ped = new THREE.CylinderGeometry(0.72, 1.05, 2.6, 4);
    P("#b04a44").add(ped, mat4(x, 1.3, z, 1, 1, 1, rot + Math.PI / 4));
    P("#8e3a35").box(x, 2.68, z, 1.25, 0.16, 1.25, rot);
    P("#8e3a35").box(x, 0.1, z, 2.2, 0.2, 2.2, rot);
    figure(P(BRONZE), x, 2.76, z, rot, "folded");
    keep(x, z, 5, 1.1, 5);
  }

  // ── Badal Sarkar open-air stage site: paved apron and potted plants ──
  {
    const [x, z] = freeSpot(128, -128, 4);
    const rot = 0.5;
    const c = Math.cos(rot),
      s = Math.sin(rot);
    const at = (a: number, o: number): P2 => [x + c * a + s * o, z - s * a + c * o];
    keep(x, z, 8);
    const [ax, az] = at(0, 2.6);
    P("#b9b4a6").box(ax, 0.05, az, 7, 0.1, 5, rot);
    for (let k = -2; k <= 2; k++) {
      const [px, pz] = at(k * 1.3 + 3.4, 0.9);
      P("#a4553a").prism(px, pz, 0.2, 0, 0.32, 8);
      P("#3f7a34").add(new THREE.ConeGeometry(0.42, 0.9, 7), mat4(px, 0.75, pz, 1, 1, 1));
    }
  }

  // ── mid-nineteenth-century cemetery at the user-provided coordinates ──
  {
    const [x, z] = CEMETERY_SITE_POSITION;
    const W = 36,
      D = 18,
      rotation = -0.34;
    const point = (a: number, o: number): P2 => [x + Math.cos(rotation) * a + Math.sin(rotation) * o, z - Math.sin(rotation) * a + Math.cos(rotation) * o];
    keep(x, z, 22);

    const masonry = P("#bcb9b1"),
      inset = P("#aaa79f"),
      trim = P("#d2cfc7"),
      coping = P("#e2dfd7");
    const addWallSide = (long: boolean, side: number) => {
      const length = long ? W : D;
      const angle = long ? rotation : rotation + side * (Math.PI / 2);
      const [wx, wz] = long ? point(0, side * D / 2) : point(side * W / 2, 0);
      const bays = Math.round(length / 4.5);
      const spacing = length / bays;
      masonry.box(wx, 0.14, wz, length, 0.28, 0.5, angle);
      masonry.box(wx, 0.56, wz, length, 0.8, 0.42, angle);
      coping.box(wx, 1.05, wz, length + 0.12, 0.18, 0.64, angle);

      for (let i = 1; i < bays; i++) {
        const offset = -length / 2 + i * spacing;
        const [px, pz] = long ? point(offset, side * D / 2) : point(side * W / 2, offset);
        masonry.box(px, 0.58, pz, 0.48, 1.04, 0.58, angle);
        coping.box(px, 1.13, pz, 0.72, 0.16, 0.74, angle);
      }

      const faceAngle = long ? rotation + (side < 0 ? Math.PI : 0) : angle;
      for (let i = 0; i < bays; i++) {
        const offset = -length / 2 + (i + 0.5) * spacing;
        const [px, pz] = long ? point(offset, side * (D / 2 + 0.24)) : point(side * (W / 2 + 0.24), offset);
        const panelWidth = spacing - 1.05;
        inset.box(px, 0.63, pz, panelWidth, 0.38, 0.04, faceAngle);
        trim.box(px, 0.42, pz, panelWidth + 0.08, 0.06, 0.06, faceAngle);
        trim.box(px, 0.84, pz, panelWidth + 0.08, 0.06, 0.06, faceAngle);
        for (const edge of [-1, 1]) {
          trim.box(px + Math.cos(faceAngle) * edge * (panelWidth / 2), 0.63, pz - Math.sin(faceAngle) * edge * (panelWidth / 2), 0.06, 0.42, 0.06, faceAngle);
        }
      }
    };

    for (const side of [-1, 1]) {
      addWallSide(true, side);
      addWallSide(false, side);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const [px, pz] = point((sx * W) / 2, (sz * D) / 2);
      masonry.box(px, 0.6, pz, 0.78, 1.2, 0.78, rotation);
      coping.box(px, 1.26, pz, 0.96, 0.16, 0.96, rotation);
    }

    const trunk = P("#705b49"),
      foliage = P("#466744"),
      foliageLight = P("#56764a");
    const crown = new THREE.SphereGeometry(1, 8, 6);
    for (const [tx, tz] of [
      [-14, -1],
      [14, -1],
    ] as [number, number][]) {
      const [wx, wz] = point(tx, tz);
      trunk.add(new THREE.CylinderGeometry(0.2, 0.34, 5.2, 7), mat4(wx, 2.6, wz, 1, 1, 1, rotation));
      for (const [ox, oz, scale, color] of [
        [0, 0, 2.05, foliage],
        [-1.15, -0.25, 1.45, foliageLight],
        [1.05, 0.15, 1.55, foliage],
        [0.2, 1.05, 1.35, foliageLight],
      ] as [number, number, number, GeoBuilder][]) {
        const [cx, cz] = point(tx + ox, tz + oz);
        color.add(crown, mat4(cx, 5.45, cz, scale, scale * 0.82, scale));
      }
    }

    const graveStone = P("#c4c2bb"),
      graveLight = P("#d0cec6"),
      engraving = P("#77776f");
    const graves: [number, number, number, number, number, "slab" | "tablet" | "chest" | "monument"][] = [
      [-10, -5.2, 1.15, 2.4, -0.04, "tablet"], [-5, -5.5, 1.2, 2.6, 0.03, "slab"], [0, -5, 1.45, 3, 0, "chest"], [5, -5.4, 1.25, 2.5, -0.06, "tablet"], [10, -5, 1.3, 2.7, 0.05, "monument"],
      [-10, -0.2, 1.2, 2.7, 0.05, "slab"], [-5, 0.2, 1.3, 2.5, -0.04, "tablet"], [0, 0, 1.35, 2.8, 0.03, "monument"], [5, 0.1, 1.15, 2.4, 0.06, "chest"], [10, 0.3, 1.3, 2.7, -0.03, "tablet"],
      [-10, 5, 1.25, 2.6, 0.03, "chest"], [-5, 5.2, 1.2, 2.4, -0.05, "tablet"], [0, 5.1, 1.15, 2.7, 0.04, "slab"], [5, 5, 1.4, 2.8, -0.02, "tablet"], [10, 5.2, 1.2, 2.5, 0.05, "slab"],
    ];
    const arch = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    graves.forEach(([gx, gz, width, length, angle, style], i) => {
      const gravePoint = (a: number, o: number): P2 => point(gx + Math.cos(angle) * a + Math.sin(angle) * o, gz - Math.sin(angle) * a + Math.cos(angle) * o);
      const [px, pz] = point(gx, gz);
      const graveRotation = rotation + angle;
      const stone = i % 3 === 0 ? graveLight : graveStone;
      stone.box(px, 0.1, pz, width + 0.2, 0.16, length + 0.25, graveRotation);

      if (style === "chest" || style === "monument") {
        stone.box(px, 0.43, pz, width * 0.82, 0.48, length * 0.72, graveRotation);
        graveLight.box(px, 0.7, pz, width * 0.92, 0.1, length * 0.78, graveRotation);
      } else {
        stone.box(px, 0.25, pz, width, 0.16, length, graveRotation);
        engraving.box(px, 0.34, pz, width * 0.54, 0.025, length * 0.58, graveRotation);
      }

      if (style !== "slab") {
        const headOffset = length / 2 - 0.22;
        const [hx, hz] = gravePoint(0, -headOffset);
        const [fx, fz] = gravePoint(0, -headOffset + 0.09);
        stone.box(hx, 0.62, hz, width * 0.66, 0.18, 0.34, graveRotation);
        stone.box(hx, 1.06, hz, width * 0.5, 0.76, 0.15, graveRotation);
        stone.add(arch, mat4(hx, 1.43, hz, width * 0.25, 0.22, 0.08, graveRotation));
        engraving.box(fx, 1.04, fz, width * 0.28, 0.12, 0.025, graveRotation);
      }
    });
  }

  // ── Basketball court: exact user-provided location, blue half surface and fenced play area ──
  const basketballCourt = landmarkById("basketball-court");
  if (basketballCourt) {
    const [x, z] = basketballCourt.position;
    // Rotate the court 90 degrees beyond its previous heading, with the entrance on the south edge.
    const rot = 0.18 + Math.PI / 2;
    const c = Math.cos(rot),
      s = Math.sin(rot);
    const at = (a: number, o: number): P2 => [x + c * a + s * o, z - s * a + c * o];
    keep(x, z, 17);

    P("#b8b3a7").box(x, 0.025, z, 30, 0.05, 18, rot);
    P("#2f79a8").box(x, 0.055, z, 27.2, 0.035, 15.2, rot);
    for (const side of [-1, 1]) {
      const [sx, sz] = at(0, side * 7.05);
      P("#cf3f32").box(sx, 0.075, sz, 27.2, 0.025, 1.1, rot);
    }

    // White court markings.
    P("#f2efe3").box(x, 0.095, z, 0.16, 0.018, 14.8, rot);
    P("#f2efe3").box(x, 0.095, z, 12.0, 0.018, 0.16, rot);
    P("#f2efe3").add(new THREE.TorusGeometry(2.35, 0.09, 6, 32), mat4(x, 0.11, z, 1, 1, 1, rot + Math.PI / 2));
    for (const side of [-1, 1]) {
      const [hx, hz] = at(side * 10.7, 0);
      P("#f2efe3").box(hx, 0.095, hz, 0.16, 0.018, 10.8, rot);
      P("#f2efe3").box(...([at(side * 8.2, 0)[0], 0.095, at(side * 8.2, 0)[1]] as [number, number, number]), 5.0, 0.018, 0.16, rot);
      P("#f2efe3").box(...([at(side * 9.8, 0)[0], 0.095, at(side * 9.8, 0)[1]] as [number, number, number]), 2.8, 0.018, 0.16, rot);

      const [px, pz] = at(side * 12.0, 0);
      P("#1f5552").box(px, 1.15, pz, 0.18, 2.3, 0.18, rot);
      P("#d8d8cf").box(...([at(side * 11.2, 0)[0], 3.08, at(side * 11.2, 0)[1]] as [number, number, number]), 0.12, 1.25, 2.2, rot);
      P("#c9cbca").box(...([at(side * 10.85, 0)[0], 2.45, at(side * 10.85, 0)[1]] as [number, number, number]), 0.12, 0.12, 1.15, rot);
      P("#cf3f32").add(new THREE.TorusGeometry(0.38, 0.055, 6, 18), mat4(at(side * 10.55, 0)[0], 2.42, at(side * 10.55, 0)[1], 1, 1, 1, rot, Math.PI / 2));
    }

    // Green chain-link perimeter with posts and rail bands.
    const green = P("#27666a");
    for (const a of [-13.8, 13.8]) {
      for (const o of [-7.6, -3.8, 0, 3.8, 7.6]) {
        const [px, pz] = at(a, o);
        green.box(px, 1.65, pz, 0.10, 3.3, 0.10, rot);
      }
      for (const level of [1.1, 2.2, 3.25]) {
        green.box(at(a, 0)[0], level, at(a, 0)[1], 0.10, 0.10, 15.2, rot);
      }
    }
    for (const o of [-7.6, 7.6]) {
      for (const a of [-13.8, -9.2, -4.6, 0, 4.6, 9.2, 13.8]) {
        const [px, pz] = at(a, o);
        green.box(px, 1.65, pz, 0.10, 3.3, 0.10, rot);
      }
      green.box(at(0, o)[0], 3.25, at(0, o)[1], 27.6, 0.10, 0.10, rot);
    }

    // Small red-and-cream entrance pavilion matching the supplied photograph.
    const [gateX, gateZ] = at(-12.8, -8.8);
    P("#cf4a3a").box(gateX, 1.05, gateZ, 5.4, 2.1, 0.35, rot);
    P("#efe4bd").box(gateX, 2.16, gateZ, 5.8, 0.35, 0.55, rot);
    for (const o of [-2.2, 2.2]) {
      const [px, pz] = at(-12.8 + o, -8.8);
      P("#eee2bf").box(px, 1.0, pz, 0.7, 2.0, 0.7, rot);
    }
    boards.push({ x: gateX, y: 1.55, z: gateZ - Math.cos(rot) * 0.2, rot, w: 4.2, h: 0.65, text: "BASKETBALL COURT", sub: "outdoor sports", bg: "#5a3a32" });
  }

  // ── Volleyball court: fenced artificial turf ──
  const volleyballCourt = landmarkById("volleyball-court");
  if (volleyballCourt) {
    const [x, z] = volleyballCourt.position;
    const rot = -Math.PI / 2;
    const courtRotation = rot;
    const at = (a: number, o: number): P2 => [
      x + Math.cos(rot) * a + Math.sin(rot) * o,
      z - Math.sin(rot) * a + Math.cos(rot) * o,
    ];
    const courtAt = (a: number, o: number): P2 => [
      x + Math.cos(courtRotation) * a + Math.sin(courtRotation) * o,
      z - Math.sin(courtRotation) * a + Math.cos(courtRotation) * o,
    ];
    keep(x, z, 24);

    P("#c8bda7").box(x, 0.02, z, 38, 0.04, 26, rot);
    for (let a = -19; a < 19; a++) {
      for (let o = -13; o < 13; o++) {
        const tx = a + 0.5;
        const tz = o + 0.5;
        if (Math.abs(tx) < 15 && Math.abs(tz) < 10) continue;
        const tile = (a + o) % 2 === 0 ? "#e5ddc8" : "#9e614b";
        const [tileX, tileZ] = at(tx, tz);
        P(tile).box(tileX, 0.065, tileZ, 0.98, 0.05, 0.98, rot);
      }
    }

    P("#2f8944").box(x, 0.06, z, 29.8, 0.05, 19.8, rot);
    P("#42a34b").box(x, 0.09, z, 18, 0.05, 9, courtRotation);
    const courtLines = P("#f1f0e7");
    for (const o of [-4.5, 4.5]) {
      const [lx, lz] = courtAt(0, o);
      courtLines.box(lx, 0.12, lz, 18, 0.025, 0.12, courtRotation);
    }
    for (const a of [-9, 0, 9, -3, 3]) {
      const [lx, lz] = courtAt(a, 0);
      courtLines.box(lx, 0.12, lz, 0.12, 0.025, 9, courtRotation);
    }

    const net = P("#e7e8df");
    const netPosts = P("#2e628b");
    for (const o of [-4.8, 4.8]) {
      const [px, pz] = courtAt(0, o);
      netPosts.box(px, 1.3, pz, 0.14, 2.6, 0.14, courtRotation);
    }
    for (let y = 0.95; y <= 2.25; y += 0.22) net.box(x, y, z, 0.035, 0.025, 9.2, courtRotation);
    for (let o = -4.5; o <= 4.5; o += 0.35) {
      const [nx, nz] = courtAt(0, o);
      net.box(nx, 1.6, nz, 0.025, 1.3, 0.025, courtRotation);
    }
    net.box(x, 2.27, z, 0.08, 0.08, 9.4, courtRotation);

    const fence = P("#20282a");
    const fencePost = (a: number, o: number) => {
      const [px, pz] = at(a, o);
      fence.box(px, 1.6, pz, 0.12, 3.2, 0.12, rot);
    };
    const fenceRail = (a1: number, a2: number, o: number, y: number) => {
      const [rx, rz] = at((a1 + a2) / 2, o);
      fence.box(rx, y, rz, Math.abs(a2 - a1), 0.07, 0.07, rot);
    };
    for (const o of [-10, 10]) {
      const segments: [number, number][] = [[-15, 15]];
      for (const [start, end] of segments) {
        for (let a = start; a <= end; a += 4) fencePost(a, o);
        for (const y of [0.25, 1.6, 3.1]) fenceRail(start, end, o, y);
        for (let a = start + 0.5; a < end; a += 0.75) {
          const [px, pz] = at(a, o);
          fence.box(px, 1.6, pz, 0.025, 2.85, 0.025, rot);
        }
      }
      for (const y of [0.5, 1, 1.5, 2, 2.5, 3]) {
        const sideSegments: [number, number][] = [[-15, 15]];
        for (const [start, end] of sideSegments) fenceRail(start, end, o, y);
      }
    }
    for (const a of [-15, 15]) {
      const segments: [number, number][] = a === -15 ? [[-10, -3.2], [3.2, 10]] : [[-10, 10]];
      for (const [start, end] of segments) {
        for (let o = start; o < end; o += 4) {
          if (a !== -15 || Math.abs(o) !== 3.2) fencePost(a, o);
        }
        if (a !== -15 || Math.abs(end) !== 3.2) fencePost(a, end);
        const [fx, fz] = at(a, (start + end) / 2);
        for (const y of [0.25, 1.6, 3.1]) fence.box(fx, y, fz, 0.07, 0.07, end - start, rot);
        for (let o = start + 0.5; o < end; o += 0.75) {
          const [px, pz] = at(a, o);
          fence.box(px, 1.6, pz, 0.025, 2.85, 0.025, rot);
        }
        for (const y of [0.5, 1, 1.5, 2, 2.5, 3]) fence.box(fx, y, fz, 0.025, 0.025, end - start, rot);
      }
    }

    const gate = P("#202426");
    const [gateX, gateZ] = at(-15.1, 0);
    for (const o of [-3.2, 3.2]) {
      const [gx, gz] = at(-15.1, o);
      gate.box(gx, 1.8, gz, 0.55, 3.6, 0.55, rot);
    }
    gate.box(gateX, 3.75, gateZ, 0.55, 0.8, 6.9, rot);
    const [boardX, boardZ] = at(-15.4, 0);
    boards.push({ x: boardX, y: 3.75, z: boardZ, rot: Math.PI, w: 6.3, h: 0.65, text: "VOLLEYBALL COURT", sub: "OUTDOOR SPORTS", bg: "#171b1c" });

    const lights = P("#545b5a");
    for (const a of [-17, 17]) {
      for (const o of [-11, 11]) {
        const [px, pz] = at(a, o);
        lights.box(px, 4, pz, 0.12, 8, 0.12, rot);
        lights.box(px, 8.1, pz, 0.9, 0.18, 0.4, rot);
      }
    }
  }

  // ── Nature Study Park: shoreline trail and wayfinding beside Neem Lake ──
  const studyPark = landmarkById("study-park");
  const neemLake = WATER.find((w) => w.name === "Neem Lake");
  if (studyPark && neemLake) {
    const [x, z] = studyPark.position;
    const rot = 0.72;
    const c = Math.cos(rot),
      s = Math.sin(rot);
    const at = (a: number, o: number): P2 => [x + c * a + s * o, z - s * a + c * o];
    const shoreline = offsetPoly(neemLake.pts, 7);
    const trail = P("#aa9878");
    let nearestTrail: { x: number; z: number; rot: number; distance: number } | null = null;
    for (let i = 0; i < shoreline.length; i++) {
      const a = shoreline[i];
      const b = shoreline[(i + 1) % shoreline.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      if (length < 1) continue;
      const samples = Math.ceil(length / 5);
      let clear = true;
      for (let sample = 0; sample <= samples; sample++) {
        const t = sample / samples;
        if (blocked(a[0] + dx * t, a[1] + dz * t, { building: 2, road: 3, water: 0 })) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      const trailRotation = Math.atan2(-dz, dx);
      const trailX = (a[0] + b[0]) / 2;
      const trailZ = (a[1] + b[1]) / 2;
      trail.box(trailX, 0.035, trailZ, length + 0.1, 0.07, 2.4, trailRotation);
      const distance = Math.hypot(trailX - x, trailZ - z);
      if (!nearestTrail || distance < nearestTrail.distance) nearestTrail = { x: trailX, z: trailZ, rot: trailRotation, distance };
    }
    const timber = P("#765638");
    const [bx, bz] = at(0, -7.6);
    for (const a of [-1.1, 1.1]) {
      const [px, pz] = at(a, -7.6);
      timber.box(px, 0.8, pz, 0.12, 1.6, 0.12, rot);
    }
    boards.push({ x: bx, y: 1.25, z: bz, rot, w: 3.2, h: 0.7, text: "NATURE STUDY PARK", sub: "NEEM LAKE · CAMPUS ECOLOGY", bg: "#315339" });
    if (nearestTrail) {
      for (const side of [-0.9, 0.9]) {
        timber.box(
          nearestTrail.x + Math.cos(nearestTrail.rot) * side,
          0.65,
          nearestTrail.z - Math.sin(nearestTrail.rot) * side,
          0.1,
          1.3,
          0.1,
          nearestTrail.rot,
        );
      }
      boards.push({ x: nearestTrail.x, y: 1.35, z: nearestTrail.z, rot: nearestTrail.rot, w: 1.8, h: 0.6, text: "NEEM LAKE", sub: "shoreline nature trail", bg: "#315339" });
    }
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
