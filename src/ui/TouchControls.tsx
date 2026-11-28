"use client";
import { useEffect, useRef, useState } from "react";
import { clamp } from "@/lib/geo";
import { runtime } from "@/state/runtime";
import { useGame } from "@/state/useGame";
import { resumeAudio } from "@/game/env/audio";

/**
 * On-screen controls for phones and tablets: a move stick on the left, drag anywhere else to
 * look, and buttons for jump / broom / interact / map. They drive the same key set and key
 * events as the keyboard, so every game system works unchanged.
 */
const press = (code: string) => window.dispatchEvent(new KeyboardEvent("keydown", { code }));
const hold = (code: string, on: boolean) => {
  if (on) runtime.keys.add(code);
  else runtime.keys.delete(code);
};

function Btn({ label, onTap, holdKey, className = "" }: { label: string; onTap?: () => void; holdKey?: string; className?: string }) {
  return (
    <button
      className={`pointer-events-auto flex h-14 w-14 select-none items-center justify-center rounded-full border border-white/35 bg-black/35 text-[11px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm active:bg-white/30 ${className}`}
      style={{ touchAction: "none" }}
      onPointerDown={(e) => {
        e.preventDefault();
        resumeAudio();
        if (holdKey) hold(holdKey, true);
        onTap?.();
      }}
      onPointerUp={() => holdKey && hold(holdKey, false)}
      onPointerCancel={() => holdKey && hold(holdKey, false)}
      onPointerLeave={() => holdKey && hold(holdKey, false)}
    >
      {label}
    </button>
  );
}

export function TouchControls() {
  const [touch, setTouch] = useState(false);
  const flying = useGame((s) => s.flying);
  const prompt = useGame((s) => s.prompt);
  const dialogue = useGame((s) => s.dialogue);
  const knob = useRef<HTMLDivElement>(null);
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const look = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches || "ontouchstart" in window;
    setTouch(!!coarse);
    // phones get the lighter graphics tier unless the player has chosen one
    const s = useGame.getState();
    if (coarse && s.settings.quality === "auto" && s.tier === "high") s.set({ tier: "medium" });
    return () => ["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "Space", "KeyC"].forEach((k) => runtime.keys.delete(k));
  }, []);
  if (!touch) return null;

  const setStick = (dx: number, dy: number) => {
    const R = 46;
    const l = Math.hypot(dx, dy);
    const k = l > R ? R / l : 1;
    if (knob.current) knob.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    const nx = (dx * k) / R,
      ny = (dy * k) / R;
    hold("KeyW", ny < -0.3);
    hold("KeyS", ny > 0.3);
    hold("KeyA", nx < -0.3);
    hold("KeyD", nx > 0.3);
    hold("ShiftLeft", l > R * 1.25); // push past the rim to sprint / boost
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none" style={{ touchAction: "none" }}>
      {/* look: drag anywhere that is not a control */}
      <div
        className="pointer-events-auto absolute inset-0"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          resumeAudio();
          if (!look.current) look.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const l = look.current;
          if (!l || l.id !== e.pointerId) return;
          const s = useGame.getState();
          const k = 0.0052 * s.settings.sensitivity;
          runtime.camYaw -= (e.clientX - l.x) * k;
          const fp = s.firstPerson || s.photoMode;
          runtime.camPitch = clamp(runtime.camPitch + (e.clientY - l.y) * k * (s.settings.invertY ? -1 : 1), fp ? -1.45 : -0.6, fp ? 1.45 : 1.35);
          l.x = e.clientX;
          l.y = e.clientY;
        }}
        onPointerUp={(e) => look.current?.id === e.pointerId && (look.current = null)}
        onPointerCancel={() => (look.current = null)}
      />
      {/* move stick */}
      <div
        className="pointer-events-auto absolute bottom-8 left-8 h-32 w-32 rounded-full border border-white/30 bg-black/25 backdrop-blur-sm"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          const r = e.currentTarget.getBoundingClientRect();
          stick.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 };
          setStick(e.clientX - stick.current.x, e.clientY - stick.current.y);
        }}
        onPointerMove={(e) => stick.current?.id === e.pointerId && setStick(e.clientX - stick.current.x, e.clientY - stick.current.y)}
        onPointerUp={() => {
          stick.current = null;
          setStick(0, 0);
        }}
        onPointerCancel={() => {
          stick.current = null;
          setStick(0, 0);
        }}
      >
        <div ref={knob} className="absolute left-1/2 top-1/2 -ml-7 -mt-7 h-14 w-14 rounded-full bg-white/45" />
      </div>
      {/* actions */}
      <div className="absolute bottom-8 right-6 grid grid-cols-2 gap-3">
        <Btn label={flying ? "Land" : "Broom"} onTap={() => press("KeyB")} />
        <Btn label="Map" onTap={() => press("KeyM")} />
        {flying ? <Btn label="Down" holdKey="KeyC" /> : <Btn label={dialogue ? "Next" : "Use"} onTap={() => press("KeyE")} className={prompt || dialogue ? "border-amber-300 bg-amber-500/50" : ""} />}
        <Btn label={flying ? "Up" : "Jump"} holdKey="Space" />
      </div>
      <div className="absolute right-6 top-5 flex gap-3">
        <Btn label="View" onTap={() => press("KeyF")} className="h-11 w-11" />
        <Btn label="II" onTap={() => useGame.getState().set({ paused: true })} className="h-11 w-11" />
      </div>
    </div>
  );
}
