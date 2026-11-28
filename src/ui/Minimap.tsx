"use client";
import { useEffect, useRef } from "react";
import { LANDMARKS, landmarkById } from "@/data/landmarks";
import { runtime } from "@/state/runtime";
import { useGame } from "@/state/useGame";
import { MAP, staticMap, toMap } from "./mapCanvas";

const SIZE = 184;
const RANGE = 140; // metres from centre to edge

export function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = SIZE * dpr;
    const ctx = canvas.getContext("2d")!;
    const map = staticMap();
    let raf = 0;
    let last = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 50) return;
      last = now;
      const s = useGame.getState();
      const p = runtime.player;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.save();
      ctx.beginPath();
      ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#1b2418";
      ctx.fillRect(0, 0, SIZE, SIZE);
      const k = SIZE / 2 / RANGE; // px per metre
      if (!s.inside) {
        const [mx, my] = toMap(p.x, p.z);
        const src = RANGE * MAP.scale;
        ctx.drawImage(map, mx - src, my - src, src * 2, src * 2, 0, 0, SIZE, SIZE);
        const rel = (x: number, z: number) => [SIZE / 2 + (x - p.x) * k, SIZE / 2 + (z - p.z) * k] as const;
        // students
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        for (const n of runtime.npcs) {
          const [x, y] = rel(n.x, n.z);
          if (x < 0 || y < 0 || x > SIZE || y > SIZE) continue;
          ctx.fillRect(x - 1, y - 1, 2, 2);
        }
        // landmarks (clamped to the rim when out of range)
        for (const lm of LANDMARKS) {
          const isWp = s.waypoint === lm.id;
          if (!s.discovered[lm.id] && !isWp) continue;
          let [x, y] = rel(lm.position[0], lm.position[1]);
          const dx = x - SIZE / 2,
            dy = y - SIZE / 2;
          const d = Math.hypot(dx, dy);
          const rim = SIZE / 2 - 9;
          if (d > rim) {
            if (!isWp) continue;
            x = SIZE / 2 + (dx / d) * rim;
            y = SIZE / 2 + (dy / d) * rim;
          }
          ctx.beginPath();
          ctx.arc(x, y, isWp ? 5 : 3.2, 0, Math.PI * 2);
          ctx.fillStyle = isWp ? "#ffd166" : "#f4efe1";
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = "#1a1510";
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = "rgba(244,239,225,0.8)";
        ctx.font = "12px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillText("Indoors", SIZE / 2, SIZE / 2 - 14);
      }
      // player arrow
      ctx.translate(SIZE / 2, SIZE / 2);
      ctx.rotate(Math.PI - (s.firstPerson ? runtime.camYaw : p.yaw));
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(5.5, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-5.5, 6);
      ctx.closePath();
      ctx.fillStyle = "#ff5a4f";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#fff";
      ctx.stroke();
      ctx.restore();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const waypoint = useGame((s) => s.waypoint);
  const wp = waypoint ? landmarkById(waypoint) : null;
  return (
    <div className="pointer-events-none absolute left-5 top-5 select-none">
      <div className="relative rounded-full border border-white/25 bg-black/40 p-[3px] shadow-[0_6px_30px_rgba(0,0,0,0.45)] backdrop-blur-sm">
        <canvas ref={ref} style={{ width: SIZE, height: SIZE }} className="block rounded-full" />
        <span className="absolute left-1/2 top-[5px] -translate-x-1/2 rounded bg-black/55 px-1 text-[10px] font-semibold tracking-wider text-white/90">N</span>
      </div>
      {wp && <div className="mt-2 w-[190px] truncate rounded bg-black/45 px-2 py-1 text-center text-[11px] text-amber-200 backdrop-blur-sm">▸ {wp.name}</div>}
    </div>
  );
}
