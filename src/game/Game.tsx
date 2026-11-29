"use client";
import { Component, ReactNode, Suspense, useEffect, useState } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { Physics } from "@react-three/rapier";
import { useGame } from "@/state/useGame";
import { runtime } from "@/state/runtime";
import { BUILDINGS } from "@/data/landmarks";
import { ENTRANCES } from "@/lib/placement";
import { Terrain } from "./world/Terrain";
import { Buildings, ContextBuildings } from "./world/Buildings";
import { ClockTower } from "./world/ClockTower";
import { ScienceTechBuilding } from "./world/buildings/ScienceTechBuilding";
import { RamanujanLibrary } from "./world/buildings/RamanujanLibrary";
import { MainAcademicBuilding } from "./world/buildings/MainAcademicBuilding";
import { Boundary } from "./world/Boundary";
import { Vegetation } from "./world/Vegetation";
import { Props } from "./world/Props";
import { Extras } from "./world/Extras";
import { CampusLife } from "./world/CampusLife";
import { Skyline } from "./world/Skyline";
import { Interiors } from "./world/Interiors";
import { ModelOverrides } from "./world/ModelOverrides";
import { Environment } from "./env/Environment";
import { Weather } from "./env/Weather";
import { Player } from "./player/Player";
import { Npcs } from "./npc/Npcs";
import { Controls } from "./systems/Controls";
import { LandmarkSystems } from "./systems/Landmarks";
import { PhotoMode } from "./systems/PhotoMode";

/** Anything that throws inside the 3D tree shows a readable message instead of a blank page. */
class SceneBoundary extends Component<{ children: ReactNode; fallback?: ReactNode; label: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error(`[${this.props.label}]`, error);
  }
  render() {
    return this.state.error ? (this.props.fallback ?? null) : this.props.children;
  }
}

/** World pieces mount one stage per frame so the loading bar reflects real progress. */
const STAGES: { label: string; node: ReactNode }[] = [
  { label: "Laying out terrain, roads and lakes…", node: <Terrain /> },
  { label: "Raising campus buildings…", node: <Buildings /> },
  { label: "Winding the Clock Tower…", node: <ClockTower /> },
  { label: "Assembling Science & Technology Building…", node: <ScienceTechBuilding /> },
  { label: "Stocking Ramanujan Central Library…", node: <RamanujanLibrary /> },
  { label: "Opening Main Academic Building…", node: <MainAcademicBuilding /> },
  { label: "Building the boundary wall and gates…", node: <Boundary /> },
  { label: "Adding the Second Gate, Netaji Bhavan and pavilions…", node: <Extras /> },
  { label: "Setting up statues, tea stalls and rickshaws…", node: <CampusLife /> },
  { label: "Sketching Shibpur beyond the wall…", node: <ContextBuildings /> },
  { label: "Raising Vidyasagar Setu on the skyline…", node: <Skyline /> },
  { label: "Planting trees…", node: <Vegetation /> },
  { label: "Placing street lights, benches and cycles…", node: <Props /> },
  { label: "Waking up the students…", node: <Npcs /> },
];

function StagedWorld() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const s = useGame.getState();
    if (n < STAGES.length) {
      s.set({ loadProgress: n / STAGES.length, loadLabel: STAGES[n].label });
      const id = setTimeout(() => setN(n + 1), 60);
      return () => clearTimeout(id);
    }
    s.set({ loadProgress: 1, loadLabel: "Ready" });
    const id = setTimeout(() => useGame.getState().phase === "loading" && useGame.getState().set({ phase: "menu" }), 500);
    return () => clearTimeout(id);
  }, [n]);
  return (
    <>
      {STAGES.slice(0, n).map((s) => (
        <SceneBoundary key={s.label} label={s.label}>
          {s.node}
        </SceneBoundary>
      ))}
      {n >= STAGES.length && (
        <>
          <Player />
          <LandmarkSystems />
          <Interiors />
          <SceneBoundary label="model overrides">
            <Suspense fallback={null}>
              <ModelOverrides />
            </Suspense>
          </SceneBoundary>
        </>
      )}
    </>
  );
}

/** Applies the quality tier to the renderer and keeps `auto` adaptive. */
function QualityManager() {
  const quality = useGame((s) => s.settings.quality);
  const tier = useGame((s) => s.tier);
  const { gl, setDpr } = useThree();
  useEffect(() => {
    if (quality !== "auto") useGame.getState().set({ tier: quality });
  }, [quality]);
  useEffect(() => {
    const max = Math.min(window.devicePixelRatio || 1, 2);
    setDpr(tier === "low" ? Math.min(max, 0.8) : tier === "medium" ? Math.min(max, 1.25) : max);
    gl.shadowMap.enabled = tier !== "low";
    gl.shadowMap.needsUpdate = true;
  }, [tier, gl, setDpr]);
  return (
    <PerformanceMonitor
      bounds={() => [32, 58]}
      flipflops={4}
      onChange={({ fps }) => (runtime.fps = fps)}
      onDecline={() => {
        const s = useGame.getState();
        if (s.settings.quality === "auto" && s.phase === "playing") s.set({ tier: s.tier === "high" ? "medium" : "low" });
      }}
      onIncline={() => {
        const s = useGame.getState();
        if (s.settings.quality === "auto" && s.phase === "playing") s.set({ tier: s.tier === "low" ? "medium" : "high" });
      }}
    />
  );
}

export default function Game() {
  const paused = useGame((s) => s.paused || s.phase !== "playing");
  return (
    <Canvas
      shadows
      dpr={[0.75, 2]}
      camera={{ fov: 62, near: 0.15, far: 4200, position: [150, 6, -190] }}
      gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping }}
      onCreated={(state) => {
        state.gl.shadowMap.type = THREE.PCFShadowMap;
        // debug/testing handle: window.__game.three.advance(t) steps one frame by hand
        const w = window as unknown as { __game?: Record<string, unknown> };
        w.__game = Object.assign(w.__game ?? {}, { three: state, store: useGame, runtime, buildings: BUILDINGS, entrances: ENTRANCES });
      }}
    >
      <QualityManager />
      <Environment />
      <Weather />
      <Controls />
      <PhotoMode />
      <Suspense fallback={null}>
        <Physics timeStep="vary" gravity={[0, -22, 0]} paused={paused}>
          <StagedWorld />
        </Physics>
      </Suspense>
    </Canvas>
  );
}
