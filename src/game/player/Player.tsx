"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { CapsuleCollider, RapierCollider, RapierRigidBody, RigidBody, useRapier } from "@react-three/rapier";
import { clamp, damp, dampAngle } from "@/lib/geo";
import { landmarkById } from "@/data/landmarks";
import { runtime } from "@/state/runtime";
import { inputBlocked, useGame } from "@/state/useGame";
import { footstep } from "@/game/env/audio";
import { Humanoid, HumanoidHandle } from "./Humanoid";
import { Broom, BroomTrail } from "./Broom";

const WALK = 3.8;
const SPRINT = 7.6;
const JUMP = 7.4;
const GRAVITY = -22;
const HALF_H = 0.5;
const RADIUS = 0.32;
const CENTER_Y = HALF_H + RADIUS; // capsule centre above feet
// ── broom flight tuning ──
const CRUISE = 17; // m/s  (~60 km/h)
const BOOST = 38; // m/s  (~135 km/h)
const CLIMB = 9;
const CEILING = 180;
const FLY_BOUNDS = { minX: -640, maxX: 740, minZ: -340, maxZ: 440 };

const spawn = (() => {
  const gate = landmarkById("first-gate")!;
  const clock = landmarkById("clock-tower")!;
  // a few steps inside the First Gate, looking towards the Clock Tower
  const dx = clock.position[0] - gate.position[0],
    dz = clock.position[1] - gate.position[1];
  const l = Math.hypot(dx, dz);
  return { x: gate.position[0] + (dx / l) * 14, z: gate.position[1] + (dz / l) * 14, yaw: Math.atan2(dx, dz) };
})();

export function Player() {
  const { world, rapier } = useRapier();
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);
  const model = useRef<HumanoidHandle>(null);
  const visual = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;

  // Created in an effect (not useMemo) so React StrictMode's mount/unmount/mount cycle
  // never leaves us holding a controller that was already freed.
  const controllerRef = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  useEffect(() => {
    const c = world.createCharacterController(0.04);
    c.enableAutostep(0.45, 0.2, true);
    c.enableSnapToGround(0.35);
    c.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    c.setMinSlopeSlideAngle((35 * Math.PI) / 180);
    c.setApplyImpulsesToDynamicBodies(true);
    controllerRef.current = c;
    return () => {
      controllerRef.current = null;
      world.removeCharacterController(c);
    };
  }, [world]);

  const s = useRef({ vx: 0, vz: 0, vy: 0, yaw: spawn.yaw, grounded: false, camDist: 5.5, stepAcc: 0, coyote: 0, jumpHeld: false, init: false, wasFlying: false, takeoff: 0, bank: 0, pitch: 0, fovKick: 0, t: 0 });
  const broom = useRef<THREE.Group>(null);
  const tmp = useMemo(() => ({ target: new THREE.Vector3(), cam: new THREE.Vector3(), dir: new THREE.Vector3(), look: new THREE.Vector3() }), []);

  useEffect(() => {
    runtime.camYaw = spawn.yaw;
    runtime.camPitch = 0.22;
  }, []);

  useFrame((_, rawDt) => {
    const rb = body.current;
    const col = collider.current;
    const controller = controllerRef.current;
    if (!rb || !col || !controller) return;
    const dt = Math.min(rawDt, 1 / 20);
    const st = s.current;
    const game = useGame.getState();
    const settings = game.settings;

    // ── teleport (fast travel, entering/leaving interiors) ──
    if (runtime.pendingTeleport) {
      const t = runtime.pendingTeleport;
      runtime.pendingTeleport = null;
      rb.setTranslation({ x: t.x, y: t.y + CENTER_Y, z: t.z }, true);
      rb.setNextKinematicTranslation({ x: t.x, y: t.y + CENTER_Y, z: t.z });
      st.vx = st.vz = st.vy = 0;
      if (t.yaw !== undefined) {
        st.yaw = t.yaw;
        runtime.camYaw = t.yaw;
        runtime.camPitch = 0.18;
      }
      st.camDist = 1;
    }

    const pos = rb.translation();
    const frozen = inputBlocked() || game.photoMode || !!game.dialogue;
    const keys = runtime.keys;

    // ── desired horizontal velocity, relative to the camera ──
    let ix = 0,
      iz = 0;
    if (!frozen) {
      if (keys.has("KeyW") || keys.has("ArrowUp")) iz += 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) iz -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) ix += 1;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) ix -= 1;
    }
    const il = Math.hypot(ix, iz);
    const sprint = !frozen && (keys.has("ShiftLeft") || keys.has("ShiftRight"));
    const maxSpeed = sprint ? SPRINT : WALK;
    const cy = runtime.camYaw;
    const fx = Math.sin(cy),
      fz = Math.cos(cy);
    let tx = 0,
      tz = 0;
    if (il > 0) {
      const nx = ix / il,
        nz = iz / il;
      tx = (fx * nz - fz * nx) * maxSpeed;
      tz = (fz * nz + fx * nx) * maxSpeed;
    }
    const pvx = st.vx,
      pvz = st.vz;
    const accel = st.grounded ? (il > 0 ? 9 : 12) : 2.2;
    st.vx = damp(st.vx, tx, accel, dt);
    st.vz = damp(st.vz, tz, accel, dt);

    // Physics is paused in menus: simulating here would queue up a fall that is applied
    // in one lump on resume (and push the capsule through the floor).
    const simulate = game.phase === "playing" && !game.paused;
    let m = { x: 0, y: 0, z: 0 };
    let nx = pos.x,
      ny = pos.y,
      nz = pos.z;
    // ── mounting / dismounting the broom ──
    if (game.flying && !st.wasFlying) {
      st.wasFlying = true;
      st.takeoff = 0.75;
      st.vy = 0;
      controller.disableSnapToGround();
    }
    if (runtime.dismountRequested) {
      runtime.dismountRequested = false;
      if (game.flying) {
        const hit = world.castRay(new rapier.Ray(pos, { x: 0, y: -1, z: 0 }), 400, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, rb);
        const gap = hit ? hit.timeOfImpact - CENTER_Y : Infinity;
        if (gap < 3.5) game.set({ flying: false });
        else game.showToast(`Too high to hop off (${Math.round(gap)} m) — descend with Ctrl or C first`);
      }
    }
    if (!game.flying && st.wasFlying) {
      st.wasFlying = false;
      controller.enableSnapToGround(0.35);
      st.vy = Math.min(st.vy, 0);
    }
    st.t += dt;
    let flightSpeed = 0;
    if (simulate && game.flying) {
      // ── broom flight: velocity eases towards the commanded velocity, so the broom carries
      //    momentum through turns and coasts when you let go ──
      const top = sprint ? BOOST : CRUISE;
      const fxv = il > 0 ? (tx / maxSpeed) * top : 0,
        fzv = il > 0 ? (tz / maxSpeed) * top : 0;
      const resp = il > 0 ? (sprint ? 1.5 : 2.0) : 0.9;
      // undo the walking easing applied above, then apply flight easing
      st.vx = damp(pvx, fxv, resp, dt);
      st.vz = damp(pvz, fzv, resp, dt);
      const upKey = !frozen && keys.has("Space") ? 1 : 0;
      const downKey = !frozen && (keys.has("ControlLeft") || keys.has("ControlRight") || keys.has("KeyC")) ? 1 : 0;
      let tvy = (upKey - downKey) * (sprint ? CLIMB * 1.5 : CLIMB);
      if (st.takeoff > 0) {
        st.takeoff -= dt;
        tvy = Math.max(tvy, 3.4); // lift off the ground on mounting
      }
      st.vy = damp(st.vy, tvy, 3.0, dt);
      const hover = Math.sin(st.t * 1.7) * 0.12 * Math.max(0, 1 - Math.hypot(st.vx, st.vz) / 6);
      const want = { x: st.vx * dt, y: (st.vy + hover) * dt, z: st.vz * dt };
      controller.computeColliderMovement(col, want, rapier.QueryFilterFlags.EXCLUDE_SENSORS);
      m = controller.computedMovement();
      // hitting a wall, roof or tree bleeds off the blocked part of the momentum
      if (Math.abs(m.x - want.x) > 1e-4) st.vx = damp(st.vx, m.x / dt, 12, dt);
      if (Math.abs(m.z - want.z) > 1e-4) st.vz = damp(st.vz, m.z / dt, 12, dt);
      if (Math.abs(m.y - want.y) > 1e-4) st.vy = damp(st.vy, m.y / dt, 12, dt);
      st.grounded = false;
      nx = pos.x + m.x;
      ny = Math.min(pos.y + m.y, CEILING);
      nz = pos.z + m.z;
      if (nx < FLY_BOUNDS.minX || nx > FLY_BOUNDS.maxX) st.vx = 0;
      if (nz < FLY_BOUNDS.minZ || nz > FLY_BOUNDS.maxZ) st.vz = 0;
      nx = clamp(nx, FLY_BOUNDS.minX, FLY_BOUNDS.maxX);
      nz = clamp(nz, FLY_BOUNDS.minZ, FLY_BOUNDS.maxZ);
      rb.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
      flightSpeed = Math.hypot(st.vx, st.vy, st.vz);
      // heading follows the velocity; bank into turns, pitch with climb/dive and acceleration
      const hs = Math.hypot(st.vx, st.vz);
      const prevYaw = st.yaw;
      st.yaw = dampAngle(st.yaw, hs > 1.2 ? Math.atan2(st.vx, st.vz) : cy, hs > 1.2 ? 5 : 2.5, dt);
      let dy = st.yaw - prevYaw;
      if (dy > Math.PI) dy -= Math.PI * 2;
      if (dy < -Math.PI) dy += Math.PI * 2;
      st.bank = damp(st.bank, clamp((-dy / dt) * 0.42 * Math.min(1, hs / 10), -0.9, 0.9), 4, dt);
      st.pitch = damp(st.pitch, clamp(-st.vy * 0.045 + (hs / BOOST) * 0.22, -0.55, 0.6), 4, dt);
    } else if (simulate) {
      // ── jump & gravity ──
      st.coyote = st.grounded ? 0.12 : Math.max(0, st.coyote - dt);
      const wantJump = !frozen && keys.has("Space");
      if (wantJump && !st.jumpHeld && st.coyote > 0) {
        st.vy = JUMP;
        st.coyote = 0;
        st.grounded = false;
      }
      st.jumpHeld = wantJump;
      st.vy = st.grounded && st.vy <= 0 ? -2 : Math.max(-40, st.vy + GRAVITY * dt);

      // ── collide & slide through Rapier's character controller ──
      controller.computeColliderMovement(col, { x: st.vx * dt, y: st.vy * dt, z: st.vz * dt }, rapier.QueryFilterFlags.EXCLUDE_SENSORS);
      m = controller.computedMovement();
      const wasGrounded = st.grounded;
      st.grounded = controller.computedGrounded();
      if (st.vy > 0 && m.y < st.vy * dt * 0.5) st.vy = 0; // bumped head
      if (st.grounded && !wasGrounded && st.vy < -6) footstep(1);
      nx = pos.x + m.x;
      ny = pos.y + m.y;
      nz = pos.z + m.z;
      if (ny < -30) {
        // safety net: never fall out of the world
        nx = spawn.x;
        ny = CENTER_Y + 0.5;
        nz = spawn.z;
        st.vy = 0;
      }
      rb.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    }

    const speed = Math.hypot(m.x, m.z) / dt;
    const feetY = ny - CENTER_Y;

    // ── facing ──
    if (game.flying) {
      /* heading handled by the flight model */
    } else {
      st.bank = damp(st.bank, 0, 8, dt);
      st.pitch = damp(st.pitch, 0, 8, dt);
      if (game.firstPerson) st.yaw = cy;
      else if (il > 0 && speed > 0.2) st.yaw = dampAngle(st.yaw, Math.atan2(st.vx, st.vz), 12, dt);
    }
    runtime.flightSpeed = flightSpeed;

    runtime.player.x = nx;
    runtime.player.y = feetY;
    runtime.player.z = nz;
    runtime.player.yaw = st.yaw;
    runtime.player.speed = speed;
    runtime.player.grounded = st.grounded;

    if (visual.current) {
      visual.current.position.set(nx, feetY, nz);
      visual.current.rotation.set(st.pitch, st.yaw, st.bank, "YXZ");
      visual.current.visible = !game.firstPerson || game.photoMode || game.flying;
    }
    if (broom.current) broom.current.visible = game.flying;
    model.current?.animate(dt, speed, !st.grounded, game.flying);

    // footsteps synced to stride
    if (st.grounded && speed > 0.8 && !game.flying) {
      st.stepAcc += dt * (1.6 + speed * 0.33);
      if (st.stepAcc > 1) {
        st.stepAcc = 0;
        footstep(sprint ? 0.9 : 0.6);
      }
    }

    if (game.photoMode) return; // free camera owns the view

    // ── camera ──
    // the view widens a little at speed – cheap, effective sense of velocity
    st.fovKick = damp(st.fovKick, game.flying ? Math.min(1, flightSpeed / BOOST) * 16 : 0, 3, dt);
    const fov = settings.fov + st.fovKick;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const pitch = runtime.camPitch;
    if (game.firstPerson && !game.flying) {
      const bob = st.grounded ? Math.sin(performance.now() * 0.001 * (6 + speed)) * 0.025 * Math.min(1, speed / 4) : 0;
      camera.position.set(nx + fx * 0.12, feetY + 1.66 + bob, nz + fz * 0.12);
      tmp.look.set(nx + fx * Math.cos(pitch) * 10, feetY + 1.66 - Math.sin(pitch) * 10, nz + fz * Math.cos(pitch) * 10);
      camera.lookAt(tmp.look);
    } else {
      const inside = !!game.inside;
      const want = inside ? Math.min(settings.camDistance, 3.4) : game.flying ? settings.camDistance * 1.25 + 2.5 + flightSpeed * 0.07 : settings.camDistance;
      tmp.target.set(nx, feetY + 1.55, nz);
      tmp.dir.set(-fx * Math.cos(pitch), Math.sin(pitch), -fz * Math.cos(pitch)).normalize();
      // keep the camera out of walls: cast from the head towards the wanted position
      const ray = new rapier.Ray(tmp.target, tmp.dir);
      const hit = world.castRay(ray, want + 0.3, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, rb);
      const allowed = hit ? clamp(hit.timeOfImpact - 0.3, 0.5, want) : want;
      st.camDist = allowed < st.camDist ? allowed : damp(st.camDist, allowed, 5, dt);
      tmp.cam.copy(tmp.target).addScaledVector(tmp.dir, st.camDist);
      if (tmp.cam.y < 0.25 && !inside) tmp.cam.y = 0.25;
      if (!st.init) {
        camera.position.copy(tmp.cam);
        st.init = true;
      }
      // light smoothing gives the follow camera a little weight without lagging mouse look
      camera.position.lerp(tmp.cam, 1 - Math.exp(-(game.flying ? 9 : 28) * dt));
      camera.lookAt(tmp.target);
    }
  });

  return (
    <>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[spawn.x, CENTER_Y + 0.06, spawn.z]} enabledRotations={[false, false, false]}>
        <CapsuleCollider ref={collider} args={[HALF_H, RADIUS]} />
      </RigidBody>
      <group ref={visual}>
        <Humanoid ref={model} />
        <Broom ref={broom} />
      </group>
      <BroomTrail />
    </>
  );
}
