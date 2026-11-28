"use client";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { Detailed } from "@react-three/drei";
import { buildingByName } from "@/data/landmarks";
import { GeoBuilder } from "@/lib/geoBuilder";
import { drawClockFace } from "@/lib/textures";
import { runtime } from "@/state/runtime";
import { nightMaterials } from "./materials";

/**
 * The Clock Tower, modelled from photographs (references/clock-tower):
 *  - red plinth, plain cream lower stage, red string course
 *  - tall cream shaft with red toothed quoins; each face has a blind double-lancet arch with an
 *    oculus, a scalloped red frieze and two fleur ornaments
 *  - wide-eaved green hipped roof; a clock dormer on each slope; small upper roof; cockerel vane
 * Position comes from the OSM footprint. Dimensions are ESTIMATED from the photographs
 * (documented as "five-storey"); the clock shows in-game time.
 */
const W = 5.4; // shaft width
const PLINTH = 1.5;
const LOWER = 5.4; // top of lower stage
const TOP = 20.6; // top of masonry
const RED = "#b5403a";
const CREAM = "#f3ead6";
const GREEN = "#1f8a63";

function shaftTexture() {
  const w = 256,
    h = 720;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.fillStyle = CREAM;
  x.fillRect(0, 0, w, h);
  // faint weathering
  for (let i = 0; i < 40; i++) {
    x.fillStyle = `rgba(120,100,70,${0.015 + Math.random() * 0.03})`;
    x.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 6, 40 + Math.random() * 160);
  }
  x.fillStyle = RED;
  // toothed quoins down both edges
  for (let y = 0; y < h; y += 22) {
    const wide = (y / 22) % 2 === 0;
    x.fillRect(0, y, wide ? 30 : 18, 21);
    x.fillRect(w - (wide ? 30 : 18), y, wide ? 30 : 18, 21);
  }
  // scalloped frieze under the eaves
  x.fillRect(0, 0, w, 44);
  x.fillStyle = CREAM;
  for (let i = 0; i < 9; i++) {
    const cx = 36 + i * 23;
    x.beginPath();
    x.moveTo(cx - 8, 46);
    x.lineTo(cx - 8, 30);
    x.arc(cx, 30, 8, Math.PI, 0);
    x.lineTo(cx + 8, 46);
    x.fill();
  }
  // fleur ornaments
  const fleur = (cx: number, cy: number) => {
    x.strokeStyle = RED;
    x.fillStyle = RED;
    x.lineWidth = 2.5;
    x.beginPath();
    x.moveTo(cx, cy - 26);
    x.lineTo(cx, cy + 30);
    x.stroke();
    for (const s of [-1, 1]) {
      x.beginPath();
      x.arc(cx + s * 6, cy - 6, 6, 0, Math.PI * 2);
      x.stroke();
      x.beginPath();
      x.arc(cx + s * 5, cy + 8, 4, 0, Math.PI * 2);
      x.stroke();
    }
    x.beginPath();
    x.moveTo(cx, cy - 34);
    x.lineTo(cx - 4, cy - 24);
    x.lineTo(cx + 4, cy - 24);
    x.fill();
  };
  fleur(56, 100);
  fleur(200, 100);
  // blind lancet arch
  const lancet = (l: number, r: number, spring: number, apex: number, bottom: number) => {
    x.beginPath();
    x.moveTo(l, bottom);
    x.lineTo(l, spring);
    x.quadraticCurveTo(l, apex + (spring - apex) * 0.25, (l + r) / 2, apex);
    x.quadraticCurveTo(r, apex + (spring - apex) * 0.25, r, spring);
    x.lineTo(r, bottom);
    x.closePath();
  };
  const L = 78,
    R = 178,
    BOT = 600;
  // toothed surround
  x.fillStyle = RED;
  for (let y = 200; y < BOT; y += 22) {
    const wide = (y / 22) % 2 < 1;
    x.fillRect(L - (wide ? 18 : 10), y, wide ? 18 : 10, 21);
    x.fillRect(R, y, wide ? 18 : 10, 21);
  }
  lancet(L - 10, R + 10, 205, 100, BOT);
  x.fill();
  x.fillStyle = "#fbf5e6";
  lancet(L, R, 208, 116, BOT);
  x.fill();
  x.fillStyle = RED;
  x.fillRect(L - 16, BOT, R - L + 32, 12);
  // two inner lancets + oculus
  x.lineWidth = 6;
  x.strokeStyle = RED;
  lancet(L + 8, 124, 250, 200, BOT - 4);
  x.stroke();
  lancet(132, R - 8, 250, 200, BOT - 4);
  x.stroke();
  x.beginPath();
  x.arc(128, 168, 12, 0, Math.PI * 2);
  x.fillStyle = "#2a2f33";
  x.fill();
  x.stroke();
  // small grilled windows near the base of the shaft
  for (const cx of [104, 152]) {
    x.fillStyle = "#30363a";
    lancet(cx - 12, cx + 12, 520, 498, 580);
    x.fill();
    x.strokeStyle = "rgba(240,235,220,0.5)";
    x.lineWidth = 1;
    for (let gx = cx - 8; gx <= cx + 8; gx += 4) {
      x.beginPath();
      x.moveTo(gx, 505);
      x.lineTo(gx, 580);
      x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function vaneTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  x.fillStyle = "#17694b";
  x.strokeStyle = "#17694b";
  x.lineWidth = 3;
  // pole, cross arms, scrolls
  x.fillRect(62, 60, 4, 68);
  x.fillRect(40, 92, 48, 3);
  x.beginPath();
  x.arc(64, 108, 9, 0, Math.PI * 2);
  x.stroke();
  // cockerel silhouette
  x.beginPath();
  x.moveTo(40, 62);
  x.quadraticCurveTo(30, 30, 52, 22); // tail
  x.quadraticCurveTo(46, 40, 58, 48);
  x.quadraticCurveTo(70, 50, 76, 36);
  x.quadraticCurveTo(74, 20, 84, 14); // neck + head
  x.lineTo(96, 20);
  x.lineTo(88, 24);
  x.quadraticCurveTo(94, 46, 78, 60);
  x.quadraticCurveTo(60, 70, 40, 62);
  x.fill();
  x.fillRect(84, 6, 3, 10);
  x.fillRect(79, 8, 3, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function ClockTower() {
  const b = buildingByName("Clock Tower")!;
  const [cx, cz] = b.center;

  const built = useMemo(() => {
    const cream = new GeoBuilder();
    const red = new GeoBuilder();
    const shaft = new GeoBuilder();
    const roof = new GeoBuilder();
    const soffit = new GeoBuilder();
    const h = W / 2;
    const sq = (s: number): [number, number][] => [
      [-s, -s],
      [s, -s],
      [s, s],
      [-s, s],
    ];
    // plinth, lower stage, string course
    red.extrude(sq(h + 0.45), 0, PLINTH);
    red.poly(sq(h + 0.45), PLINTH, 3);
    cream.extrude(sq(h + 0.12), PLINTH, LOWER);
    red.extrude(sq(h + 0.3), LOWER - 0.15, LOWER + 0.3);
    red.poly(sq(h + 0.3), LOWER + 0.3, 3);
    // door on the south face
    red.box(0, PLINTH + 1.3, h + 0.14, 1.5, 2.6, 0.08);
    // shaft: one full-height texture per face
    const p = sq(h);
    for (let i = 0; i < 4; i++) shaft.wall(p[(i + 1) % 4], p[i], LOWER + 0.3, TOP, [0, 0, 1, 1]);
    // main hipped roof with deep eaves; exposed rafters underneath
    const E = h + 1.75,
      eaveY = TOP - 0.25,
      U = 1.75,
      upperY = TOP + 3.3;
    const e = sq(E),
      u = sq(U);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      roof.quad([e[i][0], eaveY, e[i][1]], [e[j][0], eaveY, e[j][1]], [u[j][0], upperY, u[j][1]], [u[i][0], upperY, u[i][1]], [0, 0, 3, 2]);
    }
    soffit.poly(e, eaveY - 0.02, 2, [p]);
    for (let i = 0; i < 4; i++) for (let k = -4; k <= 4; k++) soffit.box(i % 2 === 0 ? k * 0.75 : (i === 1 ? 1 : -1) * (h + 0.85), eaveY - 0.12, i % 2 === 0 ? (i === 0 ? -1 : 1) * (h + 0.85) : k * 0.75, i % 2 === 0 ? 0.12 : 1.7, 0.16, i % 2 === 0 ? 1.7 : 0.12);
    // upper lantern + small roof
    const lant = new GeoBuilder();
    lant.extrude(sq(U - 0.1), upperY - 0.2, upperY + 1.0);
    const u2 = sq(U + 0.75);
    const apex = [0, upperY + 2.9, 0];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      roof.tri([u2[i][0], upperY + 0.95, u2[i][1]], [u2[j][0], upperY + 0.95, u2[j][1]], apex);
    }
    soffit.poly(u2, upperY + 0.93, 2);
    // four clock dormers riding on the roof slopes
    const dormers: { rot: number }[] = [];
    for (let i = 0; i < 4; i++) {
      const rot = (i * Math.PI) / 2;
      const m = new THREE.Matrix4().makeRotationY(rot);
      const D = 3.25; // front-face distance from the axis
      const dw = 1.3,
        y0 = TOP + 1.0,
        y1 = TOP + 3.5;
      const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(m).toArray();
      // cheeks + front
      lant.quad(v(-dw, y0, D), v(dw, y0, D), v(dw, y1, D), v(-dw, y1, D));
      lant.quad(v(-dw, y0, D), v(-dw, y1, D), v(-dw, y1, 1.2), v(-dw, y0 + 1.6, 1.2));
      lant.quad(v(dw, y0, D), v(dw, y0 + 1.6, 1.2), v(dw, y1, 1.2), v(dw, y1, D));
      // little hipped cap
      const ov = 0.35;
      roof.quad(v(-dw - ov, y1 - 0.05, D + ov), v(dw + ov, y1 - 0.05, D + ov), v(0.25, y1 + 1.0, D - 1.3), v(-0.25, y1 + 1.0, D - 1.3));
      roof.quad(v(-dw - ov, y1 - 0.05, D + ov), v(-0.25, y1 + 1.0, D - 1.3), v(-0.25, y1 + 1.0, 0.9), v(-dw - ov, y1 - 0.05, 0.9));
      roof.quad(v(dw + ov, y1 - 0.05, D + ov), v(dw + ov, y1 - 0.05, 0.9), v(0.25, y1 + 1.0, 0.9), v(0.25, y1 + 1.0, D - 1.3));
      dormers.push({ rot });
    }
    return { cream: cream.build(), red: red.build(), shaft: shaft.build(), roof: roof.build(), soffit: soffit.build(), lant: lant.build(), dormers };
  }, []);

  const mats = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    drawClockFace(ctx, 256, runtime.time);
    const clockTex = new THREE.CanvasTexture(c);
    clockTex.colorSpace = THREE.SRGBColorSpace;
    const clock = new THREE.MeshStandardMaterial({ map: clockTex, emissiveMap: clockTex, emissive: "#fff2cc", emissiveIntensity: 0, roughness: 0.5 });
    nightMaterials.push({ mat: clock, max: 0.85 });
    // green slate: procedural courses
    const rc = document.createElement("canvas");
    rc.width = rc.height = 128;
    const r = rc.getContext("2d")!;
    r.fillStyle = GREEN;
    r.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      r.fillStyle = "rgba(0,0,0,0.22)";
      r.fillRect(0, y, 128, 1);
      for (let xx = (y / 8) % 2 ? 6 : 0; xx < 128; xx += 12) {
        r.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${Math.random() * 0.08})`;
        r.fillRect(xx, y + 1, 11, 7);
        r.fillStyle = "rgba(0,0,0,0.18)";
        r.fillRect(xx, y, 1, 8);
      }
    }
    const roofTex = new THREE.CanvasTexture(rc);
    roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping;
    roofTex.colorSpace = THREE.SRGBColorSpace;
    return {
      clock,
      clockTex,
      ctx,
      shaft: new THREE.MeshStandardMaterial({ map: shaftTexture(), roughness: 0.9, side: THREE.DoubleSide }),
      cream: new THREE.MeshStandardMaterial({ color: "#eadfcc", roughness: 0.95, side: THREE.DoubleSide }),
      red: new THREE.MeshStandardMaterial({ color: RED, roughness: 0.9, side: THREE.DoubleSide }),
      roof: new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.7, side: THREE.DoubleSide }),
      green: new THREE.MeshStandardMaterial({ color: "#1c7a58", roughness: 0.7, side: THREE.DoubleSide }),
      soffit: new THREE.MeshStandardMaterial({ color: "#7a4a35", roughness: 0.9, side: THREE.DoubleSide }),
      vane: new THREE.MeshBasicMaterial({ map: vaneTexture(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }),
      black: new THREE.MeshStandardMaterial({ color: "#14181a", roughness: 0.6 }),
    };
  }, []);

  const lastMinute = useRef(-1);
  useFrame(() => {
    const minute = Math.floor(runtime.time * 60);
    if (minute !== lastMinute.current) {
      lastMinute.current = minute;
      drawClockFace(mats.ctx, 256, runtime.time);
      mats.clockTex.needsUpdate = true;
    }
  });

  const total = TOP + 6.5;
  return (
    <group position={[cx, 0, cz]}>
      <Detailed distances={[0, 600]}>
        <group>
          <mesh geometry={built.shaft} material={mats.shaft} castShadow receiveShadow />
          <mesh geometry={built.cream} material={mats.cream} castShadow receiveShadow />
          <mesh geometry={built.red} material={mats.red} castShadow receiveShadow />
          <mesh geometry={built.roof} material={mats.roof} castShadow />
          <mesh geometry={built.lant} material={mats.green} castShadow />
          <mesh geometry={built.soffit} material={mats.soffit} />
          {built.dormers.map((d, i) => (
            <group key={i} rotation={[0, d.rot, 0]}>
              <mesh position={[0, TOP + 2.25, 3.27]} material={mats.clock}>
                <circleGeometry args={[1.08, 40]} />
              </mesh>
              <mesh position={[0, TOP + 2.25, 3.262]} material={mats.black}>
                <circleGeometry args={[1.2, 40]} />
              </mesh>
            </group>
          ))}
          {/* cockerel weather vane (two crossed cards so it reads from every side) */}
          {[0, Math.PI / 2].map((r) => (
            <mesh key={r} position={[0, TOP + 7.2, 0]} rotation={[0, r, 0]} material={mats.vane}>
              <planeGeometry args={[2.6, 2.6]} />
            </mesh>
          ))}
        </group>
        <mesh position={[0, total / 2, 0]} material={mats.cream}>
          <boxGeometry args={[W, total, W]} />
        </mesh>
      </Detailed>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[W / 2 + 0.5, TOP / 2, W / 2 + 0.5]} position={[0, TOP / 2, 0]} />
        <CuboidCollider args={[4.4, 1.9, 4.4]} position={[0, TOP + 1.6, 0]} />
        <CuboidCollider args={[2.4, 1.6, 2.4]} position={[0, TOP + 4.9, 0]} />
      </RigidBody>
    </group>
  );
}
