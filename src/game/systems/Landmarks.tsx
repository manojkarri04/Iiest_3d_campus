"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { LANDMARKS, landmarkById } from "@/data/landmarks";
import { ENTRANCES, blocked } from "@/lib/placement";
import { registerInteractable, runtime } from "@/state/runtime";
import { useGame } from "@/state/useGame";
import { INTERIORS } from "@/game/world/Interiors";
import { nearestInteractable } from "./Controls";
import { M } from "@/game/world/materials";

/** Plaque position: just beside the arrival point, off the road where possible. */
const PLAQUES = LANDMARKS.map((lm) => {
  let [x, z] = lm.arrival ?? lm.position;
  const dx = lm.position[0] - x,
    dz = lm.position[1] - z;
  const l = Math.hypot(dx, dz) || 1;
  // step sideways (right of the approach direction) until clear
  for (let k = 2; k <= 9; k += 1) {
    const cx = x + (dz / l) * k + (dx / l) * 1.5,
      cz = z - (dx / l) * k + (dz / l) * 1.5;
    if (!blocked(cx, cz, { building: 0.8, road: 0.5 })) {
      x = cx;
      z = cz;
      break;
    }
  }
  return { lm, x, z, yaw: Math.atan2(-dx, -dz) + Math.PI };
});

/**
 * Landmark gameplay: discovery on approach, info plaques, door interactions,
 * the interaction prompt, and the waypoint beacon.
 */
export function LandmarkSystems() {
  const waypoint = useGame((s) => s.waypoint);
  const routeTarget = useGame((s) => s.routeTarget);
  const beam = useRef<THREE.Mesh>(null);
  const acc = useRef(0);

  useEffect(() => {
    const offs: (() => void)[] = [];
    for (const { lm, x, z } of PLAQUES) {
      offs.push(registerInteractable({ id: `info-${lm.id}`, x, y: 0, z, radius: 3.2, space: null, label: `Read about ${lm.name}`, action: () => useGame.getState().set({ infoCard: lm.id }) }));
      if (lm.interior) {
        const def = INTERIORS[lm.interior];
        const e = ENTRANCES.get(def.building);
        if (!e) continue;
        offs.push(
          registerInteractable({
            id: `enter-${lm.id}`,
            x: e.pos[0] + e.normal[0] * 1.6,
            y: 0,
            z: e.pos[1] + e.normal[1] * 1.6,
            radius: 3.4,
            space: null,
            label: `Enter ${def.title}`,
            action: () => useGame.getState().travelTo(def.origin[0] + def.spawn[0], def.origin[1] + def.spawn[1] + 0.3, def.origin[2] + def.spawn[2], def.yaw, lm.interior!),
          }),
        );
      }
    }
    return () => offs.forEach((f) => f());
  }, []);

  useFrame((state, dt) => {
    if (beam.current) {
      const m = beam.current.material as THREE.MeshBasicMaterial;
      m.opacity = 0.22 + Math.sin(state.clock.elapsedTime * 3) * 0.08;
    }
    acc.current += dt;
    if (acc.current < 0.15) return;
    acc.current = 0;
    const g = useGame.getState();
    if (g.phase !== "playing") return;
    // interaction prompt
    const it = g.dialogue || g.infoCard || g.photoMode || g.flying ? null : nearestInteractable();
    const label = it?.label ?? null;
    if (label !== g.prompt) g.set({ prompt: label });
    if (g.inside) {
      if (g.nearLandmark) g.set({ nearLandmark: null });
      return;
    }
    // discovery + "you are near" label
    const p = runtime.player;
    let near: string | null = null;
    let best = Infinity;
    for (const lm of LANDMARKS) {
      const d = Math.hypot(lm.position[0] - p.x, lm.position[1] - p.z);
      if (d < lm.discoverRadius) {
        if (!g.discovered[lm.id]) g.discover(lm.id);
        if (d / lm.discoverRadius < best) {
          best = d / lm.discoverRadius;
          near = lm.id;
        }
      }
    }
    if (near !== g.nearLandmark) g.set({ nearLandmark: near });
    if (g.routeTarget) {
      if (Math.hypot(g.routeTarget.position[0] - p.x, g.routeTarget.position[1] - p.z) < 10) {
        const name = g.routeTarget.name;
        g.set({ routeTarget: null, waypoint: null });
        g.showToast(`Arrived: ${name}`);
      }
    } else if (g.waypoint) {
      const w = landmarkById(g.waypoint);
      if (w && Math.hypot(w.position[0] - p.x, w.position[1] - p.z) < 18) {
        g.set({ waypoint: null });
        g.showToast(`Arrived: ${w.name}`);
      }
    }
  });

  const plaqueGeo = useMemo(() => new THREE.BoxGeometry(0.9, 0.06, 0.6), []);
  const postGeo = useMemo(() => new THREE.BoxGeometry(0.12, 0.9, 0.12), []);
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: "#b08d3c", metalness: 0.8, roughness: 0.35, emissive: "#5a4210", emissiveIntensity: 0.5 }), []);
  const wp = routeTarget ?? (waypoint ? landmarkById(waypoint) : null);

  return (
    <group>
      {PLAQUES.map(({ lm, x, z, yaw }) => (
        <group key={lm.id} position={[x, 0, z]} rotation={[0, yaw, 0]}>
          <mesh geometry={postGeo} material={M.iron} position={[0, 0.45, 0]} castShadow />
          <mesh geometry={plaqueGeo} material={brass} position={[0, 0.95, 0]} rotation={[-0.6, 0, 0]} castShadow />
        </group>
      ))}
      {wp && (
        <mesh ref={beam} position={[wp.position[0], 60, wp.position[1]]}>
          <cylinderGeometry args={[1.6, 1.6, 120, 16, 1, true]} />
          <meshBasicMaterial color="#22c55e" transparent opacity={0.25} depthWrite={false} side={THREE.DoubleSide} fog={false} />
        </mesh>
      )}
    </group>
  );
}
