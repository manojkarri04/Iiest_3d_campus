"use client";
import { forwardRef, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { runtime } from "@/state/runtime";
import { useGame } from "@/state/useGame";

/** The broomstick itself; parented to the player so it banks and pitches with the rider. */
export const Broom = forwardRef<THREE.Group>(function Broom(_, ref) {
  const mats = useMemo(
    () => ({
      shaft: new THREE.MeshStandardMaterial({ color: "#5a3b22", roughness: 0.55 }),
      twigs: new THREE.MeshStandardMaterial({ color: "#a3814a", roughness: 0.95, flatShading: true }),
      bind: new THREE.MeshStandardMaterial({ color: "#2c2118", roughness: 0.7 }),
    }),
    [],
  );
  return (
    <group ref={ref} position={[0, 0.74, 0]} visible={false}>
      {/* slightly bowed handle */}
      <mesh position={[0, 0.02, 0.45]} rotation={[Math.PI / 2 - 0.03, 0, 0]} material={mats.shaft} castShadow>
        <cylinderGeometry args={[0.022, 0.03, 1.7, 7]} />
      </mesh>
      <mesh position={[0, 0, -0.52]} rotation={[Math.PI / 2, 0, 0]} material={mats.bind}>
        <cylinderGeometry args={[0.065, 0.05, 0.14, 8]} />
      </mesh>
      {/* bristles: a ragged bundle of twigs */}
      <mesh position={[0, 0, -0.98]} rotation={[-Math.PI / 2, 0, 0]} material={mats.twigs} castShadow>
        <coneGeometry args={[0.2, 0.9, 9, 3]} />
      </mesh>
      <mesh position={[0, -0.02, -1.1]} rotation={[-Math.PI / 2 + 0.12, 0, 0.5]} material={mats.twigs}>
        <coneGeometry args={[0.15, 0.75, 6, 2]} />
      </mesh>
    </group>
  );
});

const N = 140;

/** Faint motes of light shed by the bristles. World-space, so they hang in the air behind you. */
export function BroomTrail() {
  const ref = useRef<THREE.Points>(null);
  const data = useMemo(() => {
    const pos = new Float32Array(N * 3).fill(-999);
    const col = new Float32Array(N * 3);
    const vel = new Float32Array(N * 3);
    const life = new Float32Array(N);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return { pos, col, vel, life, geo, next: 0, acc: 0 };
  }, []);
  const mat = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const x = c.getContext("2d")!;
    const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,230,170,0.5)");
    g.addColorStop(1, "rgba(255,220,150,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 32, 32);
    return new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.22, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const flying = useGame.getState().flying;
    const p = runtime.player;
    const d = data;
    if (flying) {
      // emission rate rises with airspeed; a slow shimmer even when hovering
      d.acc += dt * (5 + runtime.flightSpeed * 1.6);
      while (d.acc > 1) {
        d.acc -= 1;
        const i = d.next;
        d.next = (d.next + 1) % N;
        const bx = p.x - Math.sin(p.yaw) * 1.25,
          bz = p.z - Math.cos(p.yaw) * 1.25;
        d.pos[i * 3] = bx + (Math.random() - 0.5) * 0.3;
        d.pos[i * 3 + 1] = p.y + 0.72 + (Math.random() - 0.5) * 0.3;
        d.pos[i * 3 + 2] = bz + (Math.random() - 0.5) * 0.3;
        d.vel[i * 3] = (Math.random() - 0.5) * 0.5;
        d.vel[i * 3 + 1] = -0.15 - Math.random() * 0.4;
        d.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
        d.life[i] = 1;
      }
    }
    let alive = false;
    for (let i = 0; i < N; i++) {
      if (d.life[i] <= 0) continue;
      alive = true;
      d.life[i] -= dt / 1.3;
      d.pos[i * 3] += d.vel[i * 3] * dt;
      d.pos[i * 3 + 1] += d.vel[i * 3 + 1] * dt;
      d.pos[i * 3 + 2] += d.vel[i * 3 + 2] * dt;
      const k = Math.max(0, d.life[i]) ** 1.5 * 0.85;
      d.col[i * 3] = k;
      d.col[i * 3 + 1] = k * 0.74;
      d.col[i * 3 + 2] = k * 0.4;
      if (d.life[i] <= 0) d.pos[i * 3 + 1] = -999;
    }
    if (ref.current) ref.current.visible = alive || flying;
    d.geo.attributes.position.needsUpdate = true;
    d.geo.attributes.color.needsUpdate = true;
  });
  return <points ref={ref} geometry={data.geo} material={mat} frustumCulled={false} />;
}
