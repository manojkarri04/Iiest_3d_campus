"use client";
import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";

export interface HumanoidHandle {
  /** Advance the procedural animation. speed in m/s. */
  animate: (dt: number, speed: number, airborne: boolean, riding?: boolean) => void;
  group: THREE.Group | null;
}

/**
 * Procedural low-poly student. Limbs are pivoted groups so idle / walk / run / jump are
 * blended purely from speed, giving seamless transitions without animation clips.
 * (Swap for a rigged GLB later by replacing this component; the handle API is all the player needs.)
 */
export const Humanoid = forwardRef<HumanoidHandle, { shirt?: string; trousers?: string; skin?: string; hair?: string; backpack?: boolean }>(function Humanoid(
  { shirt = "#2f5d8a", trousers = "#2b2f38", skin = "#a8754f", hair = "#1b1512", backpack = true },
  ref,
) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const kneeL = useRef<THREE.Group>(null);
  const kneeR = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const st = useRef({ phase: 0, blend: 0, air: 0, t: 0, ride: 0 });

  const mats = useMemo(
    () => ({
      shirt: new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 }),
      trousers: new THREE.MeshStandardMaterial({ color: trousers, roughness: 0.9 }),
      skin: new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 }),
      hair: new THREE.MeshStandardMaterial({ color: hair, roughness: 0.9 }),
      shoe: new THREE.MeshStandardMaterial({ color: "#e8e6e0", roughness: 0.8 }),
      bag: new THREE.MeshStandardMaterial({ color: "#3a3f2b", roughness: 0.9 }),
    }),
    [shirt, trousers, skin, hair],
  );

  useImperativeHandle(ref, () => ({
    get group() {
      return root.current;
    },
    animate(dt, speed, airborne, riding = false) {
      const s = st.current;
      s.ride += ((riding ? 1 : 0) - s.ride) * (1 - Math.exp(-6 * dt));
      if (riding) {
        airborne = false;
        speed = 0;
      }
      s.t += dt;
      const k = 1 - Math.exp(-10 * dt);
      const moving = Math.min(1, speed / 3.2);
      s.blend += (moving - s.blend) * k;
      s.air += ((airborne ? 1 : 0) - s.air) * (1 - Math.exp(-14 * dt));
      const run = THREE.MathUtils.clamp((speed - 4) / 3, 0, 1);
      // stride frequency grows sub-linearly with speed, like a real gait
      s.phase += dt * (5.2 + speed * 1.05) * (speed > 0.15 ? 1 : 0);
      const sw = Math.sin(s.phase);
      const amp = (0.55 + run * 0.45) * s.blend;
      const idle = Math.sin(s.t * 1.6) * 0.02 * (1 - s.blend);
      if (legL.current && legR.current && kneeL.current && kneeR.current) {
        legL.current.rotation.x = sw * amp * (1 - s.air) - s.air * 0.5;
        legR.current.rotation.x = -sw * amp * (1 - s.air) + s.air * 0.25;
        kneeL.current.rotation.x = Math.max(0, -Math.cos(s.phase)) * amp * (0.9 + run * 0.7) + s.air * 0.9;
        kneeR.current.rotation.x = Math.max(0, Math.cos(s.phase)) * amp * (0.9 + run * 0.7) + s.air * 0.5;
      }
      if (armL.current && armR.current) {
        armL.current.rotation.x = -sw * amp * 0.85 - s.air * 1.2;
        armR.current.rotation.x = sw * amp * 0.85 - s.air * 1.0;
        armL.current.rotation.z = 0.07 + run * 0.1 + idle;
        armR.current.rotation.z = -0.07 - run * 0.1 - idle;
      }
      if (body.current) {
        body.current.position.y = Math.abs(Math.cos(s.phase)) * 0.045 * s.blend * (1 + run) + idle;
        body.current.rotation.x = run * 0.16 * s.blend + s.air * 0.08;
        body.current.rotation.y = sw * 0.07 * s.blend;
      }
      if (head.current) head.current.rotation.y = -sw * 0.05 * s.blend;
      // ── seated on a broom: knees up astride the shaft, leaning in, both hands forward ──
      if (s.ride > 0.001) {
        const r = s.ride;
        const mix = (a: number, b: number) => a + (b - a) * r;
        const sway = Math.sin(s.t * 2.1) * 0.03;
        if (legL.current && legR.current && kneeL.current && kneeR.current) {
          legL.current.rotation.x = mix(legL.current.rotation.x, -1.0 + sway);
          legR.current.rotation.x = mix(legR.current.rotation.x, -1.0 - sway);
          legL.current.rotation.z = 0.22 * r;
          legR.current.rotation.z = -0.22 * r;
          kneeL.current.rotation.x = mix(kneeL.current.rotation.x, 1.75);
          kneeR.current.rotation.x = mix(kneeR.current.rotation.x, 1.75);
        }
        if (armL.current && armR.current) {
          armL.current.rotation.x = mix(armL.current.rotation.x, -1.05);
          armR.current.rotation.x = mix(armR.current.rotation.x, -1.05);
          armL.current.rotation.z = mix(armL.current.rotation.z, -0.3);
          armR.current.rotation.z = mix(armR.current.rotation.z, 0.3);
        }
        if (body.current) {
          body.current.rotation.x = mix(body.current.rotation.x, 0.5);
          body.current.rotation.y = mix(body.current.rotation.y, 0);
          body.current.position.y = mix(body.current.position.y, -0.12 + sway * 0.4);
        }
        if (head.current) head.current.rotation.x = -0.35 * r;
      } else {
        if (legL.current && legR.current) legL.current.rotation.z = legR.current.rotation.z = 0;
        if (head.current) head.current.rotation.x = 0;
      }
    },
  }));

  return (
    <group ref={root}>
      <group ref={body}>
        {/* torso */}
        <mesh position={[0, 1.2, 0]} material={mats.shirt} castShadow>
          <boxGeometry args={[0.42, 0.56, 0.24]} />
        </mesh>
        <mesh position={[0, 0.9, 0]} material={mats.trousers} castShadow>
          <boxGeometry args={[0.4, 0.2, 0.23]} />
        </mesh>
        {backpack && (
          <mesh position={[0, 1.22, -0.2]} material={mats.bag} castShadow>
            <boxGeometry args={[0.32, 0.42, 0.16]} />
          </mesh>
        )}
        <group ref={head} position={[0, 1.52, 0]}>
          <mesh position={[0, 0.04, 0]} material={mats.skin}>
            <cylinderGeometry args={[0.06, 0.07, 0.1, 8]} />
          </mesh>
          <mesh position={[0, 0.2, 0]} material={mats.skin} castShadow>
            <boxGeometry args={[0.2, 0.24, 0.22]} />
          </mesh>
          <mesh position={[0, 0.3, -0.02]} material={mats.hair}>
            <boxGeometry args={[0.22, 0.1, 0.24]} />
          </mesh>
          <mesh position={[0, 0.2, -0.1]} material={mats.hair}>
            <boxGeometry args={[0.22, 0.2, 0.06]} />
          </mesh>
        </group>
        {(
          [
            [armL, 0.27],
            [armR, -0.27],
          ] as const
        ).map(([r, x]) => (
          <group key={x} ref={r} position={[x, 1.44, 0]}>
            <mesh position={[0, -0.14, 0]} material={mats.shirt} castShadow>
              <boxGeometry args={[0.11, 0.3, 0.12]} />
            </mesh>
            <mesh position={[0, -0.43, 0]} material={mats.skin} castShadow>
              <boxGeometry args={[0.09, 0.3, 0.1]} />
            </mesh>
          </group>
        ))}
        {(
          [
            [legL, kneeL, 0.11],
            [legR, kneeR, -0.11],
          ] as const
        ).map(([r, kr, x]) => (
          <group key={x} ref={r} position={[x, 0.84, 0]}>
            <mesh position={[0, -0.2, 0]} material={mats.trousers} castShadow>
              <boxGeometry args={[0.15, 0.42, 0.16]} />
            </mesh>
            <group ref={kr} position={[0, -0.41, 0]}>
              <mesh position={[0, -0.19, 0]} material={mats.trousers} castShadow>
                <boxGeometry args={[0.13, 0.4, 0.14]} />
              </mesh>
              <mesh position={[0, -0.4, 0.04]} material={mats.shoe} castShadow>
                <boxGeometry args={[0.13, 0.08, 0.26]} />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
});
