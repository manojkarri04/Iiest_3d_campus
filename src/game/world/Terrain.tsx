"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { GeoBuilder } from "@/lib/geoBuilder";
import { BOUNDARY, GREENS, RIVER, ROADS, WATER } from "@/lib/campus";
import { P2 } from "@/lib/geo";
import { M } from "./materials";
import { SegmentWalls } from "./SegmentWalls";

const EXTENT = 1900;
export const WATER_LEVEL = -0.55;
const TILE = 100;
const GROUND_TILES: [number, number][] = [];
for (let x = -650; x < 750; x += TILE) for (let z = -350; z < 450; z += TILE) GROUND_TILES.push([x + TILE / 2, z + TILE / 2]);

/** Flat ribbon along a polyline with mitred joins and world-space UVs (so overlaps are seamless). */
function ribbon(b: GeoBuilder, pts: P2[], width: number, y: number, uvScale = 5) {
  const hw = width / 2;
  const left: P2[] = [];
  const right: P2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[Math.max(0, i - 1)];
    const q = pts[Math.min(pts.length - 1, i + 1)];
    let dx = q[0] - p[0],
      dz = q[1] - p[1];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    left.push([pts[i][0] + dz * hw, pts[i][1] - dx * hw]);
    right.push([pts[i][0] - dz * hw, pts[i][1] + dx * hw]);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = right[i],
      bb = right[i + 1],
      c = left[i + 1],
      d = left[i];
    const base = b.vertexCount;
    for (const v of [a, bb, c, d]) {
      b.pos.push(v[0], y, v[1]);
      b.uv.push(v[0] / uvScale, v[1] / uvScale);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // round caps hide gaps at sharp bends and dead ends
  for (const p of [pts[0], pts[pts.length - 1]]) {
    const base = b.vertexCount;
    const N = 10;
    b.pos.push(p[0], y, p[1]);
    b.uv.push(p[0] / uvScale, p[1] / uvScale);
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const x = p[0] + Math.cos(a) * hw,
        z = p[1] + Math.sin(a) * hw;
      b.pos.push(x, y, z);
      b.uv.push(x / uvScale, z / uvScale);
    }
    for (let i = 0; i < N; i++) b.idx.push(base, base + i + 2, base + i + 1);
  }
}

export function Terrain() {
  const geo = useMemo(() => {
    // the town outside the wall sits on dustier, drier ground than the watered campus
    const ground = new GeoBuilder();
    ground.poly(
      [
        [-EXTENT, -EXTENT],
        [EXTENT, -EXTENT],
        [EXTENT, EXTENT],
        [-EXTENT, EXTENT],
      ],
      0,
      7,
      [BOUNDARY, ...WATER.filter((w) => !w.campus).map((w) => w.pts), ...RIVER],
    );
    const campus = new GeoBuilder();
    campus.poly(BOUNDARY, 0, 7, WATER.filter((w) => w.campus).map((w) => w.pts));

    const lawn = new GeoBuilder();
    const wood = new GeoBuilder();
    const concrete = new GeoBuilder();
    const pool = new GeoBuilder();
    for (const g of GREENS) {
      if (g.kind === "wood") wood.poly(g.pts, 0.015, 5);
      else if (g.kind === "sports") concrete.poly(g.pts, 0.02, 5);
      else if (g.kind === "pool") pool.poly(g.pts, 0.06, 5);
      else if (!g.campus && g.kind === "park") wood.poly(g.pts, 0.015, 5);
      else if (g.campus || g.kind === "playground") lawn.poly(g.pts, g.kind === "pitch" ? 0.03 : 0.02, 6);
    }

    const asphalt = new GeoBuilder();
    const path = new GeoBuilder();
    // red-earth verges either side of the campus roads, as in the road photographs
    const verge = new GeoBuilder();
    for (const r of ROADS) if (r.campus && r.kind !== "footway" && r.kind !== "path") ribbon(verge, r.pts, r.width + 2.6, 0.037);
    ROADS.forEach((r, i) => {
      const y = 0.045 + (i % 7) * 0.0012;
      if (r.kind === "footway" || r.kind === "path" || r.kind === "track") ribbon(path, r.pts, r.width, y + 0.01);
      else ribbon(asphalt, r.pts, r.width, y);
    });

    const water = new GeoBuilder();
    const banks = new GeoBuilder();
    for (const w of WATER) {
      water.poly(w.pts, WATER_LEVEL, 1);
      banks.extrude(w.pts, -2.2, 0.02);
    }
    const river = new GeoBuilder();
    for (const r of RIVER) {
      river.poly(r, WATER_LEVEL - 0.6, 1);
      banks.extrude(r, -2.2, 0.02);
    }
    return {
      ground: ground.build(),
      campus: campus.build(),
      lawn: lawn.build(),
      wood: wood.build(),
      concrete: concrete.build(),
      pool: pool.build(),
      asphalt: asphalt.build(),
      verge: verge.build(),
      path: path.build(),
      water: water.build(),
      river: river.build(),
      banks: banks.build(),
    };
  }, []);

  const poolMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#3fa7c4", roughness: 0.1, metalness: 0.2 }), []);

  useFrame((_, dt) => {
    const n = M.water.normalMap!;
    n.offset.x += dt * 0.004;
    n.offset.y += dt * 0.0025;
    const rn = M.river.normalMap!;
    rn.offset.x += dt * 0.006;
  });

  return (
    <group>
      <mesh geometry={geo.ground} material={M.earth} receiveShadow />
      <mesh geometry={geo.campus} material={M.grass} receiveShadow />
      <mesh geometry={geo.lawn} material={M.lawn} receiveShadow />
      <mesh geometry={geo.wood} material={M.woodFloor} receiveShadow />
      <mesh geometry={geo.concrete} material={M.concrete} receiveShadow />
      <mesh geometry={geo.pool} material={poolMat} />
      <mesh geometry={geo.verge} material={M.verge} receiveShadow />
      <mesh geometry={geo.asphalt} material={M.asphalt} receiveShadow />
      <mesh geometry={geo.path} material={M.path} receiveShadow />
      <mesh geometry={geo.banks} material={M.dirt} />
      <mesh geometry={geo.water} material={M.water} />
      <mesh geometry={geo.river} material={M.river} />
      {/* lake bed so transparent water never shows the sky through the hole */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.2, 0]}>
        <planeGeometry args={[EXTENT * 2, EXTENT * 2]} />
        <meshStandardMaterial color="#2c3a30" roughness={1} />
      </mesh>

      <RigidBody type="fixed" colliders={false}>
        {/* Tiled floor: one enormous cuboid makes Rapier's shape-casts imprecise, so the
            walkable area (campus + margin) is covered by 100 m tiles instead. */}
        {GROUND_TILES.map(([x, z]) => (
          <CuboidCollider key={`${x}:${z}`} args={[TILE / 2, 1, TILE / 2]} position={[x, -1, z]} />
        ))}
        {WATER.filter((w) => w.campus).map((w) => (
          <SegmentWalls key={w.id} pts={w.pts} height={4} thickness={0.5} />
        ))}
      </RigidBody>
    </group>
  );
}
