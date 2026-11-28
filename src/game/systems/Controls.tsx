"use client";
import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { clamp } from "@/lib/geo";
import { runtime } from "@/state/runtime";
import { inputBlocked, useGame } from "@/state/useGame";
import { resumeAudio } from "@/game/env/audio";

/** Nearest interactable in range, for the current space. */
export function nearestInteractable() {
  const { inside } = useGame.getState();
  const p = runtime.player;
  let best = null as null | (typeof runtime.interactables extends Map<string, infer V> ? V : never);
  let bd = Infinity;
  for (const it of runtime.interactables.values()) {
    if (it.space !== inside) continue;
    const d = Math.hypot(it.x - p.x, it.z - p.z, (it.y - p.y) * 0.5);
    if (d < it.radius && d < bd) {
      bd = d;
      best = it;
    }
  }
  return best;
}

/** Keyboard + mouse wiring. Mouse look works with pointer lock, or by dragging if lock is unavailable. */
export function Controls() {
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    const el = gl.domElement;
    let dragging = false;
    let lockLostAt = 0;

    const lock = () => {
      const s = useGame.getState();
      if (s.phase !== "playing" || s.paused || s.mapOpen) return;
      resumeAudio();
      try {
        const p = el.requestPointerLock?.() as unknown as Promise<void> | undefined;
        p?.catch?.(() => {});
      } catch {
        /* pointer lock unavailable – drag-look fallback still works */
      }
    };
    const onDown = (e: MouseEvent) => {
      dragging = true;
      if (e.button === 0) lock();
    };
    const onUp = () => (dragging = false);
    const onMove = (e: MouseEvent) => {
      const locked = document.pointerLockElement === el;
      if (!locked && !dragging) return;
      const s = useGame.getState();
      if (s.phase !== "playing" || s.paused || s.mapOpen) return;
      const k = 0.0024 * s.settings.sensitivity;
      runtime.camYaw -= e.movementX * k;
      const dy = e.movementY * k * (s.settings.invertY ? -1 : 1);
      const fp = s.firstPerson || s.photoMode;
      runtime.camPitch = clamp(runtime.camPitch + dy, fp ? -1.45 : -0.6, fp ? 1.45 : 1.35);
    };
    const onWheel = (e: WheelEvent) => {
      const s = useGame.getState();
      if (inputBlocked() || s.firstPerson || s.photoMode) return;
      s.setSetting("camDistance", clamp(s.settings.camDistance + Math.sign(e.deltaY) * 0.5, 2.5, 14));
    };
    const onLockChange = () => {
      const locked = document.pointerLockElement === el;
      const s = useGame.getState();
      s.set({ pointerLocked: locked });
      if (!locked) lockLostAt = performance.now();
      // The browser consumes Esc to release the pointer, so treat a lost lock as "pause".
      if (!locked && s.phase === "playing" && !s.mapOpen && !s.paused && !s.fade) s.set({ paused: true, photoMode: false });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      const s = useGame.getState();
      if (s.phase !== "playing") return;
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"].includes(e.code)) e.preventDefault();
      // while flying, Ctrl is "descend": stop Ctrl+S / Ctrl+D etc. from triggering browser shortcuts
      if (s.flying && e.ctrlKey) e.preventDefault();
      runtime.keys.add(e.code);
      if (e.repeat) return;
      switch (e.code) {
        case "Escape":
          if (s.mapOpen) s.set({ mapOpen: false });
          else if (s.infoCard) s.set({ infoCard: null });
          else if (s.photoMode) s.set({ photoMode: false });
          else if (performance.now() - lockLostAt > 250) s.set({ paused: !s.paused });
          break;
        case "KeyM":
          if (s.paused || s.photoMode) break;
          s.set({ mapOpen: !s.mapOpen });
          if (!s.mapOpen) document.exitPointerLock?.();
          break;
        case "KeyF":
          if (!inputBlocked() && !s.photoMode && !s.flying) s.set({ firstPerson: !s.firstPerson });
          break;
        case "KeyB":
          if (inputBlocked() || s.photoMode || s.dialogue) break;
          if (s.inside) s.showToast("Brooms are for the open air — step outside first");
          else if (s.flying) runtime.dismountRequested = true;
          else {
            s.set({ flying: true, firstPerson: false, infoCard: null });
            s.showToast("Broomstick summoned — Space up · Ctrl/C down · Shift boost");
          }
          break;
        case "KeyP":
          if (!inputBlocked()) s.set({ photoMode: !s.photoMode, infoCard: null });
          break;
        case "KeyE": {
          if (inputBlocked() || s.photoMode || s.flying) break;
          if (s.dialogue) s.advanceDialogue();
          else if (s.infoCard) s.set({ infoCard: null });
          else nearestInteractable()?.action();
          break;
        }
        case "Enter":
          if (s.photoMode) runtime.captureRequested = true;
          break;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => runtime.keys.delete(e.code);
    const onBlur = () => runtime.keys.clear();

    el.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup", onUp);
    window.addEventListener("mousemove", onMove);
    el.addEventListener("wheel", onWheel, { passive: true });
    document.addEventListener("pointerlockchange", onLockChange);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      el.removeEventListener("mousedown", onDown);
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("mousemove", onMove);
      el.removeEventListener("wheel", onWheel);
      document.removeEventListener("pointerlockchange", onLockChange);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [gl]);

  return null;
}
