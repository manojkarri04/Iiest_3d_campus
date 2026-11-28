import * as THREE from "three";
import { facadeTextures, noiseTexture, waterNormalTexture } from "@/lib/textures";

const cache = new Map<string, THREE.Material>();
function memo<T extends THREE.Material>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}

/** Materials whose emissive intensity follows the night factor (lit windows, lamps). */
export const nightMaterials: { mat: THREE.MeshStandardMaterial; max: number }[] = [];
/** Shared uniforms for vegetation sway. */
export const windUniforms = { uTime: { value: 0 }, uWind: { value: 1 } };

export function facadeMaterial(style: string) {
  return memo("facade:" + style, () => {
    const { map, emissiveMap, normalMap } = facadeTextures(style);
    const mat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      vertexColors: true,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0,
      roughness: style === "modern" ? 0.7 : 0.92,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    nightMaterials.push({ mat, max: style === "context" ? 0.8 : 1.25 });
    return mat;
  });
}

/** Flat painted surface (slab edges, fins, balcony parapets, canopies …), one material per colour. */
export function paintMaterial(color: string) {
  return memo("paint:" + color, () => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }));
}

export const M = {
  get grass() {
    return memo("grass", () => {
      const map = noiseTexture("grass2", "#54813a", 28, 512, ["#46722e", "#638f40", "#74924a", "#4f7833", "#8a9358", "#3f6a2c"]);
      return new THREE.MeshStandardMaterial({ map, roughness: 1 });
    });
  },
  get verge() {
    return memo("verge", () => new THREE.MeshStandardMaterial({ map: noiseTexture("verge", "#8f6247", 26, 256, ["#7d5a40", "#9c6c4c", "#6f6a44", "#a17454"]), roughness: 1 }));
  },
  get earth() {
    return memo("earth", () => new THREE.MeshStandardMaterial({ map: noiseTexture("earth", "#7f8658", 26, 512, ["#8f8a66", "#6c7a48", "#9a8f70", "#75804f", "#a09678"]), roughness: 1 }));
  },
  get lawn() {
    return memo("lawn", () => new THREE.MeshStandardMaterial({ map: noiseTexture("lawn", "#6fa246", 18, 256, ["#7db052", "#65983e"]), roughness: 1 }));
  },
  get woodFloor() {
    return memo("woodFloor", () => new THREE.MeshStandardMaterial({ map: noiseTexture("woodfloor", "#4d6b33", 30, 256, ["#5b5a35", "#3f5a2a", "#6b6238"]), roughness: 1 }));
  },
  get asphalt() {
    return memo("asphalt", () => new THREE.MeshStandardMaterial({ map: noiseTexture("asphalt", "#55555a", 22, 256, ["#4a4a4e", "#606066", "#6a665e"]), roughness: 0.95 }));
  },
  get path() {
    return memo("path", () => new THREE.MeshStandardMaterial({ map: noiseTexture("path", "#b08e6e", 22, 256, ["#a07d5e", "#bb9a7a"]), roughness: 1 }));
  },
  get concrete() {
    return memo("concrete", () => new THREE.MeshStandardMaterial({ map: noiseTexture("concrete", "#a9a59b", 16, 256, ["#9c988e", "#b4b0a6", "#8d897f"]), roughness: 0.95 }));
  },
  get roof() {
    return memo("roof", () => new THREE.MeshStandardMaterial({ map: noiseTexture("roof2", "#77736b", 24, 512, ["#5d5a54", "#8a857b", "#4a4944", "#6a6f5c", "#93897a"]), roughness: 1 }));
  },
  get trim() {
    return memo("trim", () => new THREE.MeshStandardMaterial({ color: "#efe8d6", roughness: 0.9, side: THREE.DoubleSide }));
  },
  get redTrim() {
    return memo("redTrim", () => new THREE.MeshStandardMaterial({ color: "#8f3128", roughness: 0.9, side: THREE.DoubleSide }));
  },
  get buff() {
    return memo("buff", () => new THREE.MeshStandardMaterial({ map: noiseTexture("buff2", "#d8c88e", 14, 256, ["#cbbb82", "#bdae78", "#e0d09a"]), roughness: 1, side: THREE.DoubleSide }));
  },
  get glass() {
    return memo("glass", () => new THREE.MeshStandardMaterial({ color: "#3f7f8f", roughness: 0.12, metalness: 0.55, side: THREE.DoubleSide }));
  },
  get dark() {
    return memo("dark", () => new THREE.MeshStandardMaterial({ color: "#3a2a1e", roughness: 0.8 }));
  },
  get iron() {
    return memo("iron", () => new THREE.MeshStandardMaterial({ color: "#23272b", roughness: 0.6, metalness: 0.6 }));
  },
  get dirt() {
    return memo("dirt", () => new THREE.MeshStandardMaterial({ color: "#6b5a40", roughness: 1, side: THREE.DoubleSide }));
  },
  get wallPlaster() {
    return memo("wallPlaster", () => new THREE.MeshStandardMaterial({ map: noiseTexture("plaster", "#d8c58f", 20, 256, ["#c9b680", "#b9a878", "#8f8a66"]), roughness: 1 }));
  },
  get water() {
    return memo("water", () => {
      const normalMap = waterNormalTexture();
      normalMap.repeat.set(0.08, 0.08);
      return new THREE.MeshStandardMaterial({
        color: "#3f6f66",
        roughness: 0.12,
        metalness: 0.35,
        normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        transparent: true,
        opacity: 0.9,
      });
    });
  },
  get river() {
    return memo("river", () => {
      const normalMap = waterNormalTexture().clone();
      normalMap.needsUpdate = true;
      normalMap.repeat.set(0.03, 0.03);
      return new THREE.MeshStandardMaterial({ color: "#7c7a5c", roughness: 0.2, metalness: 0.3, normalMap, normalScale: new THREE.Vector2(0.4, 0.4) });
    });
  },
};
