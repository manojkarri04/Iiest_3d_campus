"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { RigidBody } from "@react-three/rapier";
import { BOUNDARY, inCampus } from "@/lib/campus";
import { landmarkById } from "@/data/landmarks";
import { GeoBuilder } from "@/lib/geoBuilder";
import { P2, closestOnSegment } from "@/lib/geo";
import { textTexture } from "@/lib/textures";
import { M } from "./materials";
import { SegmentWalls } from "./SegmentWalls";

interface GateSpec {
  id: string;
  title: string;
  sub?: string;
  width: number;
  grand: boolean;
}
const GATE_SPECS: GateSpec[] = [
  { id: "first-gate", title: "INDIAN INSTITUTE OF ENGINEERING SCIENCE AND TECHNOLOGY, SHIBPUR", sub: "FIRST GATE  ·  ESTD. 1856", width: 9, grand: true },
  { id: "second-gate", title: "IIEST SHIBPUR", sub: "SECOND GATE", width: 7, grand: false },
  { id: "third-gate", title: "IIEST SHIBPUR", sub: "THIRD GATE", width: 6, grand: false },
];

/** Snap each gate to the boundary polygon and get the local wall direction. */
export const GATES = GATE_SPECS.map((spec) => {
  const lm = landmarkById(spec.id)!;
  let best: P2 = lm.position;
  let dir: P2 = [1, 0];
  let d = Infinity;
  for (let i = 0; i < BOUNDARY.length; i++) {
    const a = BOUNDARY[i],
      b = BOUNDARY[(i + 1) % BOUNDARY.length];
    const c = closestOnSegment(lm.position[0], lm.position[1], a, b);
    const dd = Math.hypot(c[0] - lm.position[0], c[1] - lm.position[1]);
    if (dd < d) {
      d = dd;
      best = c;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      dir = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    }
  }
  lm.position = best;
  // orient every gate so that local +z points OUT of the campus (towards the public road)
  let rot = -Math.atan2(dir[1], dir[0]);
  if (inCampus(best[0] + Math.sin(rot) * 6, best[1] + Math.cos(rot) * 6)) rot += Math.PI;
  return { ...spec, pos: best, dir, rot };
});

function Gate({ g }: { g: (typeof GATES)[number] }) {
  const tex = useMemo(() => textTexture(g.title, { w: 1024, h: 160, bg: "#7d2f24", fg: "#f6efdc", font: 46, border: "#e3c98a", sub: g.sub }), [g]);
  const geo = useMemo(() => {
    const trim = new GeoBuilder();
    const red = new GeoBuilder();
    const iron = new GeoBuilder();
    const hw = g.width / 2;
    const ph = g.grand ? 6.4 : 4.6;
    for (const s of [-1, 1]) {
      const x = s * (hw + 0.7);
      red.box(x, ph / 2, 0, 1.4, ph, 1.4);
      trim.box(x, 0.35, 0, 1.7, 0.7, 1.7);
      trim.box(x, ph + 0.15, 0, 1.75, 0.3, 1.75);
      trim.box(x, ph + 0.65, 0, 1.0, 0.7, 1.0);
      if (g.grand) {
        // flanking pedestrian wicket piers
        red.box(s * (hw + 3.6), 1.9, 0, 0.9, 3.8, 0.9);
        trim.box(s * (hw + 3.6), 3.95, 0, 1.1, 0.3, 1.1);
        trim.box(s * (hw + 2.15), 3.4, 0, 2.2, 0.35, 0.5);
      }
      // gate leaf, swung open into the campus
      const leafW = hw - 0.2;
      for (let k = 0; k <= 8; k++) iron.box(s * (hw - 0.05), 1.35, 0.25 + (k / 8) * leafW, 0.05, 2.5, 0.05);
      iron.box(s * (hw - 0.05), 0.25, 0.25 + leafW / 2, 0.06, 0.08, leafW);
      iron.box(s * (hw - 0.05), 2.55, 0.25 + leafW / 2, 0.06, 0.08, leafW);
    }
    // lintel carrying the name
    trim.box(0, ph - 0.55, 0, g.width + 2.8, 1.5, 0.7);
    if (g.grand) {
      trim.box(0, ph + 0.55, 0, g.width * 0.6, 0.7, 0.6);
      red.box(0, ph + 1.05, 0, g.width * 0.4, 0.3, 0.5);
    }
    // guard cabin
    trim.box(hw + (g.grand ? 7 : 4), 1.3, 3.2, 2.4, 2.6, 2.4);
    red.box(hw + (g.grand ? 7 : 4), 2.7, 3.2, 2.9, 0.2, 2.9);
    return { trim: trim.build(), red: red.build(), iron: iron.build(), ph };
  }, [g]);
  const signW = g.width + 2.2;
  return (
    <group position={[g.pos[0], 0, g.pos[1]]} rotation={[0, g.rot, 0]}>
      <mesh geometry={geo.trim} material={M.trim} castShadow receiveShadow />
      <mesh geometry={geo.red} material={M.redTrim} castShadow receiveShadow />
      <mesh geometry={geo.iron} material={M.iron} castShadow />
      {[1, -1].map((s) => (
        <mesh key={s} position={[0, geo.ph - 0.55, s * 0.36]} rotation={[0, s === 1 ? 0 : Math.PI, 0]}>
          <planeGeometry args={[signW, 1.2]} />
          <meshStandardMaterial map={tex} roughness={0.8} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * 1856 Centenary Gate, rebuilt from photographs (references/centenary-gate):
 * a low modern gate, NOT an arch — yellow flat-roofed guard canopy to the right of the roadway
 * (seen from College Road) carrying the white trilingual signboard on three blocks; white
 * vehicle gates; a low ochre wall on the left lettered "1856 CENTENARY GATE".
 */
function CentenaryGate({ g }: { g: (typeof GATES)[number] }) {
  const sign = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 200;
    const x = c.getContext("2d")!;
    x.fillStyle = "#f6f4ee";
    x.fillRect(0, 0, 1024, 200);
    x.strokeStyle = "#9a9a94";
    x.lineWidth = 6;
    x.strokeRect(3, 3, 1018, 194);
    x.fillStyle = "#a31f2b";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.font = "700 40px Arial, Helvetica, sans-serif";
    x.fillText("INDIAN INSTITUTE OF ENGINEERING SCIENCE AND TECHNOLOGY, SHIBPUR", 512, 42, 980);
    x.font = "700 44px 'Noto Sans Devanagari', 'Kohinoor Devanagari', sans-serif";
    x.fillText("भारतीय अभियांत्रिकी विज्ञान एवं प्रौद्योगिकी संस्थान, शिबपुर", 512, 102, 960);
    x.font = "700 44px 'Noto Sans Bengali', 'Kohinoor Bangla', sans-serif";
    x.fillText("ভারতীয় প্রকৌশল বিজ্ঞান এবং প্রযুক্তিবিদ্যা প্রতিষ্ঠান, শিবপুর", 512, 160, 960);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
  const wallText = useMemo(() => textTexture("1856 CENTENARY GATE", { w: 1024, h: 128, bg: "#d9a93a", fg: "#f7f3e6", font: 92, border: "" }), []);
  const geo = useMemo(() => {
    const yellow = new GeoBuilder();
    const cream = new GeoBuilder();
    const iron = new GeoBuilder();
    const white = new GeoBuilder();
    // guard canopy, right of the 7 m roadway
    yellow.box(8.4, 3.05, -1.2, 8.4, 0.6, 5.4);
    yellow.box(15.5, 2.75, -1.2, 6, 0.4, 3.2);
    for (const [px, pz] of [[4.6, 1.2], [4.6, -3.6], [8.4, 1.2], [12.2, 1.2], [12.2, -3.6]] as const) iron.box(px, 1.4, pz, 0.28, 2.8, 0.28);
    for (let k = 0; k <= 24; k++) iron.box(4.6 + (k / 24) * 7.6, 1.5, 1.2, 0.04, 2.4, 0.04);
    cream.box(8.4, 0.5, -1.2, 7.2, 1.0, 4.6); // dwarf wall of the enclosure
    for (const bx of [5.6, 8.4, 11.2]) cream.box(bx, 3.85, 0.9, 0.7, 1.0, 0.7);
    // low walls with yellow coping either side
    cream.box(18, 0.55, 0.3, 11, 1.1, 0.35);
    yellow.box(18, 1.16, 0.3, 11.1, 0.14, 0.45);
    for (let k = 0; k <= 36; k++) iron.box(12.6 + (k / 36) * 10.8, 1.75, 0.3, 0.035, 1.1, 0.035);
    iron.box(18, 2.3, 0.3, 11, 0.05, 0.05);
    yellow.box(-8.6, 0.75, 0.7, 9.6, 1.5, 0.6);
    cream.box(-8.6, 1.56, 0.7, 9.8, 0.14, 0.75);
    for (let k = 0; k <= 30; k++) iron.box(-13.3 + (k / 30) * 9.4, 2.15, 0.7, 0.035, 1.05, 0.035);
    // white sliding gates, standing open
    for (const s of [-1, 1]) {
      white.box(s * 2.6, 0.55, -0.2, 1.9, 0.7, 0.08);
      for (let k = 0; k < 4; k++) {
        iron.box(s * (1.9 + k * 0.45), 1.3, -0.2, 0.05, 0.9, 0.05);
      }
      iron.box(s * 2.6, 1.75, -0.2, 1.9, 0.05, 0.05);
      white.box(s * 3.6, 0.9, -0.2, 0.18, 1.8, 0.18);
    }
    // flagpole and lamp
    white.box(-4.6, 4.5, -3, 0.08, 9, 0.08);
    return { yellow: yellow.build(), cream: cream.build(), iron: iron.build(), white: white.build() };
  }, []);
  const mats = useMemo(
    () => ({
      yellow: new THREE.MeshStandardMaterial({ color: "#e0b02f", roughness: 0.85 }),
      cream: new THREE.MeshStandardMaterial({ color: "#efe6c9", roughness: 0.95 }),
      white: new THREE.MeshStandardMaterial({ color: "#f4f4f0", roughness: 0.7 }),
    }),
    [],
  );
  return (
    <group position={[g.pos[0], 0, g.pos[1]]} rotation={[0, g.rot, 0]}>
      <mesh geometry={geo.yellow} material={mats.yellow} castShadow receiveShadow />
      <mesh geometry={geo.cream} material={mats.cream} castShadow receiveShadow />
      <mesh geometry={geo.white} material={mats.white} castShadow />
      <mesh geometry={geo.iron} material={M.iron} castShadow />
      {[1, -1].map((s) => (
        <mesh key={s} position={[8.4, 5.1, 0.9 + s * 0.06]} rotation={[0, s === 1 ? 0 : Math.PI, 0]}>
          <planeGeometry args={[8.6, 1.68]} />
          <meshStandardMaterial map={sign} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[8.4, 5.1, 0.9]} material={mats.white}>
        <boxGeometry args={[8.7, 1.76, 0.08]} />
      </mesh>
      <mesh position={[-8.6, 0.8, 1.01]}>
        <planeGeometry args={[9, 1.1]} />
        <meshStandardMaterial map={wallText} roughness={0.9} />
      </mesh>
    </group>
  );
}

/** Campus boundary wall (OSM campus polygon) with openings at the three gates. */
export function Boundary() {
  const wall = useMemo(() => {
    const b = new GeoBuilder();
    const cap = new GeoBuilder();
    for (let i = 0; i < BOUNDARY.length; i++) {
      const a = BOUNDARY[i],
        c = BOUNDARY[(i + 1) % BOUNDARY.length];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 0.1) continue;
      const n = Math.max(1, Math.ceil(len / 4));
      const rot = -Math.atan2(c[1] - a[1], c[0] - a[0]);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const x = a[0] + (c[0] - a[0]) * t,
          z = a[1] + (c[1] - a[1]) * t;
        if (GATES.some((g) => Math.hypot(g.pos[0] - x, g.pos[1] - z) < (g.grand ? 13.5 : g.id === "second-gate" ? 13 : g.width / 2 + 1.8))) continue;
        b.box(x, 1.25, z, len / n + 0.02, 2.5, 0.38, rot, 3);
        cap.box(x, 2.56, z, len / n + 0.02, 0.14, 0.5, rot);
        if (k % 2 === 0) cap.box(x - ((c[0] - a[0]) / n) * 0.5, 1.4, z - ((c[1] - a[1]) / n) * 0.5, 0.55, 2.8, 0.55, rot);
      }
    }
    return { wall: b.build(), cap: cap.build() };
  }, []);
  return (
    <group>
      <mesh geometry={wall.wall} material={M.wallPlaster} castShadow receiveShadow />
      <mesh geometry={wall.cap} material={M.redTrim} castShadow />
      {GATES.map((g) => (g.grand ? <CentenaryGate key={g.id} g={g} /> : g.id === "second-gate" ? null : <Gate key={g.id} g={g} />))}
      {/* The world outside the wall is backdrop only, so the wall (including gateways) is solid. */}
      <RigidBody type="fixed" colliders={false}>
        <SegmentWalls pts={BOUNDARY} height={8} thickness={0.6} />
      </RigidBody>
    </group>
  );
}
