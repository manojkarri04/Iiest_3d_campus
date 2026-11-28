/**
 * Typed access to the generated OpenStreetMap campus dataset.
 * The generator stores [east, north]; the game uses [x, z] with z = -north (three.js convention).
 */
import raw from "@/data/campus.generated.json";
import { P2, bbox, centroid, distToPolyline, pointInPoly, signedArea } from "./geo";

type RawPts = number[][];
const conv = (pts: RawPts): P2[] => pts.map((p) => [p[0], -p[1]] as P2);

export interface Footprint {
  id: number;
  name: string | null;
  kind: string;
  levels?: number;
  pts: P2[];
  center: P2;
  area: number;
  box: ReturnType<typeof bbox>;
}
export interface Road {
  id: number;
  kind: string;
  name: string | null;
  campus: boolean;
  nodes: number[];
  pts: P2[];
  width: number;
}
export interface Area {
  id: number;
  name: string | null;
  kind: string;
  campus: boolean;
  pts: P2[];
  center: P2;
  box: ReturnType<typeof bbox>;
}

const ROAD_WIDTH: Record<string, number> = {
  primary: 11,
  tertiary: 9,
  residential: 6,
  living_street: 5,
  service: 4.5,
  track: 3,
  footway: 2.4,
  path: 2,
};

function footprint(b: { id: number; name?: string | null; kind: string; levels?: number; pts: RawPts }): Footprint {
  const pts = conv(b.pts);
  return {
    id: b.id,
    name: b.name ?? null,
    kind: b.kind,
    levels: b.levels,
    pts,
    center: centroid(pts),
    area: Math.abs(signedArea(pts)),
    box: bbox(pts),
  };
}
function area(a: { id: number; name?: string | null; kind?: string; campus: boolean; pts: RawPts }, kind?: string): Area {
  const pts = conv(a.pts);
  return { id: a.id, name: a.name ?? null, kind: kind ?? a.kind ?? "", campus: a.campus, pts, center: centroid(pts), box: bbox(pts) };
}

const data = raw as unknown as {
  meta: { origin: { lat: number; lon: number }; bbox: number[]; osmTimestamp: string; license: string };
  boundary: RawPts;
  buildings: { id: number; name: string | null; kind: string; levels?: number; pts: RawPts }[];
  contextBuildings: { id: number; name: string | null; kind: string; levels?: number; pts: RawPts }[];
  roads: { id: number; kind: string; name: string | null; campus: boolean; nodes: number[]; pts: RawPts }[];
  water: { id: number; name: string | null; campus: boolean; pts: RawPts }[];
  greens: { id: number; name: string | null; kind: string; campus: boolean; pts: RawPts }[];
  gates: { id: number; name: string | null; pts: RawPts }[];
  river: RawPts[];
};

export const META = data.meta;
/** World extents in game coordinates. */
export const WORLD = { minX: data.meta.bbox[0], maxX: data.meta.bbox[2], minZ: -data.meta.bbox[3], maxZ: -data.meta.bbox[1] };
export const BOUNDARY: P2[] = conv(data.boundary);
export const OSM_BUILDINGS: Footprint[] = data.buildings.map(footprint);
export const CONTEXT_BUILDINGS: Footprint[] = data.contextBuildings.map(footprint);
export const ROADS: Road[] = data.roads.map((r) => ({ ...r, pts: conv(r.pts), width: ROAD_WIDTH[r.kind] ?? 4 }));
export const CAMPUS_ROADS = ROADS.filter((r) => r.campus);
export const WATER: Area[] = data.water.map((w) => area(w, "water"));
export const GREENS: Area[] = data.greens.map((g) => area(g));
export const RIVER: P2[][] = data.river.map(conv);
export const OSM_GATES = data.gates.map((g) => ({ ...g, pts: conv(g.pts) }));

/** Convert WGS84 to game coordinates (same projection as the generator). */
export function latLonToWorld(lat: number, lon: number): P2 {
  const { lat: LAT0, lon: LON0 } = META.origin;
  return [(lon - LON0) * 111320 * Math.cos((LAT0 * Math.PI) / 180), -(lat - LAT0) * 110574];
}

export const inCampus = (x: number, z: number) => pointInPoly(x, z, BOUNDARY);

export function inWater(x: number, z: number, margin = 0): boolean {
  for (const w of WATER) {
    if (x < w.box.minX - margin || x > w.box.maxX + margin || z < w.box.minZ - margin || z > w.box.maxZ + margin) continue;
    if (pointInPoly(x, z, w.pts)) return true;
    if (margin > 0 && distToPolyline(x, z, w.pts, true) < margin) return true;
  }
  return false;
}

export function roadDistance(x: number, z: number, roads: Road[] = CAMPUS_ROADS): number {
  let d = Infinity;
  for (const r of roads) {
    const dd = distToPolyline(x, z, r.pts) - r.width / 2;
    if (dd < d) d = dd;
  }
  return d;
}

export function greenAt(x: number, z: number): Area | null {
  for (const g of GREENS) {
    if (x < g.box.minX || x > g.box.maxX || z < g.box.minZ || z > g.box.maxZ) continue;
    if (pointInPoly(x, z, g.pts)) return g;
  }
  return null;
}
