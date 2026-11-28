"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { clamp } from "@/lib/geo";
import { runtime } from "@/state/runtime";
import { useGame } from "@/state/useGame";

/** Free-fly camera for screenshots. WASD move, Q/E down/up, Shift fast, wheel = zoom, Enter = capture. */
export function PhotoMode() {
  const active = useGame((s) => s.photoMode);
  const { camera, gl, scene } = useThree();
  const fov = useRef(55);

  useEffect(() => {
    if (!active) return;
    const cam = camera as THREE.PerspectiveCamera;
    fov.current = cam.fov;
    // start from the current view direction
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    runtime.camYaw = Math.atan2(dir.x, dir.z);
    runtime.camPitch = -Math.asin(clamp(dir.y, -1, 1));
    const onWheel = (e: WheelEvent) => {
      fov.current = clamp(fov.current + Math.sign(e.deltaY) * 3, 15, 100);
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => window.removeEventListener("wheel", onWheel);
  }, [active, camera]);

  // priority 1 would take over rendering, so stay at default priority and render-on-demand for captures
  useFrame((_, rawDt) => {
    if (!active) return;
    const dt = Math.min(rawDt, 0.05);
    const cam = camera as THREE.PerspectiveCamera;
    const k = runtime.keys;
    const yaw = runtime.camYaw,
      pitch = runtime.camPitch;
    const f = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const r = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    const speed = (k.has("ShiftLeft") ? 40 : 10) * dt;
    if (k.has("KeyW")) cam.position.addScaledVector(f, speed);
    if (k.has("KeyS")) cam.position.addScaledVector(f, -speed);
    if (k.has("KeyD")) cam.position.addScaledVector(r, speed);
    if (k.has("KeyA")) cam.position.addScaledVector(r, -speed);
    if (k.has("KeyE")) cam.position.y += speed;
    if (k.has("KeyQ")) cam.position.y -= speed;
    if (!useGame.getState().inside) cam.position.y = clamp(cam.position.y, 0.4, 400);
    cam.lookAt(cam.position.clone().add(f));
    if (Math.abs(cam.fov - fov.current) > 0.01) {
      cam.fov += (fov.current - cam.fov) * (1 - Math.exp(-10 * dt));
      cam.updateProjectionMatrix();
    }
    if (runtime.captureRequested) {
      runtime.captureRequested = false;
      try {
        gl.render(scene, cam); // make sure the drawing buffer holds this exact frame
        gl.domElement.toBlob((blob) => {
          if (!blob) return;
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `iiest-shibpur-${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
          useGame.getState().showToast("Screenshot saved");
        }, "image/png");
      } catch {
        useGame.getState().showToast("Could not capture screenshot");
      }
    }
  });
  return null;
}
