"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { BUILDINGS, LANDMARKS, Landmark, BUILDING_META } from "@/data/landmarks";
import { CAMPUS_ROADS, META } from "@/lib/campus";
import { findCampusRoute, nearestPointOnRoad } from "@/lib/directions";
import { ENTRANCES, nearestRoadPoint } from "@/lib/placement";
import { runtime } from "@/state/runtime";
import { Quality, Weather, useGame } from "@/state/useGame";
import { resumeAudio } from "@/game/env/audio";
import { fmtTime, Key, VerificationBadge } from "./Hud";
import { MAP, MAP_H, MAP_W, staticMap, toMap } from "./mapCanvas";
import { P2 } from "@/lib/geo";

function TowerMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 150" className={className} fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M30 4v14M22 30l8-12 8 12M19 30h22v10H19zM21 40h18v84H21zM14 124h32v8H14zM8 132h44v10H8z" />
      <circle cx="30" cy="54" r="6.5" />
      <path d="M30 54v-4M30 54l3 2M26 72h8v10h-8zM26 90h8v10h-8zM26 108h8v10h-8z" />
    </svg>
  );
}

export function LoadingScreen() {
  const phase = useGame((s) => s.phase);
  const progress = useGame((s) => s.loadProgress);
  const label = useGame((s) => s.loadLabel);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (phase !== "loading") {
      const id = setTimeout(() => setGone(true), 900);
      return () => clearTimeout(id);
    }
  }, [phase]);
  if (gone) return null;
  return (
    <div className={`absolute inset-0 z-40 flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_50%_35%,#3b2416_0%,#150d09_55%,#070504_100%)] text-stone-100 transition-opacity duration-700 ${phase !== "loading" ? "pointer-events-none opacity-0" : "opacity-100"}`}>
      <div className="absolute inset-x-0 top-0 h-[9vh] bg-black" />
      <div className="absolute inset-x-0 bottom-0 h-[9vh] bg-black" />
      <TowerMark className="h-40 animate-[fadein_1.6s_ease] text-amber-200/80" />
      <div className="mt-6 text-[11px] uppercase tracking-[0.6em] text-amber-200/70">Shibpur · Howrah · Estd. 1856</div>
      <h1 className="mt-3 text-center font-serif text-5xl tracking-[0.18em] md:text-6xl">IIEST SHIBPUR</h1>
      <div className="mt-2 font-serif text-lg italic text-stone-300">an open-world campus</div>
      <div className="mt-12 h-[3px] w-[min(420px,70vw)] overflow-hidden rounded bg-white/10">
        <div className="h-full bg-amber-300 transition-[width] duration-300" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <div className="mt-3 h-5 text-xs tracking-wide text-stone-400">
        {label} <span className="font-mono text-stone-500">{Math.round(progress * 100)}%</span>
      </div>
    </div>
  );
}

function lockPointer() {
  resumeAudio();
  try {
    const p = document.querySelector("canvas")?.requestPointerLock?.() as unknown as Promise<void> | undefined;
    p?.catch?.(() => {});
  } catch {
    /* drag-look fallback */
  }
}

export function StartScreen() {
  const phase = useGame((s) => s.phase);
  if (phase !== "menu") return null;
  const approx = BUILDING_META.filter((b) => b.verification === "approx").length;
  return (
    <div className="absolute inset-0 z-30 flex items-center bg-gradient-to-r from-black/85 via-black/45 to-transparent text-stone-100">
      <div className="ml-[7vw] max-w-xl animate-[fadein_0.8s_ease]">
        <div className="text-[11px] uppercase tracking-[0.5em] text-amber-200/80">Indian Institute of Engineering Science and Technology</div>
        <h1 className="mt-3 font-serif text-6xl leading-none tracking-wide">Shibpur</h1>
        <p className="mt-5 max-w-md text-sm leading-relaxed text-stone-300">
          Walk the campus from the First Gate to the Hooghly: the Clock Tower, the Oval, Lords, the old Bishop&apos;s College quadrangle and every hall of residence — laid out from OpenStreetMap survey data.
        </p>
        <button
          onClick={() => {
            useGame.getState().start();
            lockPointer();
          }}
          className="mt-8 rounded-sm bg-amber-300 px-9 py-3.5 text-sm font-bold uppercase tracking-[0.3em] text-stone-900 shadow-[0_8px_30px_rgba(252,211,77,0.35)] transition hover:bg-amber-200 active:translate-y-px"
        >
          Explore Campus
        </button>
        <div className="mt-9 grid max-w-md grid-cols-2 gap-x-8 gap-y-1.5 text-[12px] text-stone-300">
          <div><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key> Move</div>
          <div><Key>Mouse</Key> Look</div>
          <div><Key>Shift</Key> Sprint</div>
          <div><Key>Space</Key> Jump</div>
          <div><Key>E</Key> Interact / talk</div>
          <div><Key>B</Key> Summon / land broomstick</div>
          <div><Key>F</Key> First / third person</div>
          <div><Key>M</Key> Campus map &amp; fast travel</div>
          <div><Key>P</Key> Photo mode</div>
          <div><Key>Esc</Key> Pause &amp; settings</div>
          <div><Key>Wheel</Key> Camera distance</div>
        </div>
        <p className="mt-8 max-w-md text-[11px] leading-relaxed text-stone-400">
          Building footprints, roads, lakes and the boundary are real ({META.license}). Facades, heights and interiors are artistic approximations; {approx} buildings have unverified names or placeholder footprints and say so on their signboards and on the map.
        </p>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-6 py-1.5 text-sm">
      <span className="text-stone-300">{label}</span>
      <span className="flex items-center gap-2">{children}</span>
    </label>
  );
}
function Seg<T extends string>({ value, options, onChange }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <span className="inline-flex overflow-hidden rounded border border-white/20">
      {options.map(([v, l]) => (
        <button key={v} onClick={() => onChange(v)} className={`px-2.5 py-1 text-xs transition ${value === v ? "bg-amber-300 font-semibold text-stone-900" : "bg-white/5 text-stone-200 hover:bg-white/15"}`}>
          {l}
        </button>
      ))}
    </span>
  );
}

export function PauseMenu() {
  const paused = useGame((s) => s.paused);
  const phase = useGame((s) => s.phase);
  const settings = useGame((s) => s.settings);
  const setSetting = useGame((s) => s.setSetting);
  const time = useGame((s) => s.timeOfDay);
  const weather = useGame((s) => s.weather);
  const tier = useGame((s) => s.tier);
  const discovered = useGame((s) => s.discovered);
  if (!paused || phase !== "playing") return null;
  const g = useGame.getState();
  const resume = () => {
    g.set({ paused: false });
    lockPointer();
  };
  const found = LANDMARKS.filter((l) => discovered[l.id]).length;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 text-stone-100 backdrop-blur-sm">
      <div className="max-h-[92vh] w-[min(560px,94vw)] overflow-y-auto rounded-xl border border-white/15 bg-stone-950/90 p-7 shadow-2xl">
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif text-3xl tracking-wide">Paused</h2>
          <span className="text-xs text-stone-400">
            {found} / {LANDMARKS.length} landmarks discovered
          </span>
        </div>

        <h3 className="mt-5 text-[10px] font-semibold uppercase tracking-[0.3em] text-amber-200/90">Environment</h3>
        <Row label={`Time of day · ${fmtTime(time)}`}>
          <input type="range" min={0} max={24} step={0.25} value={time} onChange={(e) => g.setTime(Number(e.target.value))} className="w-48 accent-amber-300" />
        </Row>
        <Row label="Time passes">
          <Seg value={String(settings.timeSpeed)} options={[["0", "Frozen"], ["1", "1 min/s"], ["10", "10 min/s"], ["60", "1 h/s"]] as const} onChange={(v) => setSetting("timeSpeed", Number(v))} />
        </Row>
        <Row label="Weather">
          <Seg<Weather> value={weather} options={[["clear", "Clear"], ["haze", "Haze"], ["overcast", "Overcast"], ["rain", "Rain"]] as const} onChange={(v) => g.set({ weather: v })} />
        </Row>

        <h3 className="mt-5 text-[10px] font-semibold uppercase tracking-[0.3em] text-amber-200/90">Graphics</h3>
        <Row label={`Rendering quality${settings.quality === "auto" ? ` · auto → ${tier}` : ""}`}>
          <Seg<Quality> value={settings.quality} options={[["auto", "Auto"], ["low", "Low"], ["medium", "Medium"], ["high", "High"]] as const} onChange={(v) => setSetting("quality", v)} />
        </Row>
        <Row label="Show FPS">
          <input type="checkbox" checked={settings.showFps} onChange={(e) => setSetting("showFps", e.target.checked)} className="h-4 w-4 accent-amber-300" />
        </Row>

        <h3 className="mt-5 text-[10px] font-semibold uppercase tracking-[0.3em] text-amber-200/90">Camera &amp; controls</h3>
        <Row label={`Field of view · ${settings.fov}°`}>
          <input type="range" min={45} max={95} step={1} value={settings.fov} onChange={(e) => setSetting("fov", Number(e.target.value))} className="w-48 accent-amber-300" />
        </Row>
        <Row label={`Camera distance · ${settings.camDistance.toFixed(1)} m`}>
          <input type="range" min={2.5} max={14} step={0.5} value={settings.camDistance} onChange={(e) => setSetting("camDistance", Number(e.target.value))} className="w-48 accent-amber-300" />
        </Row>
        <Row label={`Mouse sensitivity · ${settings.sensitivity.toFixed(1)}×`}>
          <input type="range" min={0.3} max={2.5} step={0.1} value={settings.sensitivity} onChange={(e) => setSetting("sensitivity", Number(e.target.value))} className="w-48 accent-amber-300" />
        </Row>
        <Row label="Invert vertical look">
          <input type="checkbox" checked={settings.invertY} onChange={(e) => setSetting("invertY", e.target.checked)} className="h-4 w-4 accent-amber-300" />
        </Row>
        <Row label={`Volume · ${Math.round(settings.volume * 100)}%`}>
          <input type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={(e) => setSetting("volume", Number(e.target.value))} className="w-48 accent-amber-300" />
        </Row>

        <div className="mt-6 flex flex-wrap gap-2">
          <button onClick={resume} className="rounded-sm bg-amber-300 px-6 py-2.5 text-xs font-bold uppercase tracking-[0.25em] text-stone-900 hover:bg-amber-200">
            Resume
          </button>
          <button onClick={() => g.set({ paused: false, mapOpen: true })} className="rounded-sm border border-white/25 px-4 py-2.5 text-xs uppercase tracking-[0.2em] hover:bg-white/10">
            Campus map
          </button>
          <button
            onClick={() => {
              g.set({ paused: false, photoMode: true });
              lockPointer();
            }}
            className="rounded-sm border border-white/25 px-4 py-2.5 text-xs uppercase tracking-[0.2em] hover:bg-white/10"
          >
            Photo mode
          </button>
          <button
            onClick={() => {
              g.set({ paused: false });
              g.fastTravel("first-gate");
            }}
            className="rounded-sm border border-white/25 px-4 py-2.5 text-xs uppercase tracking-[0.2em] hover:bg-white/10"
          >
            Unstuck
          </button>
        </div>
        <p className="mt-5 text-[11px] leading-relaxed text-stone-500">Map data {META.license}. Survey snapshot {META.osmTimestamp?.slice(0, 10)}.</p>
      </div>
    </div>
  );
}

const CAT_COLOR: Record<string, string> = { academic: "#f2c14e", heritage: "#f4efe1", gate: "#ef6f6c", hostel: "#f29e4c", ground: "#8fd16a", water: "#6cc4e8", facility: "#c9a0dc" };

interface MapDestination {
  id: string;
  name: string;
  category: string;
  position: P2;
  description: string;
  landmark?: Landmark;
  roadId?: number;
  searchText: string;
}

export function MapScreen() {
  const open = useGame((s) => s.mapOpen);
  const discovered = useGame((s) => s.discovered);
  const waypoint = useGame((s) => s.waypoint);
  const routeTarget = useGame((s) => s.routeTarget);
  const inside = useGame((s) => s.inside);
  const [selected, setSelected] = useState<MapDestination | null>(null);
  const [query, setQuery] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [me, setMe] = useState({ x: 0, z: 0, yaw: 0 });

  const destinations = useMemo(() => {
    const places: MapDestination[] = LANDMARKS.map((landmark) => ({
      id: `landmark:${landmark.id}`,
      name: landmark.name,
      category: landmark.category,
      position: landmark.arrival ?? nearestRoadPoint(landmark.position[0], landmark.position[1]).p,
      description: landmark.purpose,
      landmark,
      searchText: `${landmark.name} ${landmark.category} ${landmark.category === "facility" ? "service services" : ""} ${landmark.purpose}`.toLowerCase(),
    }));
    const landmarkNames = new Set(LANDMARKS.map((landmark) => landmark.name.toLowerCase()));
    let unnamedBuildingNumber = 0;
    for (const building of BUILDINGS) {
      if (landmarkNames.has(building.name.toLowerCase())) continue;
      const name = building.name === "Campus building"
        ? `Unnamed campus building ${++unnamedBuildingNumber}`
        : building.name;
      const entrance = ENTRANCES.get(building.name);
      const position: P2 = entrance
        ? [entrance.pos[0] + entrance.normal[0] * 7, entrance.pos[1] + entrance.normal[1] * 7]
        : nearestRoadPoint(building.center[0], building.center[1]).p;
      places.push({
        id: `building:${building.id}`,
        name,
        category: "building",
        position,
        description: building.meta.note ?? `${building.meta.levels}-storey campus building.`,
        searchText: `${name} building ${building.meta.style} ${building.meta.note ?? ""}`.toLowerCase(),
      });
    }

    const roadCounts = new Map<string, number>();
    for (const road of [...CAMPUS_ROADS].sort((a, b) => a.id - b.id)) {
      const type = road.kind === "path" || road.kind === "footway" || road.kind === "track"
        ? "Campus footpath"
        : `${road.kind[0].toUpperCase()}${road.kind.slice(1)} road`;
      const ordinal = (roadCounts.get(type) ?? 0) + 1;
      roadCounts.set(type, ordinal);
      const name = road.name ?? `${type} ${ordinal}`;
      const middle = road.pts[Math.floor(road.pts.length / 2)];
      places.push({
        id: `road:${road.id}`,
        name,
        category: "road",
        position: middle,
        description: road.name ? `Mapped campus ${road.kind} road.` : `Unnamed campus ${road.kind} segment. Roads in this map are not individually named.`,
        roadId: road.id,
        searchText: `${name} road ${road.kind} path campus`.toLowerCase(),
      });
    }
    return places.sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  const filteredDestinations = useMemo(() => {
    const term = query.trim().toLowerCase();
    return destinations.filter((destination) => !term || destination.searchText.includes(term)).slice(0, 100);
  }, [destinations, query]);

  useEffect(() => {
    if (!open) return;
    const c = canvasRef.current!;
    c.width = MAP_W;
    c.height = MAP_H;
    c.getContext("2d")!.drawImage(staticMap(), 0, 0);
    setMe({ x: runtime.player.x, z: runtime.player.z, yaw: runtime.player.yaw });
  }, [open]);

  const route = useMemo(
    () => (open && routeTarget && !inside ? findCampusRoute([me.x, me.z], routeTarget.position) : null),
    [inside, me.x, me.z, open, routeTarget],
  );
  if (!open) return null;
  const g = useGame.getState();
  const pct = (x: number, z: number) => {
    const [mx, my] = toMap(x, z);
    return { left: `${(mx / MAP_W) * 100}%`, top: `${(my / MAP_H) * 100}%` };
  };
  const landmarkDestination = (landmark: Landmark) => destinations.find((destination) => destination.id === `landmark:${landmark.id}`);
  const close = () => {
    g.set({ mapOpen: false });
    lockPointer();
  };

  return (
    <div className="absolute inset-0 z-30 flex bg-stone-950/92 text-stone-100 backdrop-blur-md">
      <div className="flex min-w-0 flex-1 flex-col p-5">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.4em] text-amber-200/80">Campus map</div>
            <h2 className="font-serif text-2xl">IIEST Shibpur</h2>
          </div>
          <div className="text-xs text-stone-400">
            North is up · {Math.round(MAP.maxX - MAP.minX)} m across · <Key>M</Key> / <Key>Esc</Key> close
          </div>
        </div>
        <div className="relative flex min-h-0 flex-1 items-center justify-center">
          <div className="relative max-h-full max-w-full" style={{ aspectRatio: `${MAP_W} / ${MAP_H}`, height: "100%" }}>
            <canvas ref={canvasRef} className="h-full w-full rounded-lg border border-white/15" />
            {LANDMARKS.map((lm) => {
              const known = !!discovered[lm.id];
              const sel = selected?.id === `landmark:${lm.id}`;
              return (
                <button
                  key={lm.id}
                  onClick={() => {
                    const destination = landmarkDestination(lm);
                    if (destination) setSelected(destination);
                  }}
                  style={{ ...pct(lm.position[0], lm.position[1]), background: known ? CAT_COLOR[lm.category] : "#6b6b6b" }}
                  className={`group absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-stone-900 shadow transition hover:scale-150 ${sel ? "scale-150 ring-2 ring-white" : ""} ${waypoint === lm.id || routeTarget?.id === `landmark:${lm.id}` ? "ring-2 ring-green-400" : ""}`}
                  title={lm.name}
                >
                  <span className={`pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-white ${sel ? "block" : "hidden group-hover:block"}`}>{lm.name}</span>
                </button>
              );
            })}
            {route && (
              <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${MAP_W} ${MAP_H}`} preserveAspectRatio="none" aria-hidden="true">
                <polyline
                  points={route.points.map((point) => toMap(point[0], point[1]).join(",")).join(" ")}
                  fill="none"
                  stroke="#0b172b"
                  strokeWidth="8"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  opacity="0.8"
                />
                <polyline
                  points={route.points.map((point) => toMap(point[0], point[1]).join(",")).join(" ")}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="4"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </svg>
            )}
            {routeTarget && <span className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-green-200 bg-green-500 shadow-[0_0_16px_#22c55e]" style={pct(routeTarget.position[0], routeTarget.position[1])} />}
            {!inside && (
              <div className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={pct(me.x, me.z)}>
                <div className="h-0 w-0 border-x-[7px] border-b-[18px] border-x-transparent border-b-red-500 drop-shadow-[0_0_3px_#fff]" style={{ transform: `rotate(${Math.PI - me.yaw}rad)` }} />
              </div>
            )}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-400">
          {Object.entries(CAT_COLOR).map(([k, c]) => (
            <span key={k} className="flex items-center gap-1.5 capitalize">
              <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c }} /> {k}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-full bg-[#6b6b6b]" /> undiscovered
          </span>
          <span>· dashed outline = placeholder footprint</span>
        </div>
      </div>

      <aside className="flex w-[340px] min-h-0 shrink-0 flex-col border-l border-white/10 bg-black/40 p-5">
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <label className="mb-3 block">
          <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.3em] text-amber-200/90">Search campus places</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Building, road, hospital..."
            aria-label="Search buildings, roads, and services"
            className="w-full rounded border border-white/20 bg-black/50 px-3 py-2 text-sm text-white outline-none placeholder:text-stone-500 focus:border-amber-300"
          />
        </label>
        {routeTarget && (
          <div className="mb-3 rounded-lg border border-amber-200/30 bg-amber-200/10 p-3 text-xs">
            <div className="font-semibold text-amber-100">Route to {routeTarget.name}</div>
            {inside ? (
              <p className="mt-1 text-stone-300">Exit the building to calculate an outdoor route.</p>
            ) : route ? (
              <p className="mt-1 text-stone-300">{Math.round(route.distance)} m · about {Math.max(1, Math.ceil(route.distance / 78))} min on foot</p>
            ) : (
              <p className="mt-1 text-stone-300">No walkable route found in the campus road network.</p>
            )}
          </div>
        )}
        {selected ? (
          <div className="mb-4 rounded-lg border border-white/15 bg-white/5 p-4">
            <div className="text-[10px] uppercase tracking-[0.3em] text-amber-200/90">{selected.category}</div>
            <h3 className="mt-0.5 font-serif text-xl">{selected.name}</h3>
            {selected.landmark && <div className="mt-2"><VerificationBadge v={selected.landmark.verification} /></div>}
            <p className="mt-3 text-[13px] leading-relaxed text-stone-300">{selected.description}</p>
            <div className="mt-4 flex gap-2">
              {selected.landmark && (
                <button
                  disabled={!discovered[selected.landmark.id]}
                  onClick={() => {
                    if (!selected.landmark) return;
                    g.fastTravel(selected.landmark.id);
                    lockPointer();
                  }}
                  className="flex-1 rounded-sm bg-amber-300 px-3 py-2 text-[11px] font-bold uppercase tracking-[0.2em] text-stone-900 enabled:hover:bg-amber-200 disabled:cursor-not-allowed disabled:bg-stone-700 disabled:text-stone-400"
                >
                  {discovered[selected.landmark.id] ? "Fast travel" : "Not discovered"}
                </button>
              )}
              <button
                onClick={() => {
                  if (routeTarget?.id === selected.id) {
                    g.set({ routeTarget: null, waypoint: null });
                  } else {
                    const roadPoint = selected.roadId === undefined
                      ? null
                      : nearestPointOnRoad([runtime.player.x, runtime.player.z], selected.roadId);
                    g.set({
                      routeTarget: { id: selected.id, name: selected.name, category: selected.category, position: roadPoint ?? selected.position },
                      waypoint: selected.landmark?.id ?? null,
                    });
                  }
                }}
                className="flex-1 rounded-sm border border-white/25 px-3 py-2 text-[11px] uppercase tracking-[0.2em] hover:bg-white/10"
              >
                {routeTarget?.id === selected.id ? "Clear route" : "Show route"}
              </button>
            </div>
            {selected.landmark && !discovered[selected.landmark.id] && <p className="mt-2 text-[11px] text-stone-500">Walk there once to unlock fast travel.</p>}
          </div>
        ) : (
          <p className="mb-3 text-sm text-stone-400">Search or select a campus place to see a walking route.</p>
        )}
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-stone-400">
          {query ? `${filteredDestinations.length} matching destinations` : "Destinations"}
        </div>
        <div className="max-h-[35vh] space-y-0.5 overflow-y-auto pr-1">
          {filteredDestinations.map((destination) => (
            <button key={destination.id} onClick={() => setSelected(destination)} className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] transition hover:bg-white/10 ${selected?.id === destination.id ? "bg-white/10" : ""}`}>
              <i className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: destination.landmark ? CAT_COLOR[destination.landmark.category] : destination.category === "road" ? "#d8d4c8" : "#c9a0dc" }} />
              <span>{destination.name}</span>
            </button>
          ))}
          {filteredDestinations.length === 0 && <p className="px-2 py-3 text-sm text-stone-500">No campus places match that search.</p>}
        </div>
        </div>
        <button onClick={close} className="mt-4 shrink-0 rounded-sm border border-white/25 px-4 py-2.5 text-xs uppercase tracking-[0.25em] hover:bg-white/10">
          Back to campus
        </button>
      </aside>
    </div>
  );
}

export function Fade() {
  const fade = useGame((s) => s.fade);
  return <div className={`pointer-events-none absolute inset-0 z-50 bg-black transition-opacity duration-300 ${fade ? "opacity-100" : "opacity-0"}`} />;
}
