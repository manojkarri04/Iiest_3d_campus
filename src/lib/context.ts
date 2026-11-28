/**
 * Procedural infill for the town outside the wall. OpenStreetMap has only a few dozen building
 * footprints for Shibpur, but in reality every lane is lined with houses, so we line the mapped
 * streets with plausible plots. These are a backdrop only: positions are invented, not surveyed.
 */
import { BOUNDARY, CONTEXT_BUILDINGS, GREENS, RIVER, ROADS, WATER, WORLD, inCampus } from "./campus";
import { P2, bbox, distToPolyline, pointInPoly, rng, samplePolyline } from "./geo";

export interface FillHouse {
  pts: P2[];
  levels: number;
  cx: number;
  cz: number;
  r: number;
}

export const FILL_HOUSES: FillHouse[] = (() => {
  const r = rng(4242);
  const out: FillHouse[] = [];
  const grid = new Map<string, FillHouse[]>();
  const key = (x: number, z: number) => `${Math.floor(x / 16)}:${Math.floor(z / 16)}`;
  const streets = ROADS.filter((rd) => !rd.campus && rd.kind !== "footway" && rd.kind !== "path" && rd.kind !== "track").map((rd) => ({ rd, box: bbox(rd.pts) }));
  const openSpace = GREENS.filter((g) => !g.campus);
  const free = (cx: number, cz: number, rad: number) => {
    if (cx < WORLD.minX - 40 || cx > WORLD.maxX + 40 || cz < WORLD.minZ - 40 || cz > WORLD.maxZ + 40) return false;
    if (inCampus(cx, cz) || distToPolyline(cx, cz, BOUNDARY, true) < rad + 4) return false;
    if (RIVER.some((p) => pointInPoly(cx, cz, p) || distToPolyline(cx, cz, p, true) < rad + 6)) return false;
    if (WATER.some((w) => pointInPoly(cx, cz, w.pts) || distToPolyline(cx, cz, w.pts, true) < rad + 2)) return false;
    if (openSpace.some((g) => cx > g.box.minX && cx < g.box.maxX && cz > g.box.minZ && cz < g.box.maxZ && pointInPoly(cx, cz, g.pts))) return false;
    if (CONTEXT_BUILDINGS.some((b) => cx > b.box.minX - rad && cx < b.box.maxX + rad && cz > b.box.minZ - rad && cz < b.box.maxZ + rad)) return false;
    for (const { rd, box } of streets) {
      if (cx < box.minX - 20 || cx > box.maxX + 20 || cz < box.minZ - 20 || cz > box.maxZ + 20) continue;
      if (distToPolyline(cx, cz, rd.pts) < rd.width / 2 + rad * 0.72) return false;
    }
    const gx = Math.floor(cx / 16),
      gz = Math.floor(cz / 16);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const h of grid.get(`${gx + i}:${gz + j}`) ?? []) if (Math.hypot(h.cx - cx, h.cz - cz) < (h.r + rad) * 0.9) return false;
    return true;
  };
  for (const row of [0, 1]) {
    for (const { rd } of streets) {
      samplePolyline(rd.pts, 10.5, 3 + r() * 4).forEach((s) => {
        for (const side of [-1, 1]) {
          if (r() < (row ? 0.3 : 0.08)) continue;
          const w = 6.5 + r() * 4.5,
            d = 6.5 + r() * 5;
          const off = rd.width / 2 + 1.2 + r() * 2 + d / 2 + row * (11 + r() * 3);
          const cx = s.p[0] + s.dir[1] * side * off,
            cz = s.p[1] - s.dir[0] * side * off;
          const rad = Math.max(w, d) / 2;
          if (!free(cx, cz, rad)) continue;
          const ux = s.dir[0],
            uz = s.dir[1];
          const pts: P2[] = ([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as P2[]).map(([a, b]) => [cx + ux * a - uz * b, cz + uz * a + ux * b] as P2);
          const k = r();
          const h: FillHouse = { pts, levels: k < 0.25 ? 1 : k < 0.62 ? 2 : k < 0.88 ? 3 : k < 0.97 ? 4 : 5, cx, cz, r: rad };
          out.push(h);
          const kk = key(cx, cz);
          if (!grid.has(kk)) grid.set(kk, []);
          grid.get(kk)!.push(h);
        }
      });
    }
  }
  return out;
})();
