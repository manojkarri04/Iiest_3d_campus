"use client";
import { useEffect, useState } from "react";
import { BUILDINGS, LANDMARKS, landmarkById } from "@/data/landmarks";
import { runtime } from "@/state/runtime";
import { useGame } from "@/state/useGame";
import { INTERIORS } from "@/game/world/Interiors";
import { Minimap } from "./Minimap";

export const fmtTime = (h: number) => {
  const hh = Math.floor(h),
    mm = Math.floor((h % 1) * 60);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
};
const WEATHER_LABEL = { clear: "Clear", haze: "Winter haze", overcast: "Overcast", rain: "Monsoon rain" } as const;

export function Key({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-flex min-w-[22px] items-center justify-center rounded border border-white/35 bg-white/10 px-1.5 py-[1px] font-mono text-[11px] font-semibold text-white">{children}</kbd>;
}

function Fps() {
  const [fps, setFps] = useState(60);
  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      frames++;
      if (now - last >= 500) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const tier = useGame((s) => s.tier);
  return (
    <div className="absolute right-5 top-5 rounded bg-black/45 px-2 py-1 font-mono text-[11px] text-white/85 backdrop-blur-sm">
      {fps} fps · {tier}
    </div>
  );
}

function FlightChip() {
  const [v, setV] = useState({ alt: 0, kmh: 0 });
  useEffect(() => {
    const id = setInterval(() => setV({ alt: Math.max(0, Math.round(runtime.player.y)), kmh: Math.round(runtime.flightSpeed * 3.6) }), 150);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="absolute bottom-28 left-1/2 flex -translate-x-1/2 items-center gap-4 whitespace-nowrap rounded-full bg-black/55 px-5 py-2 text-[12px] backdrop-blur-sm">
      <span className="font-semibold tracking-[0.25em] text-amber-200">BROOM</span>
      <span className="font-mono">{v.alt} m</span>
      <span className="font-mono">{v.kmh} km/h</span>
      <span className="text-white/70">
        <Key>Space</Key> up · <Key>Ctrl</Key>/<Key>C</Key> down · <Key>Shift</Key> boost · <Key>B</Key> land
      </span>
    </div>
  );
}

export function Hud() {
  const time = useGame((s) => s.timeOfDay);
  const weather = useGame((s) => s.weather);
  const near = useGame((s) => s.nearLandmark);
  const prompt = useGame((s) => s.prompt);
  const toast = useGame((s) => s.toast);
  const firstPerson = useGame((s) => s.firstPerson);
  const inside = useGame((s) => s.inside);
  const flying = useGame((s) => s.flying);
  const dialogue = useGame((s) => s.dialogue);
  const infoCard = useGame((s) => s.infoCard);
  const showFps = useGame((s) => s.settings.showFps);
  const locked = useGame((s) => s.pointerLocked);
  const [hints, setHints] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setHints(false), 22000);
    return () => clearTimeout(id);
  }, []);
  const lm = near ? landmarkById(near) : null;
  const place = inside ? INTERIORS[inside].title : lm?.name;

  return (
    <div className="pointer-events-none absolute inset-0 text-white">
      <Minimap />
      <div className="absolute left-5 top-[222px] flex w-[190px] items-center justify-between rounded bg-black/45 px-2.5 py-1 text-[12px] backdrop-blur-sm">
        <span className="font-mono font-semibold tracking-wide">{fmtTime(time)}</span>
        <span className="text-white/75">{WEATHER_LABEL[weather]}</span>
      </div>
      {showFps && <Fps />}

      {place && (
        <div key={place} className="absolute left-1/2 top-6 -translate-x-1/2 animate-[fadein_0.5s_ease] text-center">
          <div className="text-[10px] uppercase tracking-[0.35em] text-white/60">{inside ? "Inside" : "Near"}</div>
          <div className="font-serif text-xl tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">{place}</div>
        </div>
      )}

      {firstPerson && <div className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 shadow" />}

      {prompt && !dialogue && !infoCard && (
        <div className="absolute bottom-[18%] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-sm backdrop-blur-sm">
          <Key>E</Key> {prompt}
        </div>
      )}

      {flying && <FlightChip />}

      {toast && <div className="absolute left-1/2 top-24 -translate-x-1/2 animate-[fadein_0.3s_ease] rounded bg-amber-100/95 px-4 py-1.5 text-sm font-medium text-stone-900 shadow-lg">{toast}</div>}

      <div className={`absolute bottom-5 left-5 space-y-1 rounded-lg bg-black/40 p-3 text-[12px] backdrop-blur-sm transition-opacity duration-1000 ${hints ? "opacity-100" : "opacity-0"}`}>
        <div><Key>W</Key> <Key>A</Key> <Key>S</Key> <Key>D</Key> move · <Key>Shift</Key> sprint · <Key>Space</Key> jump</div>
        <div><Key>E</Key> interact · <Key>B</Key> broomstick · <Key>F</Key> first person · <Key>M</Key> map · <Key>P</Key> photo · <Key>Esc</Key> pause</div>
        {!locked && <div className="text-amber-200">Click the view to capture the mouse (or drag to look around)</div>}
      </div>
      <div className="absolute bottom-5 right-5 flex gap-2 text-[11px] text-white/70">
        <span><Key>M</Key> Map</span>
        <span><Key>Esc</Key> Menu</span>
      </div>
    </div>
  );
}

export function DialogueBox() {
  const d = useGame((s) => s.dialogue);
  if (!d) return null;
  return (
    <div className="pointer-events-none absolute bottom-[12%] left-1/2 w-[min(620px,90vw)] -translate-x-1/2 rounded-xl border border-white/15 bg-black/70 p-5 text-white backdrop-blur-md">
      <div className="mb-1 text-xs font-semibold uppercase tracking-[0.25em] text-amber-200">{d.speaker}</div>
      <div className="font-serif text-lg leading-snug">{d.lines[d.index]}</div>
      <div className="mt-3 flex items-center justify-between text-xs text-white/60">
        <span>
          {d.index + 1} / {d.lines.length}
        </span>
        <span>
          <Key>E</Key> {d.index + 1 < d.lines.length ? "Continue" : "Goodbye"}
        </span>
      </div>
    </div>
  );
}

const BADGE = {
  osm: { label: "Position verified · OpenStreetMap", cls: "bg-emerald-700/80" },
  gmaps: { label: "Position from OSM footprint + Google Maps pin", cls: "bg-sky-700/80" },
  approx: { label: "Approximation — see note", cls: "bg-amber-700/90" },
} as const;

export function VerificationBadge({ v }: { v: keyof typeof BADGE }) {
  return <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white ${BADGE[v].cls}`}>{BADGE[v].label}</span>;
}

export function LandmarkCard() {
  const id = useGame((s) => s.infoCard);
  const lm = id ? landmarkById(id) : null;
  if (!lm) return null;
  return (
    <div className="absolute right-6 top-1/2 w-[min(400px,88vw)] -translate-y-1/2 rounded-xl border border-white/15 bg-stone-950/85 p-6 text-stone-100 shadow-2xl backdrop-blur-md">
      <div className="text-[10px] uppercase tracking-[0.35em] text-amber-200/90">{lm.category}</div>
      <h2 className="mt-1 font-serif text-2xl">{lm.name}</h2>
      <div className="mt-2">
        <VerificationBadge v={lm.verification} />
      </div>
      <p className="mt-4 text-sm leading-relaxed text-stone-200">{lm.purpose}</p>
      {lm.history !== "—" && <p className="mt-3 text-sm leading-relaxed text-stone-300">{lm.history}</p>}
      {lm.note && <p className="mt-3 border-l-2 border-amber-500/70 pl-3 text-xs italic text-amber-100/90">{lm.note}</p>}
      <div className="mt-4 text-[11px] leading-relaxed text-stone-400">
        <span className="font-semibold text-stone-300">Sources: </span>
        {lm.sources.join(" · ")}
      </div>
      <div className="mt-4 text-right text-xs text-stone-400">
        <Key>E</Key> / <Key>Esc</Key> close
      </div>
    </div>
  );
}

export function PhotoHud() {
  const on = useGame((s) => s.photoMode);
  if (!on) return null;
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute inset-x-0 top-0 h-[7vh] bg-gradient-to-b from-black/60 to-transparent" />
      <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-full bg-black/60 px-5 py-2 text-[12px] text-white backdrop-blur-sm">
        <span className="font-semibold tracking-widest text-amber-200">PHOTO MODE</span>
        <span><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key> fly</span>
        <span><Key>Q</Key>/<Key>E</Key> down/up</span>
        <span><Key>Shift</Key> fast</span>
        <span>wheel: zoom</span>
        <span><Key>Enter</Key> capture</span>
        <span><Key>P</Key> exit</span>
      </div>
    </div>
  );
}

/** Debug handle for the browser console (window.__game). */
if (typeof window !== "undefined") {
  const w = window as unknown as { __game?: Record<string, unknown> };
  w.__game = Object.assign(w.__game ?? {}, { runtime, useGame, LANDMARKS, BUILDINGS });
}
