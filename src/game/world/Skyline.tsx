"use client";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { RIVER } from "@/lib/campus";
import { GeoBuilder } from "@/lib/geoBuilder";
import { pointInPoly, rng } from "@/lib/geo";
import { paintMaterial } from "./materials";
import { WATER_LEVEL } from "./Terrain";

/**
 * Distant backdrop: Vidyasagar Setu on the eastern skyline (it shows behind Hostel 14 in the
 * institute's own photo) and country boats on the Hooghly. The bridge is a stylised silhouette
 * placed for the view, not surveyed: the real one stands about 2.4 km from the campus.
 */
const SETU = { x: 1650, z0: -260, z1: 700, deck: 34, pylons: [150, 520], top: 128 };

function setuGeometry() {
  const g = new GeoBuilder();
  const { x, z0, z1, deck, pylons, top } = SETU;
  g.box(x, deck, (z0 + z1) / 2, 34, 3, z1 - z0); // deck
  for (let z = z0; z <= z1; z += 60) if (!pylons.some((p) => Math.abs(p - z) < 20)) g.box(x, deck / 2, z, 20, deck, 4); // approach piers
  for (const pz of pylons) {
    for (const o of [-15, 15]) g.box(x + o, top / 2, pz, 5, top, 6); // H-frame legs
    for (const y of [deck - 4, top * 0.62, top - 4]) g.box(x, y, pz, 34, 5, 5);
    // fan of stay cables on both sides of each pylon
    for (const o of [-15, 15])
      for (const dir of [-1, 1])
        for (let k = 1; k <= 9; k++) {
          const reach = k * 19;
          const y0 = top - 6 - k * 3;
          const len = Math.hypot(reach, y0 - deck);
          const ang = Math.atan2(y0 - deck, reach);
          const m = new THREE.Matrix4().compose(new THREE.Vector3(x + o, (y0 + deck) / 2, pz + (dir * reach) / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(dir * ang, 0, 0)), new THREE.Vector3(1, 1, 1));
          g.add(new THREE.BoxGeometry(0.9, 0.9, len), m);
        }
  }
  return g.build();
}

function boatGeometry() {
  const hull = new GeoBuilder(),
    roof = new GeoBuilder();
  const h = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  hull.add(h, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.55, 0), new THREE.Quaternion(), new THREE.Vector3(1.25, 1.0, 5.2)));
  hull.box(0, 0.5, 0, 2.1, 0.12, 8.6); // deck boards
  hull.box(0, 0.9, -4.6, 0.08, 1.4, 0.08); // steering oar post
  // barrel-vaulted bamboo-mat cabin
  const c = new THREE.CylinderGeometry(1.0, 1.0, 3.4, 10, 1, false, 0, Math.PI);
  roof.add(c, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.55, -0.4), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI / 2)), new THREE.Vector3(1, 1, 1)));
  return { hull: hull.build(), roof: roof.build() };
}

export function Skyline() {
  const scene = useThree((s) => s.scene);
  const setu = useMemo(setuGeometry, []);
  const boat = useMemo(boatGeometry, []);
  // fog would erase anything this far away, so the bridge carries its own haze colour instead
  const hazeMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#9aa9b5", fog: false, transparent: true, opacity: 0.8 }), []);
  const boats = useMemo(() => {
    const r = rng(7);
    const river = RIVER[0];
    const out: { x: number; z: number; rot: number; speed: number }[] = [];
    for (let i = 0; i < 400 && out.length < 9 && river; i++) {
      const x = -700 + r() * 1400,
        z = 190 + r() * 330;
      if (![0, 30, -30].every((d) => pointInPoly(x + d, z + d * 0.4, river) && pointInPoly(x, z + d, river))) continue;
      if (out.some((b) => Math.hypot(b.x - x, b.z - z) < 70)) continue;
      out.push({ x, z, rot: Math.PI / 2 + (r() - 0.5) * 0.5 + (r() < 0.5 ? Math.PI : 0), speed: 0.4 + r() * 0.9 });
    }
    return out;
  }, []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  const tmp = useMemo(() => new THREE.Color(), []);
  useFrame((state) => {
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) hazeMat.color.copy(tmp.copy(fog.color).multiplyScalar(0.72));
    const t = state.clock.elapsedTime;
    boats.forEach((b, i) => {
      const g = refs.current[i];
      if (!g) return;
      // drift a little way along the heading and back, bobbing on the swell
      const d = Math.sin(t * 0.02 * b.speed + i) * 45;
      g.position.set(b.x + Math.sin(b.rot) * d, WATER_LEVEL - 0.75 + Math.sin(t * 0.9 + i * 2) * 0.06, b.z + Math.cos(b.rot) * d);
      g.rotation.z = Math.sin(t * 0.7 + i) * 0.03;
    });
  });
  return (
    <group>
      <mesh geometry={setu} material={hazeMat} />
      {boats.map((b, i) => (
        <group key={i} ref={(g) => void (refs.current[i] = g)} position={[b.x, WATER_LEVEL - 0.75, b.z]} rotation={[0, b.rot, 0]}>
          <mesh geometry={boat.hull} material={paintMaterial("#3d3128")} />
          <mesh geometry={boat.roof} material={paintMaterial("#b89a5e")} />
        </group>
      ))}
    </group>
  );
}
