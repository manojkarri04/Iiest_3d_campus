"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { BallCollider, CylinderCollider, RigidBody } from "@react-three/rapier";
import { buildingByName } from "@/data/landmarks";
import { BUILDINGS } from "@/data/landmarks";
import { CAMPUS_ROADS, GREENS, RIVER, WATER, WORLD, CONTEXT_BUILDINGS, inCampus, greenAt, ROADS } from "@/lib/campus";
import { P2, distToPolyline, offsetPoly, pointInPoly, rng, samplePolyline } from "@/lib/geo";
import { ENTRANCES, blocked } from "@/lib/placement";
import { FILL_HOUSES } from "@/lib/context";
import { runtime } from "@/state/runtime";
import { useGame } from "@/state/useGame";
import { windUniforms } from "./materials";

type Kind = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 big broadleaf, 1 medium tree, 2 palm, 3 shrub, 4 Ashoka (columnar), 5 gulmohar, 6 banyan
export interface Plant {
  x: number;
  z: number;
  kind: Kind;
  scale: number;
  rot: number;
  tint: number;
  solid: boolean;
}

function coloured(parts: { geo: THREE.BufferGeometry; color: string; m?: THREE.Matrix4; jitter?: number }[], seed: number) {
  const r = rng(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  const nm = new THREE.Matrix3();
  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    const m = part.m ?? new THREE.Matrix4();
    nm.getNormalMatrix(m);
    const p = g.attributes.position;
    const nn = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      n.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize();
      pos.push(v.x, v.y, v.z);
      nor.push(n.x, n.y, n.z);
      c.set(part.color);
      // darker underside + per-vertex variation fakes self-shadowing in the canopy
      const shade = part.jitter ? 0.72 + 0.28 * Math.max(0, n.y * 0.5 + 0.5) + (r() - 0.5) * part.jitter : 1;
      col.push(c.r * shade, c.g * shade, c.b * shade);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

const T = (x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

function blob(radius: number, detail: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const p = g.attributes.position;
  const r = rng(seed);
  // displace by a hash of the direction so shared vertices move together
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453;
    const k = 1 + ((h - Math.floor(h)) - 0.5) * 0.34;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  void r;
  // Smooth "puffy" normals (pointing out from the blob centre) instead of faceted ones: the canopy
  // then shades like a mass of foliage rather than a cut gem.
  const nrm = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const l = Math.hypot(x, y, z) || 1;
    nrm[i * 3] = x / l;
    nrm[i * 3 + 1] = y / l;
    nrm[i * 3 + 2] = z / l;
  }
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  return g;
}

function makeGeometries(low: boolean) {
  const d = low ? 0 : 1;
  const sides = low ? 5 : 7;
  const big = coloured(
    [
      { geo: new THREE.CylinderGeometry(0.3, 0.52, 5.5, sides), color: "#4a3a2e", m: T(0, 2.75, 0) },
      // lime-washed trunk base with red bands – the signature look of the campus avenues
      { geo: new THREE.CylinderGeometry(0.5, 0.545, 1.15, sides), color: "#e9e6dc", m: T(0, 0.72, 0) },
      { geo: new THREE.CylinderGeometry(0.495, 0.5, 0.22, sides), color: "#b23a2c", m: T(0, 1.4, 0) },
      { geo: new THREE.CylinderGeometry(0.55, 0.56, 0.16, sides), color: "#b23a2c", m: T(0, 0.08, 0) },
      ...(low
        ? []
        : [
            { geo: new THREE.CylinderGeometry(0.14, 0.24, 4, 5), color: "#5b4636", m: T(1.2, 6, 0.3, 1, 1, 1, 0, 0, -0.75) },
            { geo: new THREE.CylinderGeometry(0.14, 0.24, 4, 5), color: "#5b4636", m: T(-1.1, 6, -0.6, 1, 1, 1, 0.4, 0, 0.7) },
          ]),
      { geo: blob(3.6, d, 1), color: "#3f6e2e", m: T(0, 9, 0, 1.25, 0.8, 1.25), jitter: 0.2 },
      { geo: blob(2.8, d, 2), color: "#4a7d33", m: T(3.2, 7.8, 0.8, 1.1, 0.75, 1.1), jitter: 0.2 },
      { geo: blob(2.8, d, 3), color: "#467530", m: T(-3, 7.6, -1.2, 1.1, 0.75, 1.1), jitter: 0.2 },
      ...(low
        ? []
        : [
            { geo: blob(2.5, d, 4), color: "#55863a", m: T(0.6, 8, 3.1, 1, 0.7, 1), jitter: 0.2 },
            { geo: blob(2.5, d, 5), color: "#3b682c", m: T(-0.8, 8.2, -3.2, 1, 0.7, 1), jitter: 0.2 },
            { geo: blob(2.2, d, 6), color: "#5a8c3e", m: T(1, 11, -0.5, 1, 0.8, 1), jitter: 0.2 },
          ]),
    ],
    11,
  );
  const medium = coloured(
    [
      { geo: new THREE.CylinderGeometry(0.16, 0.26, 3.4, sides), color: "#57463a", m: T(0, 1.7, 0) },
      { geo: new THREE.CylinderGeometry(0.245, 0.272, 1.1, sides), color: "#e9e6dc", m: T(0, 0.68, 0) },
      { geo: new THREE.CylinderGeometry(0.24, 0.245, 0.18, sides), color: "#b23a2c", m: T(0, 1.32, 0) },
      { geo: new THREE.CylinderGeometry(0.275, 0.28, 0.14, sides), color: "#b23a2c", m: T(0, 0.07, 0) },
      { geo: blob(2.2, d, 7), color: "#4f8436", m: T(0, 5.2, 0, 1, 1.05, 1), jitter: 0.22 },
      ...(low ? [] : [{ geo: blob(1.5, d, 8), color: "#5d9440", m: T(1.3, 4.4, 0.5), jitter: 0.22 }, { geo: blob(1.4, d, 9), color: "#467a30", m: T(-1.1, 4.6, -0.8), jitter: 0.22 }]),
    ],
    12,
  );
  // coconut palm: tall slender trunk, drooping fronds
  const palmParts: { geo: THREE.BufferGeometry; color: string; m?: THREE.Matrix4; jitter?: number }[] = [
    { geo: new THREE.CylinderGeometry(0.14, 0.24, 11, low ? 4 : 6), color: "#7a6a58", m: T(0.25, 5.5, 0, 1, 1, 1, 0, 0, -0.045) },
  ];
  const fronds = low ? 5 : 9;
  for (let i = 0; i < fronds; i++) {
    const f = new THREE.PlaneGeometry(1.0, 4.6, 1, low ? 2 : 5);
    const p = f.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const t = (p.getY(k) + 2.3) / 4.6;
      p.setY(k, p.getY(k) + 2.3);
      p.setZ(k, t * t * 2.3);
      p.setX(k, p.getX(k) * (1 - t * 0.75));
    }
    f.computeVertexNormals();
    const a = (i / fronds) * Math.PI * 2;
    palmParts.push({ geo: f, color: i % 2 ? "#4c8a3a" : "#3f7a31", m: new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationX(0.85 + (i % 3) * 0.2)).setPosition(0.5, 10.9, 0), jitter: 0.12 });
  }
  if (!low) palmParts.push({ geo: new THREE.SphereGeometry(0.42, 6, 5), color: "#5a4a2c", m: T(0.5, 10.7, 0) });
  const palm = coloured(palmParts, 13);
  const shrub = coloured(
    [
      { geo: blob(0.8, d, 21), color: "#4d8235", m: T(0, 0.6, 0, 1.1, 0.8, 1.1), jitter: 0.25 },
      ...(low ? [] : [{ geo: blob(0.55, d, 22), color: "#679a3f", m: T(0.6, 0.45, 0.3), jitter: 0.25 }, { geo: blob(0.5, d, 23), color: "#b0486a", m: T(-0.4, 0.95, -0.2, 0.5, 0.4, 0.5), jitter: 0.1 }]),
    ],
    14,
  );
  // Ashoka (Polyalthia longifolia): the tall dark columns standing in a row before Madhusudan Bhavan
  const ashoka = coloured(
    [
      { geo: new THREE.CylinderGeometry(0.1, 0.14, 2.4, 5), color: "#4f4034", m: T(0, 1.2, 0) },
      { geo: blob(1, d, 31), color: "#2c5527", m: T(0, 5.6, 0, 0.95, 3.6, 0.95), jitter: 0.2 },
      { geo: blob(1, d, 32), color: "#356330", m: T(0, 3.2, 0, 1.05, 2.0, 1.05), jitter: 0.2 },
    ],
    15,
  );
  // Gulmohar (Delonix regia): low spreading umbrella crown, scarlet-orange in flower
  const gulmohar = coloured(
    [
      { geo: new THREE.CylinderGeometry(0.22, 0.36, 4.2, sides), color: "#5a4a3c", m: T(0, 2.1, 0) },
      { geo: new THREE.CylinderGeometry(0.34, 0.37, 1.1, sides), color: "#e9e6dc", m: T(0, 0.68, 0) },
      { geo: new THREE.CylinderGeometry(0.335, 0.34, 0.2, sides), color: "#b23a2c", m: T(0, 1.34, 0) },
      { geo: blob(3.4, d, 41), color: "#4f8a38", m: T(0, 6.3, 0, 1.4, 0.58, 1.4), jitter: 0.2 },
      { geo: blob(2.6, d, 42), color: "#5a9440", m: T(3.2, 5.8, 1, 1.15, 0.55, 1.15), jitter: 0.2 },
      { geo: blob(2.6, d, 43), color: "#4a8234", m: T(-3, 5.9, -1.4, 1.15, 0.55, 1.15), jitter: 0.2 },
      // sprays of scarlet blossom scattered over the crown
      ...([[1.6, 7.9, 0.4], [-1.4, 7.8, 1.6], [0.2, 8.1, -1.8], [3.9, 7.0, 1.4], [-3.8, 7.1, -1.2], [2.6, 7.3, -2.4], [-2.2, 7.4, -3.0], [-0.6, 7.6, 3.2]] as [number, number, number][])
        .slice(0, low ? 4 : 8)
        .map(([x, y, z], i) => ({ geo: blob(0.95, 0, 60 + i), color: i % 3 ? "#d9502c" : "#e8742e", m: T(x, y, z, 1.25, 0.42, 1.25), jitter: 0.25 })),
    ],
    16,
  );
  // Banyan: a huge spreading crown on a fluted trunk, with aerial roots dropping to the ground
  const banyanParts: { geo: THREE.BufferGeometry; color: string; m?: THREE.Matrix4; jitter?: number }[] = [
    { geo: new THREE.CylinderGeometry(0.9, 1.5, 6, low ? 6 : 9), color: "#6b5a4a", m: T(0, 3, 0) },
    { geo: blob(5.2, d, 51), color: "#356328", m: T(0, 10.5, 0, 1.5, 0.75, 1.5), jitter: 0.2 },
    { geo: blob(4.2, d, 52), color: "#3f7030", m: T(6.5, 8.6, 1.5, 1.2, 0.7, 1.2), jitter: 0.2 },
    { geo: blob(4.2, d, 53), color: "#3a692c", m: T(-6.2, 8.8, -2, 1.2, 0.7, 1.2), jitter: 0.2 },
    { geo: blob(4, d, 54), color: "#447634", m: T(1.5, 8.4, 6.4, 1.2, 0.7, 1.2), jitter: 0.2 },
    { geo: blob(4, d, 55), color: "#335e27", m: T(-1.8, 8.6, -6.6, 1.2, 0.7, 1.2), jitter: 0.2 },
  ];
  const roots: [number, number, number][] = low ? [[4.5, 1, 6.5], [-4.2, -2, 6.6]] : [[4.5, 1, 6.5], [-4.2, -2, 6.6], [1.6, 5, 6.2], [-2, -5.2, 6.4], [6.8, -1.5, 6], [-6.6, 1.2, 6.2], [3.2, -4, 6.6], [-3.4, 4.2, 6.4]];
  for (const [x, z, h] of roots) banyanParts.push({ geo: new THREE.CylinderGeometry(0.07, 0.13, h, 5), color: "#7a6a58", m: T(x, h / 2, z) });
  const banyan = coloured(banyanParts, 17);
  return [big, medium, palm, shrub, ashoka, gulmohar, banyan];
}

/** Deterministic planting plan derived from the map: avenues, the wood, lake banks, lawns. */
export function plantCampus(): Plant[] {
  const r = rng(2024);
  const out: Plant[] = [];
  const tooClose = (x: number, z: number, d: number) => out.some((p) => p.kind !== 3 && Math.abs(p.x - x) < d && Math.abs(p.z - z) < d && Math.hypot(p.x - x, p.z - z) < d);
  const push = (x: number, z: number, kind: Kind, solid = true) => out.push({ x, z, kind, scale: 0.8 + r() * 0.5, rot: r() * Math.PI * 2, tint: 0.82 + r() * 0.3, solid });
  const onPitch = (x: number, z: number) => {
    const g = greenAt(x, z);
    return !!g && (g.kind === "pitch" || g.kind === "park" || g.kind === "pool" || g.kind === "sports");
  };
  const nearEntrance = (x: number, z: number) => {
    for (const e of ENTRANCES.values()) if (Math.hypot(e.pos[0] + e.normal[0] * 5 - x, e.pos[1] + e.normal[1] * 5 - z) < 8) return true;
    return false;
  };

  // 1. avenue trees along campus roads
  for (const road of CAMPUS_ROADS) {
    if (road.kind === "footway" || road.kind === "path") continue;
    samplePolyline(road.pts, 15, 6).forEach((s, i) => {
      const side = i % 2 ? 1 : -1;
      const off = road.width / 2 + 3.2 + r() * 1.5;
      const x = s.p[0] + s.dir[1] * off * side,
        z = s.p[1] - s.dir[0] * off * side;
      if (blocked(x, z, { building: 4, road: 2 }) || onPitch(x, z) || nearEntrance(x, z) || tooClose(x, z, 7)) return;
      const k = r();
      push(x, z, k < 0.54 ? 0 : k < 0.92 ? 1 : 5);
    });
  }
  // 2. the wood around the old quadrangle
  for (const g of GREENS.filter((g) => g.kind === "wood")) {
    const n = Math.floor(((g.box.maxX - g.box.minX) * (g.box.maxZ - g.box.minZ)) / 70);
    for (let i = 0; i < n; i++) {
      const x = g.box.minX + r() * (g.box.maxX - g.box.minX),
        z = g.box.minZ + r() * (g.box.maxZ - g.box.minZ);
      if (!pointInPoly(x, z, g.pts) || blocked(x, z, { building: 5, road: 2.5 }) || onPitch(x, z) || nearEntrance(x, z) || tooClose(x, z, 6)) continue;
      push(x, z, r() < 0.5 ? 0 : r() < 0.7 ? 1 : 2);
    }
  }
  // 3. palms and trees on the lake banks
  for (const w of WATER.filter((w) => w.campus)) {
    const ring = offsetPoly(w.pts, 3.5);
    samplePolyline([...ring, ring[0]], 11, r() * 5).forEach((s) => {
      const x = s.p[0] + (r() - 0.5) * 2,
        z = s.p[1] + (r() - 0.5) * 2;
      if (blocked(x, z, { building: 3, road: 1.5, water: 1 }) || tooClose(x, z, 5)) return;
      push(x, z, r() < 0.6 ? 2 : 1);
    });
  }
  // 3b. a handful of great banyans on the open lawns
  for (let i = 0; i < 900 && out.filter((p) => p.kind === 6).length < 9; i++) {
    const x = WORLD.minX + r() * (WORLD.maxX - WORLD.minX),
      z = WORLD.minZ + r() * (WORLD.maxZ - WORLD.minZ);
    if (!inCampus(x, z) || blocked(x, z, { building: 13, road: 9, water: 8 }) || onPitch(x, z) || nearEntrance(x, z) || tooClose(x, z, 22)) continue;
    push(x, z, 6);
  }
  // 4. scattered trees on open ground
  for (let i = 0; i < 9000; i++) {
    const x = WORLD.minX + r() * (WORLD.maxX - WORLD.minX),
      z = WORLD.minZ + r() * (WORLD.maxZ - WORLD.minZ);
    if (!inCampus(x, z) || blocked(x, z, { building: 5, road: 3 }) || onPitch(x, z) || nearEntrance(x, z) || tooClose(x, z, 6.8)) continue;
    const k = r();
    push(x, z, k < 0.4 ? 0 : k < 0.72 ? 1 : k < 0.94 ? 2 : 5);
  }
  // 1b. clipped hedges along the principal roads (see references/campus-roads)
  for (const road of CAMPUS_ROADS) {
    if (road.kind !== "residential") continue;
    samplePolyline(road.pts, 2.6, 1).forEach((s2, i) => {
      if (r() > 0.42) return;
      const side = i % 2 ? 1 : -1;
      const off = road.width / 2 + 0.9;
      const x = s2.p[0] + s2.dir[1] * off * side,
        z = s2.p[1] - s2.dir[0] * off * side;
      if (blocked(x, z, { building: 1.5, road: 0.5 }) || onPitch(x, z) || nearEntrance(x, z)) return;
      push(x, z, 3, false);
    });
  }
  // 1c. the row of Ashoka trees along the Oval side of Madhusudan Bhavan
  const mb = buildingByName("Madhusudan Bhavan");
  if (mb) {
    for (let x = mb.box.minX + 3; x < mb.box.maxX - 2; x += 3.1) {
      if (Math.abs(x - mb.center[0]) < 9) continue; // keep the gatehouse clear
      const z = mb.box.minZ - 4.2;
      if (!blocked(x, z, { building: 1, road: -100 })) push(x, z, 4, false);
    }
  }
  // 5. foundation shrubs around buildings
  for (const b of BUILDINGS) {
    if (b.meta.custom) continue;
    const ring = offsetPoly(b.pts, 1.6);
    samplePolyline([...ring, ring[0]], 4.5, 2).forEach((s) => {
      if (r() > 0.45) return;
      const [x, z] = s.p;
      if (blocked(x, z, { building: 1, road: 0.8 }) || nearEntrance(x, z)) return;
      push(x, z, 3, false);
    });
  }
  return out;
}

/** Backdrop planting outside the wall: the Botanic Garden to the west and street trees. No collision. */
function plantContext(): Plant[] {
  const r = rng(99);
  const out: Plant[] = [];
  const garden = GREENS.find((g) => !g.campus && g.kind === "park" && g.pts.length > 10);
  const inRiver = (x: number, z: number) => RIVER.some((p) => pointInPoly(x, z, p));
  for (let i = 0; i < 4600; i++) {
    const x = WORLD.minX - 60 + r() * (WORLD.maxX - WORLD.minX + 120),
      z = WORLD.minZ - 60 + r() * (WORLD.maxZ - WORLD.minZ + 120);
    if (inCampus(x, z) || inRiver(x, z)) continue;
    const inGarden = !!garden && pointInPoly(x, z, garden.pts);
    if (!inGarden && r() > 0.22) continue;
    if (FILL_HOUSES.some((h) => Math.abs(h.cx - x) < h.r + 2 && Math.abs(h.cz - z) < h.r + 2)) continue;
    if (CONTEXT_BUILDINGS.some((b) => x > b.box.minX - 3 && x < b.box.maxX + 3 && z > b.box.minZ - 3 && z < b.box.maxZ + 3)) continue;
    if (WATER.some((w) => pointInPoly(x, z, w.pts))) continue;
    if (ROADS.some((rd) => !rd.campus && Math.abs(rd.pts[0][0] - x) < 400 && distToPolyline(x, z, rd.pts) < rd.width / 2 + 2)) continue;
    const k = r();
    out.push({ x, z, kind: k < 0.45 ? 0 : k < 0.8 ? 1 : 2, scale: 0.85 + r() * 0.6, rot: r() * 6.28, tint: 0.8 + r() * 0.3, solid: false });
  }
  return out;
}

const CELL = 300;

function useTreeMaterial() {
  return useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = windUniforms.uTime;
      shader.uniforms.uWind = windUniforms.uWind;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uWind;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float swayAmt = max(0.0, position.y - 2.0) * 0.014 * uWind;
            vec3 ip = instanceMatrix[3].xyz;
            transformed.x += sin(uTime * 1.3 + ip.x * 0.31 + position.y * 0.4) * swayAmt;
            transformed.z += cos(uTime * 1.05 + ip.z * 0.27 + position.x * 0.3) * swayAmt;
          #endif
          vLeaf = (modelMatrix * vec4(position, 1.0)).xyz;
          #ifdef USE_INSTANCING
            vLeaf += instanceMatrix[3].xyz;
          #endif`,
        );
      // Break the flat canopy colour into clumps of lighter and darker leaves.
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLeaf;");
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vLeaf;
          float leafHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float leafNoise(vec3 x) {
            vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(leafHash(i), leafHash(i + vec3(1,0,0)), f.x), mix(leafHash(i + vec3(0,1,0)), leafHash(i + vec3(1,1,0)), f.x), f.y),
                       mix(mix(leafHash(i + vec3(0,0,1)), leafHash(i + vec3(1,0,1)), f.x), mix(leafHash(i + vec3(0,1,1)), leafHash(i + vec3(1,1,1)), f.x), f.y), f.z);
          }`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          float lf = leafNoise(vLeaf * 2.6) * 0.6 + leafNoise(vLeaf * 7.5) * 0.4;
          diffuseColor.rgb *= 0.68 + lf * 0.62;`,
        );
    };
    return mat;
  }, []);
}

interface Cell {
  key: string;
  cx: number;
  cz: number;
  kind: Kind;
  plants: Plant[];
}

function CellMesh({ cell, hi, lo, mat }: { cell: Cell; hi: THREE.BufferGeometry; lo: THREE.BufferGeometry; mat: THREE.Material }) {
  const hiRef = useRef<THREE.InstancedMesh>(null);
  const loRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    for (const ref of [hiRef.current, loRef.current]) {
      if (!ref) continue;
      cell.plants.forEach((p, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot);
        m.compose(new THREE.Vector3(p.x, 0, p.z), q, new THREE.Vector3(p.scale, p.scale * (0.9 + (p.tint - 0.8) * 0.5), p.scale));
        ref.setMatrixAt(i, m);
        ref.setColorAt(i, c.setRGB(p.tint, p.tint * (0.94 + (p.rot % 1) * 0.1), p.tint * 0.9));
      });
      ref.instanceMatrix.needsUpdate = true;
      if (ref.instanceColor) ref.instanceColor.needsUpdate = true;
      ref.computeBoundingSphere();
    }
  }, [cell]);
  // distance LOD: swap whole cells between detailed and low-poly instanced meshes
  const acc = useRef(Math.random());
  useFrame((_, dt) => {
    acc.current += dt;
    if (acc.current < 0.4) return;
    acc.current = 0;
    const tier = useGame.getState().tier;
    const d = Math.hypot(runtime.player.x - cell.cx, runtime.player.z - cell.cz);
    const lodDist = tier === "low" ? 190 : tier === "medium" ? 330 : 480;
    const far = d > lodDist;
    const hidden = cell.kind === 3 && d > (tier === "low" ? 260 : 520);
    if (hiRef.current) hiRef.current.visible = !far && !hidden;
    if (loRef.current) loRef.current.visible = far && !hidden;
  });
  const n = cell.plants.length;
  return (
    <>
      <instancedMesh ref={hiRef} args={[hi, mat, n]} castShadow receiveShadow />
      <instancedMesh ref={loRef} args={[lo, mat, n]} visible={false} />
    </>
  );
}

export function Vegetation() {
  const mat = useTreeMaterial();
  const { cells, hi, lo, solids } = useMemo(() => {
    const campus = plantCampus();
    const all = [...campus, ...plantContext()];
    const map = new Map<string, Cell>();
    for (const p of all) {
      const ix = Math.floor(p.x / CELL),
        iz = Math.floor(p.z / CELL);
      const key = `${ix}:${iz}:${p.kind}`;
      if (!map.has(key)) map.set(key, { key, cx: (ix + 0.5) * CELL, cz: (iz + 0.5) * CELL, kind: p.kind, plants: [] });
      map.get(key)!.plants.push(p);
    }
    return { cells: [...map.values()], hi: makeGeometries(false), lo: makeGeometries(true), solids: campus.filter((p) => p.solid) };
  }, []);

  useFrame((_, dt) => {
    windUniforms.uTime.value += dt;
  });

  return (
    <group>
      {cells.map((c) => (
        <CellMesh key={c.key} cell={c} hi={hi[c.kind]} lo={lo[c.kind]} mat={mat} />
      ))}
      <RigidBody type="fixed" colliders={false}>
        {solids.map((p, i) => (
          <CylinderCollider key={i} args={[2.5, (p.kind === 6 ? 1.3 : p.kind === 0 ? 0.5 : 0.28) * p.scale]} position={[p.x, 2.5, p.z]} />
        ))}
        {/* canopies are solid too, so a broom cannot fly straight through a tree */}
        {solids.map((p, i) =>
          p.kind === 2 ? (
            <BallCollider key={"c" + i} args={[1.6 * p.scale]} position={[p.x, 10.6 * p.scale, p.z]} />
          ) : (
            <BallCollider key={"c" + i} args={[(p.kind === 6 ? 7.5 : p.kind === 0 ? 4.6 : p.kind === 5 ? 3.6 : 2.3) * p.scale]} position={[p.x, (p.kind === 6 ? 10 : p.kind === 0 ? 8.6 : p.kind === 5 ? 6.2 : 5.1) * p.scale, p.z]} />
          ),
        )}
      </RigidBody>
    </group>
  );
}
