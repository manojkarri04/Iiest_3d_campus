"use client";
import dynamic from "next/dynamic";
import { useGame } from "@/state/useGame";
import { DialogueBox, Hud, LandmarkCard, PhotoHud } from "@/ui/Hud";
import { Fade, LoadingScreen, MapScreen, PauseMenu, StartScreen } from "@/ui/Screens";
import { TouchControls } from "@/ui/TouchControls";

// The 3D world is browser-only (WebGL + WASM physics), so it is never rendered on the server.
const Game = dynamic(() => import("@/game/Game"), { ssr: false });

export default function Home() {
  const phase = useGame((s) => s.phase);
  const photo = useGame((s) => s.photoMode);
  const overlay = useGame((s) => s.paused || s.mapOpen);
  return (
    <main className="fixed inset-0 overflow-hidden bg-black">
      <Game />
      {phase === "playing" && !photo && !overlay && <Hud />}
      {phase === "playing" && !photo && !overlay && <TouchControls />}
      {phase === "playing" && (
        <>
          <DialogueBox />
          <LandmarkCard />
          <PhotoHud />
          <MapScreen />
          <PauseMenu />
        </>
      )}
      <StartScreen />
      <LoadingScreen />
      <Fade />
    </main>
  );
}
