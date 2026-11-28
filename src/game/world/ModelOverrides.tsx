"use client";
import { Component, ReactNode, Suspense } from "react";
import { useGLTF } from "@react-three/drei";
import { BUILDINGS, Building } from "@/data/landmarks";
import { ProceduralBuilding } from "./Buildings";

class Fallback extends Component<{ children: ReactNode; name: string; b: Building }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    console.warn(`Model for "${this.props.name}" failed to load – keeping the procedural building.`);
  }
  render() {
    return this.state.failed ? <ProceduralBuilding b={this.props.b} /> : this.props.children;
  }
}

function Model({ url, x, z }: { url: string; x: number; z: number }) {
  const { scene } = useGLTF(url);
  return <primitive object={scene} position={[x, 0, z]} />;
}

/**
 * Hook for hand-modelled assets: give a building `model: "/models/clock-tower.glb"` in
 * src/data/landmarks.ts and drop the Blender export (glTF binary, +Y up, metres, origin at the
 * footprint centroid on the ground) into public/models. A missing or broken file is ignored.
 */
export function ModelOverrides() {
  const withModels = BUILDINGS.filter((b) => b.meta.model);
  return (
    <>
      {withModels.map((b) => (
        <Fallback key={b.id} name={b.name} b={b}>
          <Suspense fallback={null}>
            <Model url={b.meta.model!} x={b.center[0]} z={b.center[1]} />
          </Suspense>
        </Fallback>
      ))}
    </>
  );
}
