"use client";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { runtime } from "@/state/runtime";
import { useGame } from "@/state/useGame";

const COUNT = 2600;
const BOX = 44;
const HEIGHT = 26;

/** Rain: streak segments recycled in a box that follows the camera. */
export function Weather() {
  const ref = useRef<THREE.LineSegments>(null);
  const { geo, speeds } = useMemo(() => {
    const pos = new Float32Array(COUNT * 6);
    const sp = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      const x = (Math.random() - 0.5) * BOX,
        y = Math.random() * HEIGHT,
        z = (Math.random() - 0.5) * BOX;
      pos.set([x, y, z, x + 0.05, y - 0.7, z], i * 6);
      sp[i] = 17 + Math.random() * 9;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return { geo: g, speeds: sp };
  }, []);
  const mat = useMemo(() => new THREE.LineBasicMaterial({ color: "#c9d6e2", transparent: true, opacity: 0, depthWrite: false, fog: false }), []);

  useFrame((state, dt) => {
    const mesh = ref.current;
    if (!mesh) return;
    const inside = !!useGame.getState().inside;
    const amount = inside ? 0 : runtime.rain;
    mesh.visible = amount > 0.02;
    if (!mesh.visible) return;
    mat.opacity = amount * 0.5;
    mesh.position.set(state.camera.position.x, state.camera.position.y - 8, state.camera.position.z);
    const p = geo.attributes.position as THREE.BufferAttribute;
    const a = p.array as Float32Array;
    const step = Math.min(dt, 0.05);
    for (let i = 0; i < COUNT; i++) {
      const d = speeds[i] * step;
      a[i * 6 + 1] -= d;
      a[i * 6 + 4] -= d;
      if (a[i * 6 + 4] < 0) {
        a[i * 6 + 1] += HEIGHT;
        a[i * 6 + 4] += HEIGHT;
      }
    }
    p.needsUpdate = true;
  });

  return <lineSegments ref={ref} geometry={geo} material={mat} frustumCulled={false} visible={false} />;
}
