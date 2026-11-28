"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { CAMPUS_ROADS } from "@/lib/campus";
import { dampAngle, rng } from "@/lib/geo";
import { NPC_NAMES, pickDialogue } from "@/data/dialogue";
import { runtime } from "@/state/runtime";
import { useGame } from "@/state/useGame";

// ── waypoint graph from the campus road network ─────────────────────────────
interface Node {
  x: number;
  z: number;
  links: number[];
}
function buildGraph(): Node[] {
  const nodes: Node[] = [];
  const byOsm = new Map<number, number>();
  const link = (a: number, b: number) => {
    if (a === b) return;
    if (!nodes[a].links.includes(b)) nodes[a].links.push(b);
    if (!nodes[b].links.includes(a)) nodes[b].links.push(a);
  };
  for (const r of CAMPUS_ROADS) {
    let prev = -1;
    r.pts.forEach((p, i) => {
      const id = r.nodes[i];
      let idx = byOsm.get(id);
      if (idx === undefined) {
        idx = nodes.length;
        nodes.push({ x: p[0], z: p[1], links: [] });
        byOsm.set(id, idx);
      }
      if (prev >= 0) link(prev, idx);
      prev = idx;
    });
  }
  // OSM ways that merely end close to each other are joined so the network is one piece
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) if (Math.hypot(nodes[i].x - nodes[j].x, nodes[i].z - nodes[j].z) < 9) link(i, j);
  return nodes;
}

const COUNT = 42;
const SHIRTS = ["#b23a48", "#2f5d8a", "#e0b23c", "#3f7d5a", "#7a4fa3", "#d9d4c7", "#c96a2e", "#33373f", "#4c9bb0", "#a33f6f"];
const SKIN = ["#a8754f", "#8d5a3b", "#bf8a63", "#9b6a47"];

interface Npc {
  x: number;
  z: number;
  yaw: number;
  from: number;
  to: number;
  speed: number;
  phase: number;
  side: number;
  pause: number;
  name: string;
  seed: number;
  height: number;
}

// part: [pivot x, pivot y, size x, size y, size z, offset y from pivot, kind]
const PARTS = {
  torso: { size: [0.4, 0.58, 0.24], color: "shirt" },
  hips: { size: [0.38, 0.2, 0.23], color: "trousers" },
  head: { size: [0.2, 0.24, 0.22], color: "skin" },
  hair: { size: [0.22, 0.12, 0.24], color: "hair" },
  arm: { size: [0.1, 0.6, 0.11], color: "shirt" },
  leg: { size: [0.14, 0.84, 0.15], color: "trousers" },
} as const;

/**
 * Students walking the road network. All NPCs share six InstancedMeshes (one per body part),
 * so 40+ animated characters cost six draw calls.
 */
export function Npcs() {
  const graph = useMemo(buildGraph, []);
  const npcs = useMemo(() => {
    const r = rng(31337);
    const list: Npc[] = [];
    const usable = graph.map((n, i) => (n.links.length ? i : -1)).filter((i) => i >= 0);
    for (let i = 0; i < COUNT; i++) {
      const from = usable[Math.floor(r() * usable.length)];
      const to = graph[from].links[Math.floor(r() * graph[from].links.length)];
      list.push({ x: graph[from].x, z: graph[from].z, yaw: 0, from, to, speed: 1.15 + r() * 0.7, phase: r() * 6, side: (r() < 0.5 ? -1 : 1) * (0.8 + r() * 1.2), pause: r() * 3, name: NPC_NAMES[i % NPC_NAMES.length], seed: Math.floor(r() * 1000), height: 0.92 + r() * 0.14 });
    }
    return list;
  }, [graph]);

  const refs = {
    torso: useRef<THREE.InstancedMesh>(null),
    hips: useRef<THREE.InstancedMesh>(null),
    head: useRef<THREE.InstancedMesh>(null),
    hair: useRef<THREE.InstancedMesh>(null),
    arm: useRef<THREE.InstancedMesh>(null),
    leg: useRef<THREE.InstancedMesh>(null),
  };
  const geos = useMemo(
    () => ({
      torso: new THREE.BoxGeometry(...PARTS.torso.size),
      hips: new THREE.BoxGeometry(...PARTS.hips.size),
      head: new THREE.BoxGeometry(...PARTS.head.size),
      hair: new THREE.BoxGeometry(...PARTS.hair.size),
      // limbs hang from their pivot
      arm: new THREE.BoxGeometry(...PARTS.arm.size).translate(0, -0.3, 0),
      leg: new THREE.BoxGeometry(...PARTS.leg.size).translate(0, -0.42, 0),
    }),
    [],
  );
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.85 }), []);

  useEffect(() => {
    const r = rng(555);
    const c = new THREE.Color();
    npcs.forEach((_, i) => {
      const shirt = SHIRTS[Math.floor(r() * SHIRTS.length)];
      const skin = SKIN[Math.floor(r() * SKIN.length)];
      const trousers = r() < 0.6 ? "#2b3040" : r() < 0.5 ? "#4a4f5c" : "#6b5a48";
      refs.torso.current?.setColorAt(i, c.set(shirt));
      refs.hips.current?.setColorAt(i, c.set(trousers));
      refs.head.current?.setColorAt(i, c.set(skin));
      refs.hair.current?.setColorAt(i, c.set("#17120f"));
      for (const k of [0, 1]) {
        refs.arm.current?.setColorAt(i * 2 + k, c.set(shirt));
        refs.leg.current?.setColorAt(i * 2 + k, c.set(trousers));
      }
    });
    for (const ref of Object.values(refs)) if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true;
    runtime.npcs = npcs.map((n) => ({ x: n.x, z: n.z, talking: false }));
    // one shared "talk" interactable that follows whichever NPC is nearest
    return () => {
      runtime.interactables.delete("npc");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [npcs]);

  const tmp = useMemo(() => ({ root: new THREE.Matrix4(), part: new THREE.Matrix4(), out: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), up: new THREE.Vector3(0, 1, 0) }), []);
  const talkingTo = useRef(-1);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const g = useGame.getState();
    const running = g.phase === "playing" && !g.paused;
    const p = runtime.player;
    if (!g.dialogue) talkingTo.current = -1;
    let nearest = -1;
    let nd = 3.2;

    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      const dPlayer = Math.hypot(n.x - p.x, n.z - p.z);
      const talking = talkingTo.current === i;
      let walking = 0;
      if (running && !talking) {
        if (n.pause > 0) n.pause -= dt;
        else {
          const a = graph[n.to];
          // keep to one side of the road, like real foot traffic
          const b = graph[n.from];
          const ex = a.x - b.x,
            ez = a.z - b.z;
          const el = Math.hypot(ex, ez) || 1;
          const tx = a.x + (ez / el) * n.side,
            tz = a.z - (ex / el) * n.side;
          const dx = tx - n.x,
            dz = tz - n.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.6) {
            const options = a.links.filter((l) => l !== n.from);
            const next = options.length ? options[(n.seed + Math.floor(n.phase * 3)) % options.length] : n.from;
            n.from = n.to;
            n.to = next;
            if ((n.seed + Math.floor(n.phase)) % 9 === 0) n.pause = 1.5 + (n.seed % 5); // stop to check the phone
          } else {
            // politely stop instead of walking through the player
            const blockedByPlayer = dPlayer < 1.1 && (p.x - n.x) * dx + (p.z - n.z) * dz > 0;
            if (!blockedByPlayer) {
              n.x += (dx / d) * n.speed * dt;
              n.z += (dz / d) * n.speed * dt;
              walking = 1;
            }
            n.yaw = dampAngle(n.yaw, Math.atan2(dx, dz), 6, dt);
          }
        }
      }
      if (talking) n.yaw = dampAngle(n.yaw, Math.atan2(p.x - n.x, p.z - n.z), 8, dt);
      if (walking) n.phase += dt * (4.4 + n.speed * 2.2);
      if (dPlayer < nd && !g.inside) {
        nd = dPlayer;
        nearest = i;
      }
      // (the list is created lazily: this loop can run before the mount effect)
      const slot = (runtime.npcs[i] ??= { x: n.x, z: n.z, talking: false });
      slot.x = n.x;
      slot.z = n.z;

      // ── write instance matrices ──
      const sw = Math.sin(n.phase) * 0.6 * walking;
      const bob = Math.abs(Math.cos(n.phase)) * 0.035 * walking;
      const h = n.height;
      tmp.q.setFromAxisAngle(tmp.up, n.yaw);
      tmp.root.compose(tmp.v.set(n.x, bob, n.z), tmp.q, tmp.s.set(h, h, h));
      const put = (ref: React.RefObject<THREE.InstancedMesh | null>, idx: number, x: number, y: number, z: number, rx = 0) => {
        tmp.e.set(rx, 0, 0);
        tmp.part.compose(tmp.v.set(x, y, z), tmp.q.setFromEuler(tmp.e), tmp.s.set(1, 1, 1));
        tmp.out.multiplyMatrices(tmp.root, tmp.part);
        ref.current?.setMatrixAt(idx, tmp.out);
      };
      put(refs.torso, i, 0, 1.21, 0);
      put(refs.hips, i, 0, 0.9, 0);
      put(refs.head, i, 0, 1.72, 0);
      put(refs.hair, i, 0, 1.83, -0.015);
      put(refs.arm, i * 2, 0.26, 1.48, 0, -sw * 0.8);
      put(refs.arm, i * 2 + 1, -0.26, 1.48, 0, sw * 0.8);
      put(refs.leg, i * 2, 0.1, 0.84, 0, sw);
      put(refs.leg, i * 2 + 1, -0.1, 0.84, 0, -sw);
    }
    for (const ref of Object.values(refs)) if (ref.current) ref.current.instanceMatrix.needsUpdate = true;

    // talk prompt for the nearest student
    if (nearest >= 0) {
      const n = npcs[nearest];
      runtime.interactables.set("npc", {
        id: "npc",
        x: n.x,
        y: p.y,
        z: n.z,
        radius: 3.2,
        space: null,
        label: `Talk to ${n.name}`,
        action: () => {
          talkingTo.current = nearest;
          const s = useGame.getState();
          s.set({ dialogue: { speaker: n.name, lines: pickDialogue(n.x, n.z, runtime.time, s.weather === "rain", n.seed), index: 0 } });
        },
      });
    } else runtime.interactables.delete("npc");
  });

  const common = { castShadow: true, frustumCulled: false } as const;
  return (
    <group>
      <instancedMesh ref={refs.torso} args={[geos.torso, mat, COUNT]} {...common} />
      <instancedMesh ref={refs.hips} args={[geos.hips, mat, COUNT]} {...common} />
      <instancedMesh ref={refs.head} args={[geos.head, mat, COUNT]} {...common} />
      <instancedMesh ref={refs.hair} args={[geos.hair, mat, COUNT]} {...common} />
      <instancedMesh ref={refs.arm} args={[geos.arm, mat, COUNT * 2]} {...common} />
      <instancedMesh ref={refs.leg} args={[geos.leg, mat, COUNT * 2]} {...common} />
    </group>
  );
}
