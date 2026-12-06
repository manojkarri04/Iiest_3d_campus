"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { buildingByName, landmarkById } from "@/data/landmarks";
import { GREENS } from "@/lib/campus";
import { GeoBuilder } from "@/lib/geoBuilder";
import { textTexture } from "@/lib/textures";
import { GATES } from "./Boundary";
import { M } from "./materials";

/**
 * Small structures modelled from the institute's own campus-page photographs
 * (references/second-gate-netaji-bhavan-pavilions). Positions:
 *   Second Gate          – OSM gate way (verified)
 *   Meditation Centre    – OSM footprint (verified)
 *   Netaji Bhavan        – Google Maps pin; footprint size and orientation ESTIMATED
 *   Amenities Centre     – Google Maps pin; footprint size and orientation ESTIMATED
 *   Oval pavilion        – no map source: placed on the Oval's north edge (APPROXIMATE)
 */
const CREAM = "#efe6cb";
const ORANGE = "#d2703a";

function useMats() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const x = c.getContext("2d")!;
    x.fillStyle = "#eceae2";
    x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 64; i += 8) {
      x.fillStyle = "rgba(0,0,0,0.16)";
      x.fillRect(i, 0, 2, 64);
      x.fillStyle = "rgba(255,255,255,0.5)";
      x.fillRect(i + 2, 0, 1, 64);
    }
    const ribs = new THREE.CanvasTexture(c);
    ribs.wrapS = ribs.wrapT = THREE.RepeatWrapping;
    ribs.colorSpace = THREE.SRGBColorSpace;
    return {
      cream: new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.95 }),
      orange: new THREE.MeshStandardMaterial({ color: ORANGE, roughness: 0.9 }),
      white: new THREE.MeshStandardMaterial({ color: "#f3f2ec", roughness: 0.9 }),
      ribbed: new THREE.MeshStandardMaterial({ map: ribs, roughness: 0.9 }),
      red: new THREE.MeshStandardMaterial({ color: "#b5403a", roughness: 0.85, side: THREE.DoubleSide }),
      lime: new THREE.MeshStandardMaterial({ color: "#9ad23c", roughness: 0.8, side: THREE.DoubleSide }),
      blue: new THREE.MeshStandardMaterial({ color: "#3d5f9e", roughness: 0.9 }),
      glass: new THREE.MeshStandardMaterial({ color: "#2b3236", roughness: 0.3 }),
    };
  }, []);
}
type Mats = ReturnType<typeof useMats>;

/** Second Gate: clusters of cream columns carrying stacked orange-edged slabs. */
function SecondGate({ mats }: { mats: Mats }) {
  const g = GATES.find((x) => x.id === "second-gate")!;
  const geo = useMemo(() => {
    const cream = new GeoBuilder();
    const orange = new GeoBuilder();
    const stack = (cx: number, cz: number, span: number, colH: number, slabs: [number, number][]) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cream.box(cx + (sx * span) / 2, colH / 2, cz + (sz * span) / 2, 0.42, colH, 0.42);
      for (const [y, size] of slabs) {
        cream.box(cx, y, cz, size, 0.22, size);
        orange.box(cx, y + 0.17, cz, size + 0.25, 0.12, size + 0.25);
      }
    };
    // tall central tower beside the roadway, lower pavilions either side
    stack(6, -1, 2.8, 6.4, [[3.3, 5.2], [4.9, 4.4], [6.5, 3.6]]);
    stack(-5.6, -0.5, 2.6, 3.9, [[3.0, 4.6], [4.0, 3.8]]);
    stack(11.4, -0.5, 2.6, 3.9, [[3.0, 4.6], [4.0, 3.8]]);
    cream.box(8.7, 3.0, -0.6, 3.2, 0.22, 2.2);
    orange.box(8.7, 3.17, -0.6, 3.4, 0.12, 2.4);
    // low walls with railings
    cream.box(-10.5, 0.5, 0, 6, 1, 0.3);
    cream.box(16.5, 0.5, 0, 6, 1, 0.3);
    return { cream: cream.build(), orange: orange.build() };
  }, []);
  return (
    <group position={[g.pos[0], 0, g.pos[1]]} rotation={[0, g.rot, 0]}>
      <mesh geometry={geo.cream} material={mats.cream} castShadow receiveShadow />
      <mesh geometry={geo.orange} material={mats.orange} castShadow />
    </group>
  );
}

function Block({ x, z, rot = 0, children, size, name, approx }: { x: number; z: number; rot?: number; children: React.ReactNode; size: [number, number, number]; name?: string; approx?: boolean }) {
  const tex = useMemo(() => (name ? textTexture(name.toUpperCase(), { w: 512, h: 112, sub: approx ? "position approximate" : undefined }) : null), [name, approx]);
  return (
    <group position={[x, 0, z]} rotation={[0, rot, 0]}>
      {children}
      {tex && (
        <group position={[size[0] / 2 + 2.5, 0, size[2] / 2 + 3]}>
          <mesh position={[0, 0.7, 0]} material={M.iron}>
            <boxGeometry args={[0.08, 1.4, 0.08]} />
          </mesh>
          {[1, -1].map((s) => (
            <mesh key={s} position={[0, 1.5, s * 0.03]} rotation={[0, s === 1 ? 0 : Math.PI, 0]}>
              <planeGeometry args={[2.8, 0.62]} />
              <meshStandardMaterial map={tex} roughness={0.8} />
            </mesh>
          ))}
        </group>
      )}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} position={[0, size[1] / 2, 0]} />
      </RigidBody>
    </group>
  );
}

/** Netaji Bhavan: two storeys of white ribbed wall in a cream frame; verandah with orange slab edges. */
function NetajiBhavan({ mats }: { mats: Mats }) {
  const lm = landmarkById("netaji-bhavan")!;
  const W = 15,
    D = 8,
    H = 7.4;
  const geo = useMemo(() => {
    const ribs = new GeoBuilder();
    const cream = new GeoBuilder();
    const orange = new GeoBuilder();
    const glass = new GeoBuilder();
    ribs.box(0, H / 2, 0, W, H, D, 0, 1.2);
    for (const y of [0.25, H / 2, H - 0.2]) cream.box(0, y, 0, W + 0.3, 0.5, D + 0.3);
    for (const sx of [-1, 1]) cream.box((sx * W) / 2, H / 2, 0, 0.5, H, D + 0.3);
    cream.box(0, H + 0.15, 0, W + 2.2, 0.3, D + 2.4); // deep roof overhang
    orange.box(0, H + 0.36, 0, W + 2.4, 0.12, D + 2.6);
    for (const y of [1.9, 5.5]) for (const x of [-4.5, 0, 4.5]) {
      cream.box(x, y, D / 2 + 0.08, 1.9, 1.8, 0.16);
      glass.box(x, y, D / 2 + 0.18, 1.55, 1.45, 0.08);
      cream.box(x, y, D / 2 + 0.24, 0.08, 1.45, 0.08);
      cream.box(x, y, D / 2 + 0.24, 1.55, 0.08, 0.08);
    }
    // Recessed entrance and a shallow orange-edged canopy make the main frontage legible.
    cream.box(-3.2, 1.45, D / 2 + 0.44, 3.7, 2.9, 0.9);
    glass.box(-3.2, 1.3, D / 2 + 0.92, 2.2, 2.4, 0.08);
    cream.box(-3.2, 1.3, D / 2 + 0.99, 0.08, 2.3, 0.08);
    orange.box(-3.2, 3.05, D / 2 + 0.44, 4.2, 0.14, 1.2);
    cream.box(-3.2, 0.12, D / 2 + 1.45, 4.4, 0.24, 1.8);
    // two-storey verandah on the east end
    const vx = W / 2 + 1.6;
    for (const sz of [-1, 0, 1]) cream.box(vx + 1.3, H / 2, sz * (D / 2 - 0.4), 0.42, H, 0.42);
    for (const y of [3.5, H - 0.1]) {
      cream.box(vx, y, 0, 3.4, 0.22, D);
      orange.box(vx, y + 0.17, 0, 3.6, 0.12, D + 0.2);
    }
    for (const y of [1.1, 4.8]) cream.box(vx, y, 0, 3.1, 0.12, D - 0.5);
    return { ribs: ribs.build(), cream: cream.build(), orange: orange.build(), glass: glass.build() };
  }, []);
  return (
    <Block x={lm.position[0]} z={lm.position[1]} size={[W, H, D]} name="Netaji Bhavan" approx>
      <mesh geometry={geo.ribs} material={mats.ribbed} castShadow receiveShadow />
      <mesh geometry={geo.cream} material={mats.cream} castShadow receiveShadow />
      <mesh geometry={geo.orange} material={mats.orange} castShadow />
      <mesh geometry={geo.glass} material={mats.glass} />
    </Block>
  );
}

/** Low perimeter walls around the pool, with a clear entrance on the first boundary edge. */
function PoolEnclosure({ mats }: { mats: Mats }) {
  const pool = GREENS.find((g) => g.kind === "pool");
  const built = useMemo(() => {
    if (!pool) return null;
    const wall = new GeoBuilder();
    const cap = new GeoBuilder();
    const segments: { x: number; z: number; len: number; rot: number }[] = [];
    const height = 1.25;
    for (let i = 0; i < pool.pts.length; i++) {
      const a = pool.pts[i];
      const b = pool.pts[(i + 1) % pool.pts.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const halfGate = Math.min(1.5 / len, 0.4);
      const ranges: [number, number][] = i === 0 ? [[0, 0.5 - halfGate], [0.5 + halfGate, 1]] : [[0, 1]];
      for (const [t0, t1] of ranges) {
        const x = a[0] + (b[0] - a[0]) * ((t0 + t1) / 2);
        const z = a[1] + (b[1] - a[1]) * ((t0 + t1) / 2);
        const segmentLength = len * (t1 - t0);
        const rot = -Math.atan2(dz, dx);
        wall.box(x, height / 2, z, segmentLength, height, 0.28, rot);
        cap.box(x, height + 0.04, z, segmentLength + 0.08, 0.08, 0.38, rot);
        segments.push({ x, z, len: segmentLength, rot });
      }
    }
    return { wall: wall.build(), cap: cap.build(), segments, height };
  }, [pool]);
  if (!built) return null;
  return (
    <group>
      <mesh geometry={built.wall} material={mats.white} castShadow receiveShadow />
      <mesh geometry={built.cap} material={mats.blue} castShadow />
      <RigidBody type="fixed" colliders={false}>
        {built.segments.map((s, i) => (
          <CuboidCollider key={i} args={[s.len / 2, built.height / 2, 0.14]} position={[s.x, built.height / 2, s.z]} rotation={[0, s.rot, 0]} />
        ))}
      </RigidBody>
    </group>
  );
}

/** Students' Amenities Centre: long single-storey white block with orange panels on a blue plinth. */
function AmenitiesCentre({ mats }: { mats: Mats }) {
  const lm = landmarkById("amenities-centre")!;
  const W = 24,
    D = 8,
    H = 3.6;
  const geo = useMemo(() => {
    const white = new GeoBuilder();
    const orange = new GeoBuilder();
    const blue = new GeoBuilder();
    const glass = new GeoBuilder();
    white.box(0, H / 2, 0, W, H, D);
    white.box(0, H + 0.12, 0, W + 1.2, 0.24, D + 1.2);
    blue.box(0, 0.22, 0, W + 0.1, 0.44, D + 0.1);
    for (let i = 0; i < 4; i++) {
      const x = -W / 2 + 2 + i * 6.6;
      orange.box(x, H / 2 + 0.2, D / 2 + 0.06, 2.6, H - 0.5, 0.14);
      glass.box(x + 3.3, H / 2 + 0.3, D / 2 + 0.03, 2.6, 1.4, 0.06);
    }
    orange.box(-W / 2 - 0.06, H / 2 + 0.2, 0, 0.14, H - 0.5, D - 1);
    return { white: white.build(), orange: orange.build(), blue: blue.build(), glass: glass.build() };
  }, []);
  return (
    <Block x={lm.position[0]} z={lm.position[1]} size={[W, H, D]} name="Students' Amenities Centre" approx>
      <mesh geometry={geo.white} material={mats.white} castShadow receiveShadow />
      <mesh geometry={geo.orange} material={mats.orange} castShadow />
      <mesh geometry={geo.blue} material={mats.blue} />
      <mesh geometry={geo.glass} material={mats.glass} />
    </Block>
  );
}

/** Oval pavilion: white stepped gallery with red risers and a lime-green wedge canopy. */
function OvalPavilion({ mats }: { mats: Mats }) {
  const lm = landmarkById("oval-pavilion")!;
  const STEPS = 6,
    RISE = 0.33,
    RUN = 0.95,
    W = 20;
  const geo = useMemo(() => {
    const white = new GeoBuilder();
    const red = new GeoBuilder();
    const lime = new GeoBuilder();
    for (let i = 0; i < STEPS; i++) {
      // seats face +z (the field); the back is the highest step
      white.box(0, (RISE * (i + 1)) / 2, -i * RUN, W, RISE * (i + 1), RUN);
      if (i < 2) red.box(0, RISE * i + RISE / 2, -i * RUN + RUN / 2 + 0.01, W, RISE, 0.02);
    }
    // green wedge box in the middle of the gallery
    const top = RISE * STEPS;
    const v = (x: number, y: number, z: number) => [x, y, z];
    const x0 = -2.6,
      x1 = 2.6,
      zf = -1.2,
      zb = -(STEPS - 1) * RUN - 0.6;
    lime.quad(v(x0, top + 3.4, zb), v(x1, top + 3.4, zb), v(x1, top + 1.5, zf), v(x0, top + 1.5, zf)); // sloping roof
    lime.quad(v(x0, 0.9, zb), v(x0, top + 3.4, zb), v(x0, top + 1.5, zf), v(x0, 0.9, zf));
    lime.quad(v(x1, 0.9, zb), v(x1, 0.9, zf), v(x1, top + 1.5, zf), v(x1, top + 3.4, zb));
    lime.quad(v(x0, 0.9, zb), v(x1, 0.9, zb), v(x1, top + 3.4, zb), v(x0, top + 3.4, zb));
    // white side ramps / handrails
    for (const s of [-1, 1]) white.box(s * (W / 2 + 0.15), top / 2, -((STEPS - 1) * RUN) / 2, 0.3, top + 0.9, STEPS * RUN);
    return { white: white.build(), red: red.build(), lime: lime.build() };
  }, []);
  return (
    <group position={[lm.position[0], 0, lm.position[1]]}>
      <mesh geometry={geo.white} material={mats.white} castShadow receiveShadow />
      <mesh geometry={geo.red} material={mats.red} />
      <mesh geometry={geo.lime} material={mats.lime} castShadow />
      <RigidBody type="fixed" colliders={false}>
        {/* one ramp under the visible steps: the character controller climbs it reliably,
            which it does not do with a flight of separate step boxes */}
        <CuboidCollider
          args={[W / 2, 0.1, Math.hypot(STEPS * RUN, STEPS * RISE) / 2]}
          position={[0, (STEPS * RISE) / 2 - 0.1, RUN / 2 - (STEPS * RUN) / 2]}
          rotation={[Math.atan2(RISE, RUN), 0, 0]}
        />
        <CuboidCollider args={[W / 2, (STEPS * RISE) / 2, 0.15]} position={[0, (STEPS * RISE) / 2, RUN / 2 - STEPS * RUN - 0.15]} />
        <CuboidCollider args={[2.6, 2.4, 1.6]} position={[0, 2.6, -2.6]} />
      </RigidBody>
    </group>
  );
}

/** Meditation Centre: open pavilion on cream columns under a red hipped roof, beside Bidisha Lake. */
function MeditationCentre({ mats }: { mats: Mats }) {
  const b = buildingByName("Meditation Centre");
  const geo = useMemo(() => {
    if (!b) return null;
    const w = Math.max(8, b.box.maxX - b.box.minX - 2),
      d = Math.max(8, b.box.maxZ - b.box.minZ - 2);
    const cream = new GeoBuilder();
    const red = new GeoBuilder();
    cream.box(0, 0.25, 0, w + 1, 0.5, d + 1);
    const cols: [number, number][] = [];
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) cols.push([(sx * w) / 2, (sz * d) / 2]);
    for (const [x, z] of cols) cream.box(x, 2.1, z, 0.4, 3.2, 0.4);
    cream.box(0, 3.75, 0, w + 0.8, 0.3, d + 0.8);
    for (const sz of [-1, 1]) cream.box(0, 0.85, (sz * d) / 2, w, 0.7, 0.18);
    const e = [
      [-w / 2 - 1.1, -d / 2 - 1.1],
      [w / 2 + 1.1, -d / 2 - 1.1],
      [w / 2 + 1.1, d / 2 + 1.1],
      [-w / 2 - 1.1, d / 2 + 1.1],
    ];
    const ridge = [
      [-w * 0.18, 0],
      [w * 0.18, 0],
    ];
    const Y0 = 3.9,
      Y1 = 5.7;
    red.quad([e[3][0], Y0, e[3][1]], [e[2][0], Y0, e[2][1]], [ridge[1][0], Y1, 0], [ridge[0][0], Y1, 0]);
    red.quad([e[1][0], Y0, e[1][1]], [e[0][0], Y0, e[0][1]], [ridge[0][0], Y1, 0], [ridge[1][0], Y1, 0]);
    red.tri([e[0][0], Y0, e[0][1]], [e[3][0], Y0, e[3][1]], [ridge[0][0], Y1, 0]);
    red.tri([e[2][0], Y0, e[2][1]], [e[1][0], Y0, e[1][1]], [ridge[1][0], Y1, 0]);
    return { cream: cream.build(), red: red.build(), cols, w, d };
  }, [b]);
  if (!b || !geo) return null;
  return (
    <group position={[b.center[0], 0, b.center[1]]}>
      <mesh geometry={geo.cream} material={mats.cream} castShadow receiveShadow />
      <mesh geometry={geo.red} material={mats.red} castShadow />
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[geo.w / 2 + 0.5, 0.25, geo.d / 2 + 0.5]} position={[0, 0.25, 0]} />
        {geo.cols.map(([x, z], i) => (
          <CuboidCollider key={i} args={[0.25, 1.6, 0.25]} position={[x, 2.1, z]} />
        ))}
        <CuboidCollider args={[geo.w / 2 + 1, 0.9, geo.d / 2 + 1]} position={[0, 4.8, 0]} />
      </RigidBody>
    </group>
  );
}

export function Extras() {
  const mats = useMats();
  return (
    <group>
      <SecondGate mats={mats} />
      <NetajiBhavan mats={mats} />
      <AmenitiesCentre mats={mats} />
      <OvalPavilion mats={mats} />
      <MeditationCentre mats={mats} />
      <PoolEnclosure mats={mats} />
    </group>
  );
}
