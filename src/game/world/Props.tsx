"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { BUILDINGS, LANDMARKS, landmarkById } from "@/data/landmarks";
import { CAMPUS_ROADS, GREENS, WATER } from "@/lib/campus";
import { GeoBuilder } from "@/lib/geoBuilder";
import { P2, offsetPoly, pointInPoly, rng, samplePolyline } from "@/lib/geo";
import { ENTRANCES, blocked } from "@/lib/placement";
import { textTexture } from "@/lib/textures";
import { runtime } from "@/state/runtime";
import { M, nightMaterials } from "./materials";

interface Placed {
  x: number;
  z: number;
  rot: number;
  tint?: string;
}

function Instances({ geo, mat, items, y = 0, cast = true }: { geo: THREE.BufferGeometry; mat: THREE.Material; items: Placed[]; y?: number; cast?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const c = new THREE.Color();
    items.forEach((it, i) => {
      q.setFromAxisAngle(up, it.rot);
      m.compose(new THREE.Vector3(it.x, y, it.z), q, new THREE.Vector3(1, 1, 1));
      mesh.setMatrixAt(i, m);
      if (it.tint) mesh.setColorAt(i, c.set(it.tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, y]);
  if (!items.length) return null;
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow={cast} receiveShadow />;
}

// ── geometry factories ──────────────────────────────────────────────────────
function lampGeo() {
  const b = new GeoBuilder();
  b.box(0, 0.2, 0, 0.32, 0.4, 0.32);
  b.box(0, 3, 0, 0.11, 5.6, 0.11);
  b.box(0, 5.75, 0.55, 0.08, 0.08, 1.2);
  b.box(0, 5.68, 1.05, 0.34, 0.1, 0.6);
  return b.build();
}
function benchGeo() {
  const b = new GeoBuilder();
  for (const x of [-0.75, 0.75]) {
    b.box(x, 0.22, 0, 0.1, 0.44, 0.5);
    b.box(x, 0.68, -0.24, 0.08, 0.5, 0.08);
  }
  for (let i = 0; i < 3; i++) b.box(0, 0.46, -0.16 + i * 0.16, 1.8, 0.05, 0.13);
  for (let i = 0; i < 2; i++) b.box(0, 0.68 + i * 0.18, -0.26, 1.8, 0.13, 0.04);
  return b.build();
}
function bikeGeo() {
  const b = new GeoBuilder();
  const wheel = new THREE.TorusGeometry(0.33, 0.025, 5, 14);
  const rotY = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  for (const z of [-0.52, 0.52]) b.add(wheel, new THREE.Matrix4().makeTranslation(0, 0.36, z).multiply(rotY));
  const tube = (y0: number, z0: number, y1: number, z1: number) => {
    const len = Math.hypot(y1 - y0, z1 - z0);
    const g = new THREE.BoxGeometry(0.035, 0.035, len);
    const m = new THREE.Matrix4().makeTranslation(0, (y0 + y1) / 2, (z0 + z1) / 2).multiply(new THREE.Matrix4().makeRotationX(-Math.atan2(y1 - y0, z1 - z0)));
    b.add(g, m);
  };
  tube(0.36, -0.52, 0.8, -0.2); // seat stay
  tube(0.8, -0.2, 0.36, 0.0); // seat tube
  tube(0.36, -0.52, 0.36, 0.0); // chain stay
  tube(0.8, -0.2, 0.85, 0.38); // top tube
  tube(0.36, 0.0, 0.85, 0.38); // down tube
  tube(0.36, 0.52, 0.98, 0.36); // fork + head
  b.box(0, 0.86, -0.22, 0.14, 0.05, 0.26); // saddle
  b.box(0, 0.99, 0.36, 0.5, 0.03, 0.03); // handlebar
  b.box(0.1, 0.18, -0.1, 0.02, 0.36, 0.02, 0); // stand
  // lean the parked cycle on its stand
  const g = b.build();
  g.applyMatrix4(new THREE.Matrix4().makeRotationZ(-0.12));
  return g;
}
function carGeo() {
  const b = new GeoBuilder();
  b.box(0, 0.62, 0, 1.7, 0.62, 4.0);
  b.box(0, 1.2, -0.15, 1.5, 0.56, 2.1);
  return b.build();
}
function carTrimGeo() {
  const b = new GeoBuilder();
  const w = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 10);
  const r = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  for (const x of [-0.82, 0.82]) for (const z of [-1.25, 1.3]) b.add(w, new THREE.Matrix4().makeTranslation(x, 0.31, z).multiply(r));
  b.box(0, 1.21, -0.15, 1.52, 0.4, 1.9); // glazing band
  b.box(0, 1.2, -0.15, 1.3, 0.42, 2.12);
  return b.build();
}
function boardGeo() {
  const b = new GeoBuilder();
  for (const x of [-0.85, 0.85]) b.box(x, 1.05, 0, 0.08, 2.1, 0.08);
  b.box(0, 1.45, 0, 1.9, 1.15, 0.06);
  b.box(0, 2.12, 0, 2.1, 0.08, 0.3);
  return b.build();
}
function goalGeo() {
  const b = new GeoBuilder();
  for (const x of [-3.66, 3.66]) b.box(x, 1.22, 0, 0.1, 2.44, 0.1);
  b.box(0, 2.44, 0, 7.42, 0.1, 0.1);
  for (const x of [-3.66, 3.66]) b.box(x, 1.22, -0.9, 0.05, 0.05, 2.9, 0);
  return b.build();
}

/** Signpost with fingerboards pointing at real landmark bearings. */
function Signpost({ x, z, targets }: { x: number; z: number; targets: string[] }) {
  const boards = useMemo(
    () =>
      targets
        .map((id) => landmarkById(id))
        .filter((l): l is NonNullable<typeof l> => !!l)
        .map((l) => {
          const dx = l.position[0] - x,
            dz = l.position[1] - z;
          const dist = Math.round(Math.hypot(dx, dz) / 10) * 10;
          return { id: l.id, yaw: Math.atan2(-dz, dx), tex: textTexture(`${l.name.replace(/ \(.*\)/, "")}  ${dist} m ›`, { w: 512, h: 80, font: 38, bg: "#1c3f5e", border: "" }) };
        }),
    [x, z, targets],
  );
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 1.6, 0]} material={M.iron} castShadow>
        <cylinderGeometry args={[0.05, 0.06, 3.2, 6]} />
      </mesh>
      {boards.map((b, i) => (
        <group key={b.id} position={[0, 2.95 - i * 0.36, 0]} rotation={[0, b.yaw, 0]}>
          {[1, -1].map((s) => (
            <mesh key={s} position={[0.95, 0, s * 0.015]} rotation={[0, s === 1 ? 0 : Math.PI, 0]}>
              <planeGeometry args={[1.8, 0.3]} />
              <meshStandardMaterial map={b.tex} roughness={0.7} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function Props() {
  const data = useMemo(() => {
    const r = rng(4242);
    const lamps: Placed[] = [];
    const benches: Placed[] = [];
    const bikes: Placed[] = [];
    const cars: Placed[] = [];
    const boards: Placed[] = [];
    const goals: Placed[] = [];
    const far = (list: Placed[], x: number, z: number, d: number) => !list.some((p) => Math.hypot(p.x - x, p.z - z) < d);

    // street lights on alternating sides of campus roads
    for (const road of CAMPUS_ROADS) {
      if (road.kind === "path") continue;
      samplePolyline(road.pts, 34, 10).forEach((s, i) => {
        const side = i % 2 ? 1 : -1;
        const off = road.width / 2 + 1.1;
        const x = s.p[0] + s.dir[1] * off * side,
          z = s.p[1] - s.dir[0] * off * side;
        if (blocked(x, z, { building: 1.5, road: 0.4 }) || !far(lamps, x, z, 14)) return;
        // arm points back over the carriageway
        lamps.push({ x, z, rot: Math.atan2(-s.dir[1] * side, s.dir[0] * side) });
      });
    }
    // benches around grounds and lakes, facing the view
    const rings: { pts: P2[]; off: number }[] = [
      ...GREENS.filter((g) => g.campus && (g.kind === "pitch" || g.kind === "park") && g.pts.length > 6).map((g) => ({ pts: g.pts, off: 2.5 })),
      ...WATER.filter((w) => w.campus).map((w) => ({ pts: w.pts, off: 2.2 })),
    ];
    for (const ring of rings) {
      const outer = offsetPoly(ring.pts, ring.off);
      const cx = outer.reduce((a, p) => a + p[0], 0) / outer.length,
        cz = outer.reduce((a, p) => a + p[1], 0) / outer.length;
      samplePolyline([...outer, outer[0]], 42, 8 + r() * 10).forEach((s) => {
        const [x, z] = s.p;
        if (blocked(x, z, { building: 2, road: 0.6, water: 0.8 }) || !far(benches, x, z, 10)) return;
        benches.push({ x, z, rot: Math.atan2(cx - x, cz - z) });
      });
    }
    // cycles, notice boards and parked cars at building entrances
    for (const b of BUILDINGS) {
      const e = ENTRANCES.get(b.name);
      if (!e || b.meta.custom) continue;
      const px = -e.normal[1],
        pz = e.normal[0];
      const hostel = b.meta.style === "hostel" || b.meta.style === "colonial";
      const count = hostel ? 6 + Math.floor(r() * 5) : b.meta.style === "main" || b.meta.style === "library" ? 9 : 3;
      const side = r() < 0.5 ? 1 : -1;
      for (let i = 0; i < count; i++) {
        const o = side * (6.5 + i * 0.62);
        const x = e.pos[0] + e.normal[0] * 1.6 + px * o,
          z = e.pos[1] + e.normal[1] * 1.6 + pz * o;
        if (blocked(x, z, { building: 0.6, road: 0.3 })) continue;
        bikes.push({ x, z, rot: Math.atan2(e.normal[0], e.normal[1]) + (r() - 0.5) * 0.25, tint: ["#2b4a7a", "#7a2b2b", "#2f2f2f", "#3c6b46", "#8a7a3a"][Math.floor(r() * 5)] });
      }
      if (b.meta.style !== "institutional" || r() < 0.5) {
        const x = e.pos[0] + e.normal[0] * 2.2 - px * side * 5.2,
          z = e.pos[1] + e.normal[1] * 2.2 - pz * side * 5.2;
        if (!blocked(x, z, { building: 0.8, road: 0.3 })) boards.push({ x, z, rot: Math.atan2(e.normal[0], e.normal[1]) });
      }
      if (["main", "modern", "library", "institutional"].includes(b.meta.style) && r() < 0.75) {
        const n = b.meta.style === "institutional" ? 1 : 3;
        for (let i = 0; i < n; i++) {
          const o = -side * (9 + i * 2.7);
          const x = e.pos[0] + e.normal[0] * 6 + px * o,
            z = e.pos[1] + e.normal[1] * 6 + pz * o;
          if (blocked(x, z, { building: 2.4, road: -100 }) || !far(cars, x, z, 2.4)) continue;
          cars.push({ x, z, rot: Math.atan2(e.normal[0], e.normal[1]), tint: ["#e8e8e8", "#b9bcc2", "#7b1f24", "#263a5c", "#d9d2c0", "#3a3d42"][Math.floor(r() * 6)] });
        }
      }
    }
    // goalposts on the two big grounds (long axis of each ground)
    for (const g of GREENS.filter((g) => g.campus && (g.name === "Oval" || g.name === "Lords"))) {
      const long = g.box.maxX - g.box.minX > g.box.maxZ - g.box.minZ;
      // walk outwards from the centre along the long axis and stop 14 m short of the polygon edge
      for (const sgn of [-1, 1]) {
        let d = 10;
        const at = (k: number): [number, number] => (long ? [g.center[0] + sgn * k, g.center[1]] : [g.center[0], g.center[1] + sgn * k]);
        while (d < 200 && pointInPoly(...at(d + 14), g.pts)) d += 2;
        const [x, z] = at(d);
        goals.push({ x, z, rot: long ? (sgn * Math.PI) / 2 : sgn === 1 ? 0 : Math.PI });
      }
    }
    return { lamps, benches, bikes, cars, boards, goals };
  }, []);

  const geo = useMemo(() => ({ lamp: lampGeo(), bench: benchGeo(), bike: bikeGeo(), car: carGeo(), carTrim: carTrimGeo(), board: boardGeo(), goal: goalGeo() }), []);

  const mats = useMemo(() => {
    const lampHead = new THREE.MeshStandardMaterial({ color: "#fff4d6", emissive: "#ffd28a", emissiveIntensity: 0 });
    nightMaterials.push({ mat: lampHead, max: 3 });
    // soft pool of light under each lamp: additive decal, far cheaper than hundreds of real lights
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,214,150,0.85)");
    grad.addColorStop(0.5, "rgba(255,200,120,0.28)");
    grad.addColorStop(1, "rgba(255,190,110,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const pool = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    return {
      lampHead,
      pool,
      wood: new THREE.MeshStandardMaterial({ color: "#6e4f33", roughness: 0.9 }),
      paint: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.45, metalness: 0.35 }),
      bike: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.5, metalness: 0.5 }),
      board: new THREE.MeshStandardMaterial({ color: "#3d5a48", roughness: 0.9 }),
      white: new THREE.MeshStandardMaterial({ color: "#f2f2f2", roughness: 0.6 }),
      tyre: new THREE.MeshStandardMaterial({ color: "#17191c", roughness: 0.7 }),
    };
  }, []);

  const headGeo = useMemo(() => new THREE.BoxGeometry(0.26, 0.05, 0.5).translate(0, 5.62, 1.05), []);
  const poolGeo = useMemo(() => new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2).translate(0, 0.09, 1.05), []);

  useFrame(() => {
    mats.pool.opacity = runtime.night * 0.9;
    mats.pool.visible = runtime.night > 0.02;
  });

  const signposts = useMemo(() => {
    const spots: { x: number; z: number; targets: string[] }[] = [];
    const ids = LANDMARKS.map((l) => l.id);
    const anchors: [string, string[]][] = [
      ["clock-tower", ["main-building", "first-gate", "oval", "library"]],
      ["first-gate", ["clock-tower", "main-building", "lords", "hospital"]],
      ["second-gate", ["west-hostels", "wolfenden", "clock-tower", "madhusudan-bhavan"]],
      ["library", ["main-building", "snt", "sengupta", "lords"]],
      ["madhusudan-bhavan", ["oval", "clock-tower", "neem-lake", "pool"]],
      ["slater", ["west-hostels", "neem-lake", "downing", "second-gate"]],
      ["snt", ["main-building", "workshop", "library", "bidisha"]],
    ];
    for (const [at, targets] of anchors) {
      const lm = landmarkById(at);
      if (!lm?.arrival || !ids.includes(at)) continue;
      // nudge off the carriageway
      let [x, z] = lm.arrival;
      for (let k = 0; k < 12 && blocked(x, z, { building: 1, road: 0.8 }); k++) {
        x += Math.cos(k * 2.4) * (2 + k * 0.6);
        z += Math.sin(k * 2.4) * (2 + k * 0.6);
      }
      spots.push({ x, z, targets });
    }
    return spots;
  }, []);

  return (
    <group>
      <Instances geo={geo.lamp} mat={M.iron} items={data.lamps} />
      <Instances geo={headGeo} mat={mats.lampHead} items={data.lamps} cast={false} />
      <Instances geo={poolGeo} mat={mats.pool} items={data.lamps} cast={false} />
      <Instances geo={geo.bench} mat={mats.wood} items={data.benches} />
      <Instances geo={geo.bike} mat={mats.bike} items={data.bikes} />
      <Instances geo={geo.car} mat={mats.paint} items={data.cars} />
      <Instances geo={geo.carTrim} mat={mats.tyre} items={data.cars} />
      <Instances geo={geo.board} mat={mats.board} items={data.boards} />
      <Instances geo={geo.goal} mat={mats.white} items={data.goals} />
      {signposts.map((s, i) => (
        <Signpost key={i} {...s} />
      ))}
      <RigidBody type="fixed" colliders={false}>
        {data.lamps.map((p, i) => (
          <CuboidCollider key={"l" + i} args={[0.12, 2.5, 0.12]} position={[p.x, 2.5, p.z]} />
        ))}
        {data.benches.map((p, i) => (
          <CuboidCollider key={"b" + i} args={[0.9, 0.45, 0.3]} position={[p.x, 0.45, p.z]} rotation={[0, p.rot, 0]} />
        ))}
        {data.cars.map((p, i) => (
          <CuboidCollider key={"c" + i} args={[0.9, 0.75, 2.05]} position={[p.x, 0.75, p.z]} rotation={[0, p.rot, 0]} />
        ))}
        {data.boards.map((p, i) => (
          <CuboidCollider key={"n" + i} args={[1, 1.1, 0.1]} position={[p.x, 1.1, p.z]} rotation={[0, p.rot, 0]} />
        ))}
      </RigidBody>
    </group>
  );
}
