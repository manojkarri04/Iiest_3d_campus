"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { GeoBuilder } from "@/lib/geoBuilder";
import { noiseTexture, textTexture } from "@/lib/textures";
import { ENTRANCES } from "@/lib/placement";
import { registerInteractable } from "@/state/runtime";
import { InteriorId, useGame } from "@/state/useGame";

type Mat = "floor" | "wall" | "ceiling" | "wood" | "board" | "metal" | "window" | "light" | "books" | "screen" | "red";
interface Block {
  p: [number, number, number]; // centre
  s: [number, number, number]; // size
  m: Mat;
  solid?: boolean;
}

/** Where each interior lives. They sit far outside the campus so they never intersect it. */
export const INTERIORS: Record<InteriorId, { origin: [number, number, number]; spawn: [number, number, number]; yaw: number; building: string; title: string }> = {
  main: { origin: [3000, 0, 0], spawn: [2.2, 0, 0], yaw: Math.PI / 2, building: "Main Academic Building", title: "Main Academic Building" },
  library: { origin: [3000, 0, 400], spawn: [2.2, 0, 0], yaw: Math.PI / 2, building: "Ramanujan Central Library", title: "Ramanujan Central Library" },
};

function useMaterials() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#3b2a1c";
    ctx.fillRect(0, 0, 256, 128);
    const cols = ["#8c2f2f", "#2f4f7c", "#3f6b46", "#c9b26b", "#5a3d6e", "#d9d0bd", "#7a4a2a", "#284b52"];
    for (let row = 0; row < 3; row++) {
      let x = 2;
      while (x < 254) {
        const w = 5 + Math.floor(Math.abs(Math.sin(x * 12.9 + row * 7.3)) * 9);
        ctx.fillStyle = cols[Math.floor(Math.abs(Math.sin(x * 3.1 + row * 1.7)) * cols.length) % cols.length];
        ctx.fillRect(x, row * 42 + 6, w, 32);
        x += w + 1;
      }
    }
    const books = new THREE.CanvasTexture(c);
    books.wrapS = books.wrapT = THREE.RepeatWrapping;
    books.colorSpace = THREE.SRGBColorSpace;
    const mats: Record<Mat, THREE.Material> = {
      floor: new THREE.MeshStandardMaterial({ map: noiseTexture("terrazzo", "#9a938a", 34, 256, ["#7e776f", "#b3aca2", "#6b2f2a"]), roughness: 0.55 }),
      wall: new THREE.MeshStandardMaterial({ map: noiseTexture("inwall", "#e4d9bb", 10, 256, ["#d8cdae", "#ece2c8"]), roughness: 0.95 }),
      ceiling: new THREE.MeshStandardMaterial({ color: "#f1ede2", roughness: 1 }),
      wood: new THREE.MeshStandardMaterial({ map: noiseTexture("inwood", "#7a5536", 18, 256, ["#6a4628", "#8a6342"]), roughness: 0.75 }),
      board: new THREE.MeshStandardMaterial({ color: "#1f3a2c", roughness: 0.9 }),
      metal: new THREE.MeshStandardMaterial({ color: "#7c8389", roughness: 0.45, metalness: 0.6 }),
      window: new THREE.MeshStandardMaterial({ color: "#dfeeff", emissive: "#cfe6ff", emissiveIntensity: 1.6, roughness: 0.2 }),
      light: new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#fff3dc", emissiveIntensity: 2.2 }),
      books: new THREE.MeshStandardMaterial({ map: books, roughness: 0.85 }),
      screen: new THREE.MeshStandardMaterial({ color: "#10151c", emissive: "#3f78c9", emissiveIntensity: 0.9, roughness: 0.3 }),
      red: new THREE.MeshStandardMaterial({ color: "#8a3528", roughness: 0.85 }),
    };
    return mats;
  }, []);
}

/** Declarative box-built set: merged into one mesh per material, with a cuboid collider per solid block. */
function Blocks({ blocks }: { blocks: Block[] }) {
  const mats = useMaterials();
  const geos = useMemo(() => {
    const by = new Map<Mat, GeoBuilder>();
    for (const b of blocks) {
      if (!by.has(b.m)) by.set(b.m, new GeoBuilder());
      by.get(b.m)!.box(b.p[0], b.p[1], b.p[2], b.s[0], b.s[1], b.s[2], 0, b.m === "books" ? 1.6 : b.m === "window" || b.m === "light" || b.m === "screen" ? 0 : 2.5);
    }
    return [...by.entries()].map(([m, g]) => ({ m, geo: g.build() }));
  }, [blocks]);
  return (
    <>
      {geos.map(({ m, geo }) => (
        <mesh key={m} geometry={geo} material={mats[m]} />
      ))}
      <RigidBody type="fixed" colliders={false}>
        {blocks.map((b, i) => (b.solid === false ? null : <CuboidCollider key={i} args={[b.s[0] / 2, b.s[1] / 2, b.s[2] / 2]} position={b.p} />))}
      </RigidBody>
    </>
  );
}

// ── layout helpers ──────────────────────────────────────────────────────────
const T = 0.25; // wall thickness
/** Wall along X at depth z, between x0..x1, with door gaps centred at `doors` (each `dw` wide, 2.3 high). */
function wallX(x0: number, x1: number, z: number, y0: number, h: number, doors: number[] = [], dw = 1.7): Block[] {
  const out: Block[] = [];
  let x = x0;
  for (const d of [...doors].sort((a, b) => a - b)) {
    if (d - dw / 2 > x) out.push({ p: [(x + d - dw / 2) / 2, y0 + h / 2, z], s: [d - dw / 2 - x, h, T], m: "wall" });
    out.push({ p: [d, y0 + (h + 2.3) / 2, z], s: [dw, h - 2.3, T], m: "wall" });
    // door frame
    out.push({ p: [d - dw / 2, y0 + 1.15, z], s: [0.1, 2.3, T + 0.08], m: "wood", solid: false }, { p: [d + dw / 2, y0 + 1.15, z], s: [0.1, 2.3, T + 0.08], m: "wood", solid: false });
    x = d + dw / 2;
  }
  if (x1 > x) out.push({ p: [(x + x1) / 2, y0 + h / 2, z], s: [x1 - x, h, T], m: "wall" });
  return out;
}
function wallZ(z0: number, z1: number, x: number, y0: number, h: number, gap?: [number, number]): Block[] {
  if (!gap) return [{ p: [x, y0 + h / 2, (z0 + z1) / 2], s: [T, h, z1 - z0], m: "wall" }];
  const out: Block[] = [];
  if (gap[0] > z0) out.push({ p: [x, y0 + h / 2, (z0 + gap[0]) / 2], s: [T, h, gap[0] - z0], m: "wall" });
  if (z1 > gap[1]) out.push({ p: [x, y0 + h / 2, (gap[1] + z1) / 2], s: [T, h, z1 - gap[1]], m: "wall" });
  out.push({ p: [x, y0 + (h + 2.6) / 2, (gap[0] + gap[1]) / 2], s: [T, h - 2.6, gap[1] - gap[0]], m: "wall" });
  return out;
}
function windowsX(x0: number, x1: number, z: number, y: number, every = 3.5): Block[] {
  const out: Block[] = [];
  for (let x = x0 + every / 2; x < x1; x += every) {
    out.push({ p: [x, y, z], s: [1.6, 1.9, 0.02], m: "window", solid: false });
    out.push({ p: [x, y, z], s: [0.06, 1.9, 0.05], m: "wood", solid: false }, { p: [x, y, z], s: [1.6, 0.06, 0.05], m: "wood", solid: false });
  }
  return out;
}
function lights(x0: number, x1: number, z: number, y: number, every = 5): Block[] {
  const out: Block[] = [];
  for (let x = x0 + every / 2; x < x1; x += every) out.push({ p: [x, y, z], s: [1.4, 0.06, 0.3], m: "light", solid: false });
  return out;
}
function desk(x: number, y: number, z: number, w = 2.2): Block[] {
  return [
    { p: [x, y + 0.72, z], s: [0.5, 0.06, w], m: "wood", solid: false },
    { p: [x, y + 0.37, z], s: [0.42, 0.74, w - 0.1], m: "wood" },
    { p: [x - 0.62, y + 0.42, z], s: [0.34, 0.06, w], m: "wood", solid: false },
    { p: [x - 0.62, y + 0.21, z - w / 2 + 0.1], s: [0.3, 0.42, 0.06], m: "metal", solid: false },
    { p: [x - 0.62, y + 0.21, z + w / 2 - 0.1], s: [0.3, 0.42, 0.06], m: "metal", solid: false },
  ];
}

const FLOOR_H = 4.5; // floor-to-floor
const CEIL = 4.2;

function mainBlocks(): Block[] {
  const b: Block[] = [];
  // ground floor slab and first-floor slab (which is the ground-floor ceiling)
  b.push({ p: [27, -0.25, -4], s: [58, 0.5, 20], m: "floor" });
  b.push({ p: [22.5, CEIL + 0.15, -5], s: [45.5, 0.3, 14.5], m: "ceiling" });
  b.push({ p: [22.5, FLOOR_H - 0.02, -5], s: [45.5, 0.05, 14.5], m: "floor", solid: false });
  b.push({ p: [27, FLOOR_H + CEIL + 0.15, -4], s: [58, 0.3, 20], m: "ceiling" });
  for (const y0 of [0, FLOOR_H]) {
    b.push(...wallX(0, 54, 2, y0, CEIL)); // south wall
    b.push(...wallX(0, 45, -12, y0, CEIL)); // north wall
    b.push(...wallZ(-12, 2, 0, y0, CEIL)); // west wall
    b.push(...windowsX(1, 44, 1.865, y0 + 2.1));
    b.push(...lights(1, 44, 0, y0 + CEIL - 0.04));
  }
  // ── ground floor: corridor + three rooms ──
  b.push(...wallX(0, 45, -2, 0, CEIL, [7, 21, 36]));
  b.push(...wallZ(-12, -2, 14, 0, CEIL), ...wallZ(-12, -2, 28, 0, CEIL));
  b.push(...wallZ(-12, 2, 45, 0, CEIL, [-2, 2])); // opening to stair lobby
  b.push(...windowsX(1, 44, -11.865, 2.1));
  // corridor dressing: dado band, notice boards, benches
  b.push({ p: [22.5, 1.0, 1.84], s: [44.5, 0.1, 0.05], m: "red", solid: false });
  for (const x of [11, 25, 40]) b.push({ p: [x, 1.6, -1.84], s: [2.4, 1.2, 0.06], m: "board", solid: false }, { p: [x, 1.6, -1.82], s: [2.6, 1.4, 0.04], m: "wood", solid: false });
  for (const x of [16, 31]) b.push({ p: [x, 0.25, 1.5], s: [2, 0.5, 0.45], m: "wood" });
  // Room 1: classroom
  b.push({ p: [0.2, 1.9, -7], s: [0.08, 1.4, 5], m: "board", solid: false }, { p: [0.16, 1.9, -7], s: [0.06, 1.6, 5.2], m: "wood", solid: false });
  b.push({ p: [1.5, 0.1, -7], s: [2.6, 0.2, 7], m: "wood" }, { p: [2.2, 0.6, -5], s: [0.8, 0.8, 1.6], m: "wood" });
  for (let r = 0; r < 5; r++) for (const z of [-4.6, -7.2, -9.8]) b.push(...desk(5 + r * 1.75, 0, z));
  b.push(...lights(1, 13, -7, CEIL - 0.04, 4));
  // Room 2: laboratory benches with apparatus
  for (const z of [-4.5, -7.5, -10.3])
    for (const x of [17.5, 23]) {
      b.push({ p: [x, 0.45, z], s: [4.2, 0.9, 1.1], m: "wood" }, { p: [x, 0.93, z], s: [4.3, 0.06, 1.2], m: "ceiling", solid: false });
      for (let k = -1; k <= 1; k++) b.push({ p: [x + k * 1.3, 1.12, z], s: [0.5, 0.32, 0.4], m: k ? "metal" : "red", solid: false });
    }
  b.push({ p: [27.6, 1.1, -7], s: [0.5, 2.2, 6], m: "metal" });
  b.push(...lights(15, 27, -7, CEIL - 0.04, 4));
  // Room 3: computer lab
  for (const z of [-4.2, -6.6, -9, -11.2])
    for (let x = 30; x < 44; x += 2) {
      b.push({ p: [x, 0.74, z], s: [1.7, 0.06, 0.8], m: "wood", solid: false }, { p: [x, 0.37, z], s: [1.6, 0.74, 0.7], m: "wood" });
      b.push({ p: [x, 1.06, z - 0.15], s: [0.62, 0.42, 0.05], m: "screen", solid: false }, { p: [x, 0.82, z - 0.15], s: [0.08, 0.14, 0.08], m: "metal", solid: false });
    }
  b.push(...lights(29, 44, -7, CEIL - 0.04, 4));

  // ── stair hall (dog-leg stair) ──
  b.push(...wallZ(-4, 2, 54, 0, FLOOR_H + CEIL), ...wallX(45, 54, -4, 0, FLOOR_H + CEIL));
  b.push({ p: [49.5, CEIL + FLOOR_H / 2, 2], s: [9, 0.01, T], m: "wall", solid: false });
  const STEPS = 12;
  const rise = FLOOR_H / 2 / STEPS,
    run = 5 / STEPS;
  for (let i = 0; i < STEPS; i++) {
    // flight 1 climbs east along the south wall; flight 2 returns west above the lobby
    b.push({ p: [46.5 + run * (i + 0.5), (rise * (i + 1)) / 2, 1], s: [run, rise * (i + 1), 1.9], m: "floor", solid: false });
    b.push({ p: [51.5 - run * (i + 0.5), FLOOR_H / 2 + rise * (i + 0.5), -3], s: [run, rise, 1.9], m: "floor", solid: false });
  }
  b.push({ p: [52.75, FLOOR_H / 2 - 0.1, -1], s: [2.5, 0.2, 6], m: "floor" }); // half landing
  b.push({ p: [45.75, FLOOR_H - 0.1, -3], s: [1.5, 0.2, 2], m: "floor" }); // top landing
  b.push({ p: [49, 1.2, -0.02], s: [5, 2.4, 0.12], m: "wall" }); // spine wall between flights (lower)
  b.push({ p: [49, FLOOR_H / 2 + 1.6, -1.98], s: [5, 3.2, 0.12], m: "wall" });
  b.push({ p: [49, FLOOR_H / 2 + 0.6, -0.02], s: [5, 1.2, 0.08], m: "metal" }); // balustrade
  b.push(...lights(46, 54, -1, FLOOR_H + CEIL - 0.04, 4));
  b.push({ p: [53.8, 5.6, -1], s: [0.06, 2.4, 2.2], m: "window", solid: false });

  // ── first floor: drawing hall ──
  b.push(...wallZ(-12, 2, 45, FLOOR_H, CEIL, [-4, -2]));
  b.push({ p: [46.5, FLOOR_H + 0.55, -1.98], s: [0.1, 1.1, 0.1], m: "metal", solid: false });
  b.push(...windowsX(1, 44, -11.865, FLOOR_H + 2.1));
  for (let r = 0; r < 7; r++)
    for (const z of [-9.6, -6.6, -3.6]) {
      const x = 5 + r * 5.4;
      b.push({ p: [x, FLOOR_H + 0.5, z], s: [1.4, 1.0, 0.9], m: "metal" }, { p: [x, FLOOR_H + 1.06, z], s: [1.9, 0.06, 1.3], m: "wood", solid: false }, { p: [x, FLOOR_H + 1.1, z], s: [1.5, 0.01, 1.0], m: "ceiling", solid: false });
    }
  b.push({ p: [0.2, FLOOR_H + 1.9, -5], s: [0.08, 1.4, 6], m: "board", solid: false });
  b.push(...lights(1, 44, -7, FLOOR_H + CEIL - 0.04, 4));
  return b;
}

function libraryBlocks(): Block[] {
  const b: Block[] = [];
  const H = 5.2;
  b.push({ p: [16, -0.25, 0], s: [34, 0.5, 22], m: "floor" }, { p: [16, H + 0.15, 0], s: [34, 0.3, 22], m: "ceiling" });
  b.push(...wallX(0, 32, -10, 0, H), ...wallX(0, 32, 10, 0, H), ...wallZ(-10, 10, 0, 0, H), ...wallZ(-10, 10, 32, 0, H));
  b.push(...windowsX(1, 31, -9.85, 2.6, 4), ...windowsX(1, 31, 9.85, 2.6, 4));
  for (const z of [-5, 0, 5]) b.push(...lights(2, 31, z, H - 0.04, 5));
  // issue desk
  b.push({ p: [5, 0.55, 5.5], s: [1, 1.1, 5], m: "wood" }, { p: [5, 1.13, 5.5], s: [1.2, 0.06, 5.2], m: "red", solid: false });
  // reading tables
  for (const x of [5, 9.5])
    for (const z of [-6.5, -2.5]) {
      b.push({ p: [x, 0.74, z], s: [3.2, 0.08, 1.4], m: "wood", solid: false }, { p: [x, 0.37, z], s: [2.9, 0.74, 1.0], m: "wood" });
      for (const s of [-1, 1]) for (const k of [-1, 0, 1]) b.push({ p: [x + k * 1.0, 0.24, z + s * 1.15], s: [0.42, 0.48, 0.42], m: "metal", solid: false });
      b.push({ p: [x, 0.84, z], s: [0.5, 0.12, 0.34], m: "books", solid: false });
    }
  // stacks
  for (let x = 15; x <= 30; x += 2.6)
    for (const z of [-5.2, 4.8]) {
      b.push({ p: [x, 1.25, z], s: [0.7, 2.5, 7.6], m: "books" });
      b.push({ p: [x, 2.54, z], s: [0.8, 0.08, 7.8], m: "wood", solid: false }, { p: [x, 0.05, z], s: [0.8, 0.1, 7.8], m: "wood", solid: false });
    }
  // card catalogue and a globe-ish plinth
  b.push({ p: [12.4, 0.7, 8.9], s: [3, 1.4, 0.7], m: "wood" });
  return b;
}

function Sign({ text, position, rotationY = 0, w = 3 }: { text: string; position: [number, number, number]; rotationY?: number; w?: number }) {
  const tex = useMemo(() => textTexture(text, { w: 512, h: 96, font: 40 }), [text]);
  return (
    <mesh position={position} rotation={[0, rotationY, 0]}>
      <planeGeometry args={[w, (w * 96) / 512]} />
      <meshBasicMaterial map={tex} />
    </mesh>
  );
}

function Interior({ id }: { id: InteriorId }) {
  const def = INTERIORS[id];
  const blocks = useMemo(() => (id === "main" ? mainBlocks() : libraryBlocks()), [id]);
  const ramps = id === "main";
  const angle = Math.atan2(FLOOR_H / 2, 5);
  const len = Math.hypot(FLOOR_H / 2, 5);

  useEffect(() => {
    const [ox, oy, oz] = def.origin;
    const e = ENTRANCES.get(def.building);
    return registerInteractable({
      id: `exit-${id}`,
      x: ox + 0.8,
      y: oy,
      z: oz,
      radius: 2.4,
      space: id,
      label: "Exit to campus",
      action: () => {
        const s = useGame.getState();
        if (e) s.travelTo(e.pos[0] + e.normal[0] * 3, 0.6, e.pos[1] + e.normal[1] * 3, Math.atan2(e.normal[0], e.normal[1]), null);
        else s.travelTo(0, 1, 0, 0, null);
      },
    });
  }, [def, id]);

  return (
    <group position={def.origin}>
      <Blocks blocks={blocks} />
      {/* exit door */}
      <mesh position={[0.15, 1.3, 0]}>
        <boxGeometry args={[0.1, 2.6, 2]} />
        <meshStandardMaterial color="#4a3120" roughness={0.7} />
      </mesh>
      <Sign text="EXIT  ›  CAMPUS" position={[0.14, 3.1, 0]} rotationY={Math.PI / 2} w={2} />
      {id === "main" ? (
        <>
          <Sign text="ROOM 101 · LECTURE ROOM" position={[7, 2.75, -1.86]} />
          <Sign text="ROOM 102 · LABORATORY" position={[21, 2.75, -1.86]} />
          <Sign text="ROOM 103 · COMPUTER LAB" position={[36, 2.75, -1.86]} />
          <Sign text="↑ FIRST FLOOR · DRAWING HALL" position={[49, 3.3, 1.86]} rotationY={Math.PI} />
          <Sign text="DRAWING HALL" position={[30, FLOOR_H + 3.3, 1.86]} rotationY={Math.PI} />
          <Sign text="Representative interior — not a survey of the real floor plan" position={[3.6, 3.1, 1.86]} rotationY={Math.PI} w={4.6} />
        </>
      ) : (
        <>
          <Sign text="RAMANUJAN CENTRAL LIBRARY" position={[16, 4.2, -9.86]} w={6} />
          <Sign text="ISSUE / RETURN" position={[5.62, 1.6, 5.5]} rotationY={Math.PI / 2} w={2.4} />
          <Sign text="SILENCE PLEASE" position={[31.86, 3.6, 0]} rotationY={-Math.PI / 2} />
        </>
      )}
      <pointLight position={[8, 3.4, 0]} intensity={30} distance={26} color="#fff0d8" />
      <pointLight position={[26, 3.4, 0]} intensity={30} distance={26} color="#fff0d8" />
      {ramps && (
        <>
          <pointLight position={[42, 3.4, -4]} intensity={30} distance={26} color="#fff0d8" />
          <pointLight position={[24, FLOOR_H + 3.4, -5]} intensity={50} distance={40} color="#fff0d8" />
          {/* walkable ramps under the visible steps */}
          <RigidBody type="fixed" colliders={false}>
            <CuboidCollider args={[len / 2, 0.1, 0.95]} position={[49, FLOOR_H / 4 - 0.06, 1]} rotation={[0, 0, angle]} />
            <CuboidCollider args={[len / 2, 0.1, 0.95]} position={[49, (FLOOR_H * 3) / 4 - 0.06, -3]} rotation={[0, 0, -angle]} />
          </RigidBody>
        </>
      )}
    </group>
  );
}

/** Interiors are mounted lazily, the first time the player walks in, then kept. */
export function Interiors() {
  const inside = useGame((s) => s.inside);
  const fade = useGame((s) => s.fade);
  const visited = useRef<Set<InteriorId>>(new Set());
  const [, force] = useState(0);
  useEffect(() => {
    if (inside && !visited.current.has(inside)) {
      visited.current.add(inside);
      force((n) => n + 1);
    }
  }, [inside, fade]);
  return (
    <>
      {(Object.keys(INTERIORS) as InteriorId[]).map((id) => (inside === id || visited.current.has(id) ? <Interior key={id} id={id} /> : null))}
    </>
  );
}
