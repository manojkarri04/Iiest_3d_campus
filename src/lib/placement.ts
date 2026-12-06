/** Derived placement data: building entrances, landmark arrival points, blocked-area tests. */
import { BUILDINGS, Building, LANDMARKS, NETAJI_BHAVAN_ROTATION } from "@/data/landmarks";
import { BOUNDARY, CAMPUS_ROADS, inCampus, inWater } from "./campus";
import { P2, closestOnSegment, distToPolyline, pointInPoly } from "./geo";

export interface Entrance {
  pos: P2; // point on the facade
  normal: P2; // unit vector pointing out of the building
  yaw: number; // yaw that faces the building from outside
}

function nearestRoadPoint(x: number, z: number): { p: P2; d: number } {
  let best: P2 = [x, z];
  let d = Infinity;
  for (const r of CAMPUS_ROADS) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const c = closestOnSegment(x, z, r.pts[i], r.pts[i + 1]);
      const dd = Math.hypot(c[0] - x, c[1] - z);
      if (dd < d) {
        d = dd;
        best = c;
      }
    }
  }
  return { p: best, d };
}
export { nearestRoadPoint };

/** Entrances known from photographs: the door faces this point rather than the nearest road. */
const FACES: Record<string, P2> = {
  // The guest house's long driveway-facing facade, shown in the user-provided photographs.
  "University Guest House": [120, -65],
};
const mainBuilding = BUILDINGS.find((building) => building.name === "Main Academic Building");
if (mainBuilding) FACES["Main Academic Building"] = [mainBuilding.center[0], mainBuilding.center[1] - 100];
const gymnasium = BUILDINGS.find((building) => building.name === "Gymnasium");
// Keep the gate and sign on the east facade.
if (gymnasium) FACES.Gymnasium = [gymnasium.center[0] + 20, gymnasium.center[1]];
const boysHostel = BUILDINGS.find((building) => building.name === "1000-Seater Boys' Hostel");
// Put the hostel gate on its west-facing facade.
if (boysHostel) FACES["1000-Seater Boys' Hostel"] = [boysHostel.center[0] - 30, boysHostel.center[1]];
const library = BUILDINGS.find((building) => building.name === "Ramanujan Central Library");
// Place the library entrance on the west-facing wall.
if (library) FACES["Ramanujan Central Library"] = [library.center[0] - 30, library.center[1]];
const instituteHall = BUILDINGS.find((building) => building.name === "Institute Hall");
if (instituteHall) FACES["Institute Hall"] = [instituteHall.center[0] + 10, instituteHall.center[1]];
const williamsHall = BUILDINGS.find((building) => building.name === "Lt. Williams Hall");
// South is positive world Z; the entrance was moved here at the user's request.
if (williamsHall) FACES["Lt. Williams Hall"] = [williamsHall.center[0], williamsHall.center[1] + 100];

function computeEntrance(b: Building): Entrance {
  const face = FACES[b.name];
  let best: Entrance | null = null;
  let bestD = Infinity;
  const n = b.pts.length;
  for (let i = 0; i < n; i++) {
    const a = b.pts[i];
    const c = b.pts[(i + 1) % n];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 5 && n > 4) continue;
    const mid: P2 = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    let nx = (c[1] - a[1]) / len,
      nz = -(c[0] - a[0]) / len;
    // make the normal point outside the footprint
    if (pointInPoly(mid[0] + nx * 0.6, mid[1] + nz * 0.6, b.pts)) {
      nx = -nx;
      nz = -nz;
    }
    // the door must open onto free space (not a courtyard wall facing another wing)
    if (pointInPoly(mid[0] + nx * 6, mid[1] + nz * 6, b.pts)) continue;
    const probe: P2 = [mid[0] + nx * 4, mid[1] + nz * 4];
    const d = face ? Math.hypot(probe[0] - face[0], probe[1] - face[1]) : nearestRoadPoint(probe[0], probe[1]).d - Math.min(len, 30) * 0.15;
    if (d < bestD) {
      bestD = d;
      best = { pos: mid, normal: [nx, nz], yaw: Math.atan2(-nx, -nz) };
    }
  }
  return best ?? { pos: b.center, normal: [0, 1], yaw: Math.PI };
}

export const ENTRANCES = new Map<string, Entrance>(BUILDINGS.map((b) => [b.name, computeEntrance(b)]));

/** Keep-out circles for structures that have no footprint polygon (src/game/world/Extras.tsx). */
const KEEP_OUT: [string, number][] = [
  ["netaji-bhavan", 22],
  ["amenities-centre", 22],
  ["oval-pavilion", 13],
];

/** Keep-out circles [x, z, radius] registered at runtime by hand-placed set dressing (CampusLife). */
export const EXTRA_KEEP_OUT: [number, number, number][] = [];

/** True if a prop/tree may NOT be placed here. */
export function blocked(x: number, z: number, opts: { building?: number; road?: number; water?: number; campusOnly?: boolean } = {}) {
  const { building = 2.5, road = 1, water = 1.5, campusOnly = true } = opts;
  if (campusOnly && (!inCampus(x, z) || distToPolyline(x, z, BOUNDARY, true) < 2.5)) return true;
  if (inWater(x, z, water)) return true;
  for (const [kx, kz, kr] of EXTRA_KEEP_OUT) if (Math.hypot(kx - x, kz - z) < kr) return true;
  for (const [id, r] of KEEP_OUT) {
    const lm = LANDMARKS.find((l) => l.id === id);
    if (lm && Math.hypot(lm.position[0] - x, lm.position[1] - z) < r) return true;
  }
  for (const b of BUILDINGS) {
    if (x < b.box.minX - building || x > b.box.maxX + building || z < b.box.minZ - building || z > b.box.maxZ + building) continue;
    if (pointInPoly(x, z, b.pts) || distToPolyline(x, z, b.pts, true) < building) return true;
  }
  if (road > -50) {
    for (const r of CAMPUS_ROADS) if (distToPolyline(x, z, r.pts) - r.width / 2 < road) return true;
  }
  return false;
}

const netajiBhavan = LANDMARKS.find((lm) => lm.id === "netaji-bhavan");
if (netajiBhavan && !netajiBhavan.arrival) {
  const [localX, localZ] = [-25, -0.5];
  const c = Math.cos(NETAJI_BHAVAN_ROTATION);
  const s = Math.sin(NETAJI_BHAVAN_ROTATION);
  const x = netajiBhavan.position[0] + localX * c + localZ * s;
  const z = netajiBhavan.position[1] - localX * s + localZ * c;
  netajiBhavan.arrival = [x, z];
}

// Fill in fast-travel arrival points: in front of the entrance for buildings, else the nearest road.
for (const lm of LANDMARKS) {
  if (lm.arrival) continue;
  const b = BUILDINGS.find((bb) => Math.hypot(bb.center[0] - lm.position[0], bb.center[1] - lm.position[1]) < 1);
  const e = b && ENTRANCES.get(b.name);
  if (e) {
    lm.arrival = [e.pos[0] + e.normal[0] * 7, e.pos[1] + e.normal[1] * 7];
    continue;
  }
  const { p } = nearestRoadPoint(lm.position[0], lm.position[1]);
  lm.arrival = p; // road centre-lines are always walkable
}
