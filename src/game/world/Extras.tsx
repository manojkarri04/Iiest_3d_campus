"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { buildingByName, landmarkById, NETAJI_BHAVAN_ROTATION } from "@/data/landmarks";
import { GREENS, latLonToWorld } from "@/lib/campus";
import { GeoBuilder } from "@/lib/geoBuilder";
import { textTexture } from "@/lib/textures";
import { GATES } from "./Boundary";
import { M } from "./materials";

/**
 * Small structures modelled from the institute's own campus-page photographs
 * (references/second-gate-netaji-bhavan-pavilions). Positions:
 *   Second Gate          – OSM gate way (verified)
 *   Meditation Centre    – OSM footprint (verified)
 *   Netaji Bhavan        – user-provided coordinates; footprint size ESTIMATED, orientation user-specified
 *   Amenities Centre     – user-provided coordinates; photo-informed, west-facing entrance
 *   Oval pavilion        – no map source: placed on the Oval's north edge (APPROXIMATE)
 */
const CREAM = "#efe6cb";
const ORANGE = "#d2703a";
const POOL_GATE_POSITION = latLonToWorld(22.554288, 88.302957);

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
      screen: new THREE.MeshStandardMaterial({ color: "#d8d1c1", roughness: 0.9 }),
      roof: new THREE.MeshStandardMaterial({ color: "#c5c6c1", roughness: 0.9 }),
      ribbed: new THREE.MeshStandardMaterial({ map: ribs, roughness: 0.9 }),
      red: new THREE.MeshStandardMaterial({ color: "#b5403a", roughness: 0.85, side: THREE.DoubleSide }),
      lime: new THREE.MeshStandardMaterial({ color: "#9ad23c", roughness: 0.8, side: THREE.DoubleSide }),
      blue: new THREE.MeshStandardMaterial({ color: "#3d5f9e", roughness: 0.9 }),
      pink: new THREE.MeshStandardMaterial({ color: "#d55291", roughness: 0.85 }),
      glass: new THREE.MeshStandardMaterial({ color: "#2b3236", roughness: 0.3 }),
      poolWall: new THREE.MeshStandardMaterial({ color: "#ddc879", roughness: 0.95 }),
      poolCap: new THREE.MeshStandardMaterial({ color: "#a84d38", roughness: 0.9 }),
      poolFrame: new THREE.MeshStandardMaterial({ color: "#454746", roughness: 0.85, side: THREE.DoubleSide }),
      poolDark: new THREE.MeshStandardMaterial({ color: "#38332e", roughness: 0.9 }),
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

function Block({ x, z, rot = 0, children, size, name, approx, passage }: { x: number; z: number; rot?: number; children: React.ReactNode; size: [number, number, number]; name?: string; approx?: boolean; passage?: [number, number] }) {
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
        {passage ? (
          <>
            <CuboidCollider
              args={[(size[0] - passage[0]) / 4, size[1] / 2, size[2] / 2]}
              position={[-(size[0] + passage[0]) / 4, size[1] / 2, 0]}
            />
            <CuboidCollider
              args={[(size[0] - passage[0]) / 4, size[1] / 2, size[2] / 2]}
              position={[(size[0] + passage[0]) / 4, size[1] / 2, 0]}
            />
            <CuboidCollider
              args={[passage[0] / 2, (size[1] - passage[1]) / 2, size[2] / 2]}
              position={[0, (size[1] + passage[1]) / 2, 0]}
            />
          </>
        ) : (
          <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} position={[0, size[1] / 2, 0]} />
        )}
      </RigidBody>
    </group>
  );
}

/** Netaji Bhavan: patterned concrete screens, glazed office wing and a broad cantilevered roof. */
function NetajiBhavan({ mats }: { mats: Mats }) {
  const lm = landmarkById("netaji-bhavan")!;
  const W = 36,
    D = 13.5,
    H = 8.6;
  const passageHeight = 3.7;
  const passageWidth = 5.2;
  const frameMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: "#79543a", roughness: 0.85 }), []);
  const sign = useMemo(() => textTexture("NETAJI BHAVAN", { w: 768, h: 160, bg: "#79543a", fg: "#f5ead5", font: 74, border: "" }), []);
  const geo = useMemo(() => {
    const body = new GeoBuilder();
    const frame = new GeoBuilder();
    const screen = new GeoBuilder();
    const glass = new GeoBuilder();
    const kiosk = new GeoBuilder();
    const roof = new GeoBuilder();
    const frontZ = D / 2;
    const endX = -W / 2;
    const entryZ = -0.5;
    const beam = (builder: GeoBuilder, x1: number, y1: number, x2: number, y2: number, z: number, width: number) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const length = Math.hypot(dx, dy);
      const px = (-dy / length) * width / 2;
      const py = (dx / length) * width / 2;
      builder.quad(
        [x1 - px, y1 - py, z],
        [x2 - px, y2 - py, z],
        [x2 + px, y2 + py, z],
        [x1 + px, y1 + py, z],
      );
    };

    // Keep the passage open at ground level while carrying the upper storey across it.
    const wingWidth = (W - passageWidth) / 2;
    body.box(-passageWidth / 2 - wingWidth / 2, H / 2, -0.5, wingWidth, H, D - 2.4);
    body.box(passageWidth / 2 + wingWidth / 2, H / 2, -0.5, wingWidth, H, D - 2.4);
    body.box(0, (passageHeight + H) / 2, -0.5, W, H - passageHeight, D - 2.4);
    body.box(1.1, (passageHeight + H) / 2, frontZ - 1.0, 4.4, H - passageHeight, 1.5);
    body.box(10.6, (passageHeight + H) / 2, frontZ - 1.0, 13.8, H - passageHeight, 1.5);
    roof.box(0, H + 0.25, 0, W + 3.8, 0.5, D + 3.4);
    roof.box(0, H - 0.12, 0, W + 2.4, 0.16, D + 2.2);

    for (const y of [0.32, 4.25, 8.12]) frame.box(0, y, frontZ - 0.12, W + 0.5, 0.36, 0.72);
    for (const x of [-17.5, -12.1, -6.7, -1.3, 3.7, 9.1, 14.5, 17.5]) {
      frame.box(x, H / 2, frontZ - 0.12, 0.42, H, 0.72);
    }

    // Repeating diamond-and-cross concrete breeze blocks across the left two-storey wing.
    for (const floor of [0.56, 4.48]) {
      const panelBottom = floor + 0.2;
      const panelTop = floor + 3.3;
      for (let bay = 0; bay < 3; bay++) {
        const left = -17.25 + bay * 5.35 + 0.35;
        const right = left + 4.55;
        for (let row = 0; row < 3; row++) {
          const cy = panelBottom + 0.56 + row * 0.98;
          for (let col = 0; col < 4; col++) {
            const cx = left + 0.55 + col * 1.12;
            const rx = 0.48;
            const ry = 0.41;
            const z = frontZ + 0.08;
            beam(screen, cx, cy + ry, cx + rx, cy, z, 0.13);
            beam(screen, cx + rx, cy, cx, cy - ry, z, 0.13);
            beam(screen, cx, cy - ry, cx - rx, cy, z, 0.13);
            beam(screen, cx - rx, cy, cx, cy + ry, z, 0.13);
            beam(screen, cx - rx * 0.55, cy, cx + rx * 0.55, cy, z, 0.1);
            beam(screen, cx, cy - ry * 0.55, cx, cy + ry * 0.55, z, 0.1);
          }
        }
        frame.box((left + right) / 2, panelBottom, frontZ + 0.06, right - left, 0.13, 0.22);
        frame.box((left + right) / 2, panelTop, frontZ + 0.06, right - left, 0.13, 0.22);
      }
    }

    // Tall, regularly spaced windows on the right-hand office wing.
    for (const x of [5.5, 9.5, 12.7]) {
      for (const y of [2.25, 6.15]) {
        glass.box(x, y, frontZ - 0.12, 2.15, 2.75, 0.12);
        frame.box(x - 1.12, y, frontZ + 0.02, 0.14, 2.95, 0.18);
        frame.box(x + 1.12, y, frontZ + 0.02, 0.14, 2.95, 0.18);
        frame.box(x, y - 1.48, frontZ + 0.02, 2.35, 0.14, 0.18);
        frame.box(x, y + 1.48, frontZ + 0.02, 2.35, 0.14, 0.18);
        frame.box(x, y, frontZ + 0.04, 0.1, 2.85, 0.18);
      }
    }

    // Secondary glazed doorway on the north-facing end wall.
    glass.box(endX - 0.08, 1.55, entryZ, 0.12, 3.1, 2.6);
    frame.box(endX - 0.12, 1.65, entryZ - 1.4, 0.2, 3.3, 0.16);
    frame.box(endX - 0.12, 1.65, entryZ + 1.4, 0.2, 3.3, 0.16);
    frame.box(endX - 0.12, 3.3, entryZ, 0.2, 0.16, 3.0);
    frame.box(endX - 0.14, 1.55, entryZ, 0.12, 3.0, 0.1);
    roof.box(endX - 0.75, 3.55, entryZ, 1.5, 0.2, 3.8);

    // Small vivid service kiosk at the end of the facade, as in the supplied photograph.
    kiosk.box(15.5, 1.55, frontZ + 0.1, 3.2, 2.9, 1.0);
    kiosk.box(15.5, 3.25, frontZ + 0.1, 3.45, 0.38, 1.15);
    glass.box(15.5, 1.75, frontZ + 0.68, 2.35, 1.15, 0.08);
    kiosk.box(15.5, 2.85, frontZ + 0.69, 2.8, 0.32, 0.08);
    for (const x of [14.2, 16.8]) frame.box(x, 1.75, frontZ + 0.74, 0.12, 1.3, 0.12);

    // Shallow repeated soffit ribs catch light beneath the oversized roof.
    for (let x = -16; x <= 16; x += 2.7) {
      roof.box(x, H + 0.02, frontZ + 1.18, 0.16, 0.4, 2.2);
      beam(roof, x - 1.05, H - 0.1, x, H + 0.2, frontZ + 1.25, 0.18);
      beam(roof, x, H + 0.2, x + 1.05, H - 0.1, frontZ + 1.25, 0.18);
    }
    return {
      body: body.build(),
      frame: frame.build(),
      screen: screen.build(),
      glass: glass.build(),
      kiosk: kiosk.build(),
      roof: roof.build(),
    };
  }, []);
  return (
    <>
      <Block x={lm.position[0]} z={lm.position[1]} rot={NETAJI_BHAVAN_ROTATION} size={[W, H + 0.5, D + 1.5]} name="Netaji Bhavan" passage={[passageWidth, passageHeight]}>
        <mesh geometry={geo.body} material={mats.cream} castShadow receiveShadow />
        <mesh geometry={geo.frame} material={frameMaterial} castShadow receiveShadow />
        <mesh geometry={geo.screen} material={mats.screen} castShadow receiveShadow />
        <mesh geometry={geo.glass} material={mats.glass} />
        <mesh geometry={geo.kiosk} material={mats.pink} castShadow receiveShadow />
        <mesh geometry={geo.roof} material={mats.roof} castShadow receiveShadow />
      </Block>
      <group position={[lm.position[0], 0, lm.position[1]]} rotation={[0, NETAJI_BHAVAN_ROTATION, 0]}>
        <mesh position={[0, 4.65, D / 2 + 0.16]}>
          <planeGeometry args={[4.8, 0.48]} />
          <meshStandardMaterial map={sign} roughness={0.85} />
        </mesh>
      </group>
    </>
  );
}

/** Photo-informed compound wall and sign gate around the swimming-pool sports ground. */
function PoolEnclosure({ mats }: { mats: Mats }) {
  const enclosure = GREENS.find((g) => g.kind === "sports");
  const built = useMemo(() => {
    if (!enclosure) return null;
    const wall = new GeoBuilder();
    const trim = new GeoBuilder();
    const cap = new GeoBuilder();
    const vents = new GeoBuilder();
    const frame = new GeoBuilder();
    const signFrame = new GeoBuilder();
    const sign = new GeoBuilder();
    const roof = new GeoBuilder();
    const segments: { x: number; z: number; len: number; rot: number }[] = [];
    const height = 3.2;
    const thickness = 0.3;
    const gateWidth = 4.8;
    let area2 = 0;
    for (let i = 0; i < enclosure.pts.length; i++) {
      const a = enclosure.pts[i];
      const b = enclosure.pts[(i + 1) % enclosure.pts.length];
      area2 += a[0] * b[1] - b[0] * a[1];
    }

    let gateEdge = 0;
    let gateT = 0.5;
    let nearest = Infinity;
    for (let i = 0; i < enclosure.pts.length; i++) {
      const a = enclosure.pts[i];
      const b = enclosure.pts[(i + 1) % enclosure.pts.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const length2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((POOL_GATE_POSITION[0] - a[0]) * dx + (POOL_GATE_POSITION[1] - a[1]) * dz) / length2));
      const distance = Math.hypot(POOL_GATE_POSITION[0] - a[0] - t * dx, POOL_GATE_POSITION[1] - a[1] - t * dz);
      if (distance < nearest) {
        nearest = distance;
        gateEdge = i;
        gateT = t;
      }
    }

    const gateA = enclosure.pts[gateEdge];
    const gateB = enclosure.pts[(gateEdge + 1) % enclosure.pts.length];
    const gateDx = gateB[0] - gateA[0];
    const gateDz = gateB[1] - gateA[1];
    const gateLength = Math.hypot(gateDx, gateDz);
    const tangentX = gateDx / gateLength;
    const tangentZ = gateDz / gateLength;
    const outwardX = area2 > 0 ? tangentZ : -tangentZ;
    const outwardZ = area2 > 0 ? -tangentX : tangentX;
    const gateX = gateA[0] + gateDx * gateT;
    const gateZ = gateA[1] + gateDz * gateT;
    const gateRot = -Math.atan2(gateDz, gateDx);
    const gateYaw = Math.atan2(outwardX, outwardZ);

    const beam = (from: [number, number], to: [number, number], width: number, out: number) => {
      const dx = to[0] - from[0];
      const dy = to[1] - from[1];
      const length = Math.hypot(dx, dy);
      const px = (-dy / length) * width / 2;
      const py = (dx / length) * width / 2;
      const point = (x: number, y: number) => [
        gateX + tangentX * x + outwardX * out,
        y,
        gateZ + tangentZ * x + outwardZ * out,
      ];
      frame.quad(
        point(from[0] + px, from[1] + py),
        point(to[0] + px, to[1] + py),
        point(to[0] - px, to[1] - py),
        point(from[0] - px, from[1] - py),
      );
    };

    for (let i = 0; i < enclosure.pts.length; i++) {
      const a = enclosure.pts[i];
      const b = enclosure.pts[(i + 1) % enclosure.pts.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      const rot = -Math.atan2(dz, dx);
      const gateHalfT = gateWidth / (2 * len);
      const ranges: [number, number][] = i === gateEdge
        ? [[0, Math.max(0, gateT - gateHalfT)], [Math.min(1, gateT + gateHalfT), 1]]
        : [[0, 1]];
      for (const [t0, t1] of ranges) {
        if (t1 - t0 < 0.001) continue;
        const x = a[0] + (b[0] - a[0]) * ((t0 + t1) / 2);
        const z = a[1] + (b[1] - a[1]) * ((t0 + t1) / 2);
        const segmentLength = len * (t1 - t0);
        wall.box(x, height / 2, z, segmentLength, height, thickness, rot);
        trim.box(x, 0.22, z, segmentLength, 0.44, thickness + 0.08, rot);
        cap.box(x, height - 0.02, z, segmentLength + 0.08, 0.2, thickness + 0.12, rot);
        segments.push({ x, z, len: segmentLength, rot });

        const steps = Math.ceil(segmentLength / 4.2);
        for (let j = 0; j <= steps; j++) {
          const t = t0 + ((t1 - t0) * j) / steps;
          const px = a[0] + dx * t;
          const pz = a[1] + dz * t;
          trim.box(px, height / 2, pz, 0.38, height + 0.08, thickness + 0.2, rot);
        }
        for (let d = 2.1; d < segmentLength - 0.5; d += 4.2) {
          const t = t0 + d / len;
          const px = a[0] + dx * t + outwardX * (thickness / 2 + 0.04);
          const pz = a[1] + dz * t + outwardZ * (thickness / 2 + 0.04);
          vents.box(px, height - 0.5, pz, 0.52, 0.22, 0.06, rot);
        }
      }
    }
    const signPoint = (along: number, y: number, out: number) => [
      gateX + tangentX * along + outwardX * out,
      y,
      gateZ + tangentZ * along + outwardZ * out,
    ];
    signFrame.tri(signPoint(-2.65, 3.1, 2.3), signPoint(2.65, 3.1, 2.3), signPoint(0, 5.85, 2.3));
    sign.tri(signPoint(-2.4, 3.35, 2.35), signPoint(2.4, 3.35, 2.35), signPoint(0, 5.55, 2.35));
    frame.box(gateX + tangentX * -2.5 + outwardX * 0.3, 1.6, gateZ + tangentZ * -2.5 + outwardZ * 0.3, 0.24, 3.2, 0.24, gateRot);
    frame.box(gateX + tangentX * 2.5 + outwardX * 0.3, 1.6, gateZ + tangentZ * 2.5 + outwardZ * 0.3, 0.24, 3.2, 0.24, gateRot);
    beam([-2.5, 0.2], [0, 3.3], 0.18, 0.38);
    beam([2.5, 0.2], [0, 3.3], 0.18, 0.38);

    const roofPoint = (along: number, out: number, y: number) => [
      gateX + tangentX * along + outwardX * out,
      y,
      gateZ + tangentZ * along + outwardZ * out,
    ];
    const roofBack = -1.4, roofFront = 2.2;
    const eaveY = 3.25, ridgeY = 5.65;
    roof.quad(roofPoint(-2.65, roofBack, eaveY), roofPoint(-2.65, roofFront, eaveY), roofPoint(0, roofFront, ridgeY), roofPoint(0, roofBack, ridgeY));
    roof.quad(roofPoint(0, roofBack, ridgeY), roofPoint(0, roofFront, ridgeY), roofPoint(2.65, roofFront, eaveY), roofPoint(2.65, roofBack, eaveY));

    return {
      wall: wall.build(),
      trim: trim.build(),
      cap: cap.build(),
      vents: vents.build(),
      frame: frame.build(),
      signFrame: signFrame.build(),
      sign: sign.build(),
      roof: roof.build(),
      segments,
      height,
      gate: { x: gateX, z: gateZ, nx: outwardX, nz: outwardZ, yaw: gateYaw },
    };
  }, [enclosure]);
  if (!built) return null;
  return (
    <group>
      <mesh geometry={built.wall} material={mats.poolWall} castShadow receiveShadow />
      <mesh geometry={built.trim} material={mats.orange} castShadow receiveShadow />
      <mesh geometry={built.cap} material={mats.poolCap} castShadow receiveShadow />
      <mesh geometry={built.vents} material={mats.poolDark} />
      <mesh geometry={built.frame} material={mats.poolFrame} castShadow receiveShadow />
      <mesh geometry={built.signFrame} material={mats.cream} castShadow />
      <mesh geometry={built.sign} material={mats.blue} castShadow />
      <mesh geometry={built.roof} material={mats.ribbed} castShadow receiveShadow />
      <SwimmingPoolSign gate={built.gate} />
      <RigidBody type="fixed" colliders={false}>
        {built.segments.map((s, i) => (
          <CuboidCollider key={i} args={[s.len / 2, built.height / 2, 0.14]} position={[s.x, built.height / 2, s.z]} rotation={[0, s.rot, 0]} />
        ))}
      </RigidBody>
    </group>
  );
}

function SwimmingPoolSign({ gate }: { gate: { x: number; z: number; nx: number; nz: number; yaw: number } }) {
  const tex = useMemo(() => textTexture("ALUMNI", { w: 1024, h: 180, bg: "#3d5f9e", fg: "#f4f1e7", font: 100, border: "", sub: "SWIMMING POOL" }), []);
  return (
    <mesh position={[gate.x + gate.nx * 2.42, 4.15, gate.z + gate.nz * 2.42]} rotation={[0, gate.yaw, 0]}>
      <planeGeometry args={[3.15, 0.72]} />
      <meshStandardMaterial map={tex} roughness={0.85} />
    </mesh>
  );
}

/** Students' Amenities Centre: three-storey orange block with projecting window ledges. */
function AmenitiesCentre({ mats }: { mats: Mats }) {
  const lm = landmarkById("amenities-centre")!;
  const W = 30,
    D = 14,
    FLOOR_H = 3.2,
    H = FLOOR_H * 3;
  const wallMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e97735", roughness: 0.9 }), []);
  const ledgeMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c78f9a", roughness: 0.9 }), []);
  const frameMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color: "#383632", roughness: 0.75 }), []);
  const geo = useMemo(() => {
    const body = new GeoBuilder();
    const concrete = new GeoBuilder();
    const ledges = new GeoBuilder();
    const glass = new GeoBuilder();
    const frames = new GeoBuilder();
    const doors = new GeoBuilder();
    const front = D / 2;
    const windowWidth = 4.2;
    const windowHeight = 2;
    const addFrontWindow = (x: number, y: number, z: number) => {
      glass.box(x, y, z, windowWidth, windowHeight, 0.12);
      for (const dx of [-windowWidth / 2, windowWidth / 2]) frames.box(x + dx, y, z + 0.09, 0.12, windowHeight + 0.12, 0.12);
      for (const dy of [-windowHeight / 2, windowHeight / 2]) frames.box(x, y + dy, z + 0.09, windowWidth + 0.12, 0.12, 0.12);
      frames.box(x, y, z + 0.1, 0.1, windowHeight, 0.12);
      frames.box(x, y, z + 0.1, windowWidth, 0.1, 0.12);
    };

    body.box(0, H / 2, 0, W, H, D);
    concrete.box(0, H + 0.12, 0, W + 0.7, 0.24, D + 0.7);
    for (const y of [FLOOR_H, FLOOR_H * 2, H - 0.18]) {
      concrete.box(0, y, front + 0.1, W + 0.35, 0.3, 0.52);
      concrete.box(0, y, -front - 0.1, W + 0.35, 0.3, 0.52);
      concrete.box(W / 2 + 0.1, y, 0, 0.52, 0.3, D + 0.35);
      concrete.box(-W / 2 - 0.1, y, 0, 0.52, 0.3, D + 0.35);
    }

    for (let floor = 0; floor < 3; floor++) {
      const y = floor * FLOOR_H + FLOOR_H / 2;
      for (const x of [-10.4, -4, 4, 10.4]) {
        addFrontWindow(x, y, front + 0.07);
        concrete.box(x, y - windowHeight / 2 - 0.16, front + 0.34, windowWidth + 0.45, 0.32, 0.72);
        ledges.box(x, y - windowHeight / 2 - 0.34, front + 0.72, windowWidth + 0.45, 0.12, 0.08);
        ledges.box(x, y + windowHeight / 2 + 0.16, front + 0.28, windowWidth + 0.3, 0.18, 0.48);
      }

      for (const side of [-1, 1]) {
        for (const z of [-4, 0, 4]) {
          if (side === -1 && floor === 0 && z === 0) continue;
          const x = side * (W / 2 + 0.07);
          glass.box(x, y, z, 0.12, windowHeight, 2.35);
          for (const dz of [-1.175, 1.175]) frames.box(x + side * 0.04, y, z + dz, 0.12, windowHeight + 0.12, 0.12);
          for (const dy of [-windowHeight / 2, windowHeight / 2]) frames.box(x + side * 0.04, y + dy, z, 0.12, 0.12, 2.47);
          frames.box(x + side * 0.04, y, z, 0.12, windowHeight, 0.1);
        }
      }
    }

    const westFace = -W / 2 - 0.12;
    doors.box(-W / 2 - 0.08, 1.48, 0, 0.16, 2.8, 2.8);
    frames.box(westFace, 1.48, -1.46, 0.12, 2.92, 0.12);
    frames.box(westFace, 1.48, 1.46, 0.12, 2.92, 0.12);
    frames.box(westFace, 2.94, 0, 0.12, 0.12, 3.04);
    frames.box(westFace, 0.02, 0, 0.12, 0.12, 3.04);
    frames.box(westFace, 1.48, 0, 0.12, 2.8, 0.1);
    ledges.box(-W / 2 - 0.75, 3.05, 0, 1.3, 0.24, 4.8);
    concrete.box(-W / 2 - 1.15, 0.18, 0, 2.2, 0.36, 4.8);
    concrete.box(-W / 2 - 2.25, 0.08, 0, 0.45, 0.16, 5.2);
    return {
      body: body.build(),
      concrete: concrete.build(),
      ledges: ledges.build(),
      glass: glass.build(),
      frames: frames.build(),
      doors: doors.build(),
    };
  }, []);
  return (
    <Block x={lm.position[0]} z={lm.position[1]} rot={0} size={[W, H + 0.24, D]} name="Students' Amenities Centre" approx>
      <mesh geometry={geo.body} material={wallMaterial} castShadow receiveShadow />
      <mesh geometry={geo.concrete} material={mats.screen} castShadow receiveShadow />
      <mesh geometry={geo.ledges} material={ledgeMaterial} castShadow />
      <mesh geometry={geo.glass} material={mats.glass} />
      <mesh geometry={geo.frames} material={frameMaterial} />
      <mesh geometry={geo.doors} material={mats.glass} />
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

/** The Big Bell: a yellow-orange memorial arch with a suspended bell and low road-side plinth. */
function BigBell({ mats }: { mats: Mats }) {
  const lm = landmarkById("big-bell");
  const bellGeometry = useMemo(() => new THREE.LatheGeometry([
    new THREE.Vector2(0.18, 0.86),
    new THREE.Vector2(0.52, 0.72),
    new THREE.Vector2(0.68, 0.42),
    new THREE.Vector2(0.78, 0.12),
    new THREE.Vector2(0.74, -0.12),
    new THREE.Vector2(0.20, -0.12),
  ], 24), []);
  if (!lm) return null;
  return (
    <group position={[lm.position[0], 0, lm.position[1]]}>
      <group>
        <mesh position={[-2.15, 3.15, 0]} rotation={[0, 0, -0.33]} castShadow receiveShadow material={mats.orange}>
          <boxGeometry args={[0.72, 6.3, 0.72]} />
        </mesh>
        <mesh position={[2.15, 3.15, 0]} rotation={[0, 0, 0.33]} castShadow receiveShadow material={mats.orange}>
          <boxGeometry args={[0.72, 6.3, 0.72]} />
        </mesh>
        <mesh position={[0, 6.15, 0]} castShadow receiveShadow material={mats.orange}>
          <boxGeometry args={[1.1, 0.72, 0.72]} />
        </mesh>
        <mesh position={[0, 5.82, -0.02]} castShadow material={M.iron}>
          <cylinderGeometry args={[0.09, 0.09, 1.2, 12]} />
        </mesh>
        <mesh geometry={bellGeometry} position={[0, 4.86, 0]} rotation={[0, Math.PI / 8, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#4f5b67" metalness={0.75} roughness={0.28} />
        </mesh>
        <mesh position={[0, 3.94, 0]} castShadow material={M.iron}>
          <sphereGeometry args={[0.13, 12, 8]} />
        </mesh>
      </group>
      <mesh position={[0, 0.18, 0]} receiveShadow material={mats.cream}>
        <boxGeometry args={[7.4, 0.36, 2.1]} />
      </mesh>
      <mesh position={[-2.15, 0.72, 0]} castShadow receiveShadow material={M.iron}>
        <boxGeometry args={[1.4, 1.08, 1.1]} />
      </mesh>
      <mesh position={[2.15, 0.72, 0]} castShadow receiveShadow material={M.iron}>
        <boxGeometry args={[1.4, 1.08, 1.1]} />
      </mesh>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[3.7, 0.18, 1.05]} position={[0, 0.18, 0]} />
        <CuboidCollider args={[0.7, 3.15, 0.55]} position={[-2.15, 3.15, 0]} rotation={[0, 0, -0.33]} />
        <CuboidCollider args={[0.7, 3.15, 0.55]} position={[2.15, 3.15, 0]} rotation={[0, 0, 0.33]} />
        <CuboidCollider args={[0.55, 0.36, 0.36]} position={[0, 6.15, 0]} />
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
      <BigBell mats={mats} />
      <PoolEnclosure mats={mats} />
    </group>
  );
}
