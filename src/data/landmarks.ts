/**
 * Structured campus dataset: every building footprint and landmark used by the game,
 * with its reference source and verification status.
 *
 *  verification
 *   - "osm"     footprint AND name come from OpenStreetMap (geographically verified)
 *   - "gmaps"   OSM footprint (or none) + identity/position taken from a Google Maps place pin
 *   - "approx"  position, footprint or identity is an explicit approximation (see `note`)
 *
 * Architecture (heights, facade style, colours) is ALWAYS an artistic approximation:
 * no surveyed elevations are publicly available. Storey counts are estimates unless OSM
 * carries building:levels.
 *
 * To add a building: add its OSM way id here (or an `approxFootprint`) and pick a style.
 */
import { P2, centroid } from "@/lib/geo";
import { GREENS, OSM_BUILDINGS, WATER, Footprint, latLonToWorld } from "@/lib/campus";
import { bbox, signedArea } from "@/lib/geo";

export type Verification = "osm" | "gmaps" | "approx";
export type BuildingStyle =
  | "main" // cream institutional block with red bands
  | "colonial" // exposed red brick, white trim, arched openings
  | "gothic" // pale lime-washed walls, pointed arches (old Bishop's College quadrangle)
  | "modern" // concrete & ribbon glazing
  | "hostel" // painted hostel block
  | "institutional" // plain painted PWD-style block
  | "industrial" // brick workshop shed
  | "library"
  | "williams"
  | "workshop" // white lime-washed Gothic range
  | "slater" // cream hall with red buttresses
  | "hallred" // maroon hall with cream window panels
  | "hostel14" // grey concrete balcony block
  | "whitewash"
  | "finblock" // cream block with terracotta-orange fins
  | "gothicpink" // pink quadrangle range with green shutters
  | "wolfenden" // salmon-pink hall with cream surrounds
  | "hostel15" // yellow and pink balcony block
  | "bighostel" // tall multi-storey hostel
  | "guest" // peach guest house with orange bands
  | "tower"
  | "gymnasium"
  | "institutehall"
  | "itmanagement"
  | "annex";

export interface BuildingMeta {
  osmId?: number;
  name: string;
  style: BuildingStyle;
  levels: number;
  verification: Verification;
  note?: string;
  /** World-space [east, south] translation applied to the source footprint in metres. */
  offset?: P2;
  /** Used when OSM has no footprint: rectangle [cx, cz, width, depth, rotationDeg]. */
  approxRect?: [number, number, number, number, number];
  /** Drawn by a dedicated component (ClockTower, Extras) instead of the generic generator. */
  custom?: boolean;
  /** Optional Blender-exported model that replaces the procedural building (public/models/*.glb). */
  model?: string;
}

const OSM = "OpenStreetMap (ODbL)";
const GM = "Google Maps place pin";
const INSTITUTE_HALL_POSITION = latLonToWorld(22.555534, 88.306556);
const GYMNASIUM_POSITION = latLonToWorld(22.555595, 88.303411);
const ACADEMIC_ANNEX_POSITION = latLonToWorld(22.5549, 88.308056);
const BOYS_HOSTEL_POSITION = latLonToWorld(22.554537, 88.30998);
const BOYS_HOSTEL_BLOCK_BASE_POSITION = latLonToWorld(22.555055, 88.310245);
const BOYS_HOSTEL_BLOCK_ROTATION = 102;
const BOYS_HOSTEL_BLOCK_NORTH_WEST_OFFSET = 10 / Math.SQRT2;
const BOYS_HOSTEL_BLOCK_POSITION: P2 = [
  BOYS_HOSTEL_BLOCK_BASE_POSITION[0] - BOYS_HOSTEL_BLOCK_NORTH_WEST_OFFSET,
  BOYS_HOSTEL_BLOCK_BASE_POSITION[1] - BOYS_HOSTEL_BLOCK_NORTH_WEST_OFFSET,
];

export const BUILDING_META: BuildingMeta[] = [
  // ── Academic core ─────────────────────────────────────────────────────────
  { name: "Academic Annex", style: "annex", levels: 6, verification: "approx",
    approxRect: [ACADEMIC_ANNEX_POSITION[0], ACADEMIC_ANNEX_POSITION[1], 26, 16, 11],
    note: "Approximate footprint and facade reconstructed from the user-provided photographs at 22.554900, 88.308056." },
  { osmId: 517920591, name: "Main Academic Building", style: "main", levels: 4, verification: "gmaps", offset: [7.04, 1.04], custom: true,
    note: "OSM footprint (unnamed). Identified from Google Maps pins for the institute, CSE, EE, ETC, Metallurgy and the Institute Canteen, which all fall inside this footprint. Shifted about 7.1 m east/south per user request to meet the IT & Management block; the source OSM footprint is unchanged." },
  { name: "Institute Hall", style: "institutehall", levels: 2, verification: "approx",
    approxRect: [INSTITUTE_HALL_POSITION[0], INSTITUTE_HALL_POSITION[1], 18, 13, 0],
    note: "Approximate footprint and two-storey massing at the user-provided coordinates 22.555534, 88.306556, informed by the user-provided photographs." },
  { osmId: 517920590, name: "Academic Block (West)", style: "main", levels: 3, verification: "approx",
    note: "OSM footprint (unnamed university building). Name is a placeholder." },
  { osmId: 517920592, name: "IT & Management Sciences Block", style: "itmanagement", levels: 4, verification: "gmaps",
    note: "OSM footprint; Google Maps pins for Dept. of Information Technology and School of Management Sciences. Facade matches the user-provided photos of the yellow academic blocks; the entrance block is centered on this facade per user request." },
  { osmId: 517920593, name: "Civil, Aerospace & Mechanical Block", style: "finblock", levels: 4, verification: "gmaps",
    note: "OSM footprint; Google Maps pins for Civil, Aerospace & Applied Mechanics and Mechanical Engineering." },
  { osmId: 517920585, name: "Science and Technology Building", style: "modern", levels: 8, verification: "osm", custom: true,
    note: "Eight storeys per the institute's campus page. OSM name 'UCO Bank and SnT building'. User-provided point 22.553978, 88.306370 falls inside this footprint; mapped placement is retained. Facade refined from the supplied photos." },
  { osmId: 517920577, name: "Ramanujan Central Library", style: "library", levels: 3, verification: "osm", custom: true },
  { osmId: 517920589, name: "Workshop Complex", style: "workshop", levels: 1, verification: "osm" },
  { osmId: 517920588, name: "ITI College", style: "institutional", levels: 2, verification: "osm" },
  { osmId: 517920587, name: "BE College Model School", style: "institutional", levels: 2, verification: "osm" },
  { osmId: 517920600, name: "Clock Tower", style: "tower", levels: 5, verification: "gmaps", custom: true,
    note: "Unnamed octagonal OSM footprint ~15 m from the Google Maps 'Clock tower' pin. Tower form is approximated." },
  { osmId: 517920599, name: "Meditation Centre", style: "institutional", levels: 1, verification: "osm", custom: true },
  // ── Old Bishop's College quadrangle ───────────────────────────────────────
  { osmId: 517922500, name: "Madhusudan Bhavan", style: "gothic", levels: 2, verification: "gmaps",
    note: "OSM footprint (unnamed); Google Maps 'Madhusudan Bhavan' pin is 4 m from its centroid." },
  { osmId: 517922496, name: "Heritage Block A", style: "gothicpink", levels: 2, verification: "approx", note: "OSM footprint; real name unknown." },
  { osmId: 517922497, name: "Heritage Block B", style: "gothic", levels: 2, verification: "approx", note: "OSM footprint; real name unknown." },
  { osmId: 517922498, name: "Heritage Block C", style: "gothicpink", levels: 2, verification: "approx", note: "OSM footprint; real name unknown." },
  { osmId: 517922501, name: "Heritage Block D", style: "gothic", levels: 2, verification: "approx", note: "OSM footprint; real name unknown." },
  // ── Halls of residence ────────────────────────────────────────────────────
  { osmId: 517920601, name: "Wolfenden Hall", style: "wolfenden", levels: 3, verification: "osm" },
  { osmId: 517920596, name: "Pandya Hall", style: "colonial", levels: 3, verification: "osm" },
  { osmId: 517920576, name: "Richardson Hall", style: "hallred", levels: 3, verification: "osm" },
  { osmId: 517920569, name: "Macdonald Hall", style: "hallred", levels: 3, verification: "osm" },
  { osmId: 517920618, name: "Slater Hall", style: "slater", levels: 1, verification: "osm" },
  { osmId: 517920623, name: "Downing Hall", style: "gothic", levels: 2, verification: "osm" },
  { osmId: 517920633, name: "Lt. Williams Hall", style: "williams", levels: 8, verification: "approx",
    note: "The eight-storey massing is estimated from the user-provided front and rear photographs; the OSM footprint is retained." },
  { osmId: 517920570, name: "Sengupta Hall", style: "hallred", levels: 3, verification: "osm" },
  { osmId: 517920575, name: "Sen Hall", style: "colonial", levels: 3, verification: "gmaps", note: "OSM footprint (unnamed); Google Maps 'Sen Hall' pin." },
  { osmId: 517920602, name: "Sister Nivedita Ladies' Hostel", style: "hostel", levels: 4, verification: "osm" },
  { osmId: 517920612, name: "Hostel 7", style: "hostel", levels: 3, verification: "osm" },
  { osmId: 517920609, name: "Hostel 8", style: "hostel", levels: 3, verification: "osm" },
  { osmId: 517920607, name: "Hostel 9", style: "hostel", levels: 3, verification: "osm" },
  { osmId: 517920605, name: "Hostel 10", style: "hostel", levels: 3, verification: "osm" },
  { osmId: 517920615, name: "Hostel 11", style: "hostel", levels: 3, verification: "osm" },
  { osmId: 517920620, name: "Hostel 13", style: "hostel", levels: 3, verification: "osm" },
  { osmId: 517920572, name: "Hostel 14", style: "hostel14", levels: 5, verification: "osm" },
  { osmId: 517920573, name: "Hostel 15", style: "hostel15", levels: 5, verification: "osm" },
  { osmId: 517920574, name: "Hostel 16", style: "hostel14", levels: 5, verification: "approx", note: "OSM footprint (unnamed) next to Hostel 15; name assumed." },
  { osmId: 517920629, name: "Pratichi Staff Quarters", style: "hostel", levels: 4, verification: "osm" },
  // ── Services ──────────────────────────────────────────────────────────────
  { osmId: 517920595, name: "Institute Hospital", style: "whitewash", levels: 2, verification: "osm" },
  { osmId: 517920542, name: "University Guest House", style: "guest", levels: 2, verification: "osm" },
  { name: "Gymnasium", style: "gymnasium", levels: 1, verification: "approx",
    approxRect: [GYMNASIUM_POSITION[0], GYMNASIUM_POSITION[1], 36, 12, 180],
    note: "Approximate footprint and orientation reconstructed from the user-provided photos and the institute's campus photographs." },
  // ── Not in OSM: placed from Google Maps pins with placeholder footprints ──
  { name: "1000-Seater Boys' Hostel", style: "bighostel", levels: 8, verification: "approx",
    approxRect: [BOYS_HOSTEL_POSITION[0], BOYS_HOSTEL_POSITION[1], 70, 16, 102],
    note: "Approximate 70 x 16 m footprint and facade reconstructed from the user-provided photographs at 22.554537, 88.309980. The prompt latitude was normalized from 22.55.4537 to match the existing map placement." },
  { name: "Boys' Hostel Block", style: "hostel", levels: 3, verification: "approx",
    approxRect: [BOYS_HOSTEL_BLOCK_POSITION[0], BOYS_HOSTEL_BLOCK_POSITION[1], 36, 20, BOYS_HOSTEL_BLOCK_ROTATION],
    note: "Approximate three-storey block reconstructed from the user-provided photograph at 22.555055, 88.310245 and shifted 5 m further northwest per user request (10 m total from the original point). Its footprint is aligned parallel to the 1000-Seater Boys' Hostel. The navigation name is provisional; the official name and surveyed footprint are unknown." },
];

export interface Building extends Omit<Footprint, "name"> {
  name: string;
  meta: BuildingMeta;
  height: number;
}

const LEVEL_H: Record<BuildingStyle, number> = {
  main: 3.9, colonial: 3.5, gothic: 4.8, modern: 3.7, hostel: 3.3, institutional: 3.6, industrial: 4.5, library: 4.2, williams: 3.3, workshop: 7.5, slater: 6.8, hallred: 3.5, hostel14: 3.2, whitewash: 4.4, tower: 4.6, finblock: 3.8, itmanagement: 3.8, gothicpink: 4.8, wolfenden: 3.5, hostel15: 3.2, bighostel: 3.2, guest: 3.5, gymnasium: 6.8, institutehall: 3.3, annex: 3.5,
};
export const levelHeight = (s: BuildingStyle) => LEVEL_H[s];

function rectFootprint(id: number, name: string, [cx, cz, w, d, rot]: [number, number, number, number, number]): Footprint {
  const a = (rot * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  const pts = ([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as P2[]).map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c] as P2);
  return { id, name, kind: "approx", pts, center: centroid(pts), area: Math.abs(signedArea(pts)), box: bbox(pts) };
}

/** All campus buildings (OSM footprints + flagged placeholders) joined with their metadata. */
export const BUILDINGS: Building[] = (() => {
  const byId = new Map(OSM_BUILDINGS.map((b) => [b.id, b]));
  const out: Building[] = [];
  let synthetic = -1;
  for (const meta of BUILDING_META) {
    const fp = meta.osmId ? byId.get(meta.osmId) : meta.approxRect ? rectFootprint(synthetic--, meta.name, meta.approxRect) : undefined;
    if (!fp) continue; // graceful: dataset entry without geometry is skipped
    if (meta.osmId) byId.delete(meta.osmId);
    const offset = meta.offset;
    const pts = offset ? fp.pts.map(([x, z]) => [x + offset[0], z + offset[1]] as P2) : fp.pts;
    const geometry: Footprint = offset ? { ...fp, pts, center: centroid(pts), box: bbox(pts) } : fp;
    out.push({ ...geometry, name: meta.name, meta, height: meta.levels * LEVEL_H[meta.style] });
  }
  // Any OSM building we did not describe still gets rendered, generically.
  for (const fp of byId.values()) {
    const meta: BuildingMeta = { osmId: fp.id, name: fp.name ?? "Campus building", style: "institutional", levels: fp.levels ?? 2, verification: "osm" };
    out.push({ ...fp, name: meta.name, meta, height: meta.levels * LEVEL_H.institutional });
  }
  return out;
})();

export const buildingByName = (name: string) => BUILDINGS.find((b) => b.name === name);

// ───────────────────────────────────────────────────────────────────────────
// Landmarks: things shown on the map, discoverable, and fast-travel targets.
// ───────────────────────────────────────────────────────────────────────────
export type LandmarkCategory = "academic" | "heritage" | "gate" | "hostel" | "ground" | "water" | "facility";

export interface Landmark {
  id: string;
  name: string;
  category: LandmarkCategory;
  /** [x, z] world position of the landmark itself. */
  position: P2;
  /** Where fast travel drops the player (filled in at runtime from nearest road if absent). */
  arrival?: P2;
  verification: Verification;
  sources: string[];
  purpose: string;
  history: string;
  note?: string;
  discoverRadius: number;
  interior?: "main" | "library";
}

const at = (name: string): P2 => buildingByName(name)?.center ?? [0, 0];
const ll = (lat: number, lon: number) => latLonToWorld(lat, lon);
export const CEMETERY_SITE_POSITION: P2 = ll(22.556392, 88.306058);
const TAGORE_STATUE_POSITION: P2 = ll(22.556727, 88.307251);
const neemLake = WATER.find((area) => area.name === "Neem Lake");
const NATURE_STUDY_PARK_POSITION: P2 = neemLake ? [neemLake.center[0] + 73, neemLake.center[1] - 13] : [-270, -39];
const VOLLEYBALL_COURT_POSITION = ll(22.555548, 88.307815);
export const NETAJI_BHAVAN_ROTATION = -Math.PI / 2;

export const LANDMARKS: Landmark[] = [
  {
    id: "academic-annex", name: "Academic Annex", category: "academic", position: at("Academic Annex"), verification: "approx",
    sources: ["User-provided coordinates: 22.554900, 88.308056", "User-provided photographs"],
    purpose: "Academic teaching and support building.", history: "—",
    note: "Approximate footprint and facade reconstructed from the user-provided photographs.", discoverRadius: 35,
  },
  {
    id: "boys-hostel-block", name: "Boys' Hostel Block", category: "hostel", position: at("Boys' Hostel Block"), verification: "approx",
    sources: ["User-provided coordinates: 22.555055, 88.310245", "User-provided photograph"],
    purpose: "Hostel block beside the 1000-Seater Boys' Hostel.", history: "—",
    note: "Photo-informed three-storey approximation, aligned parallel to the 1000-Seater Boys' Hostel. The navigation name is provisional; the official name and surveyed footprint are unknown.", discoverRadius: 35,
  },
  {
    id: "clock-tower", name: "Clock Tower", category: "heritage", position: at("Clock Tower"), verification: "gmaps",
    sources: [OSM + " way 517920600 (unnamed footprint)", GM + " 22.55618, 88.30562", "iiests.ac.in – 'Iconic Clock Tower' write-up (Feb 2024)"],
    purpose: "The institute's emblem and meeting point at the heart of the campus. The tower also serves as a water tank.",
    history: "A five-storey tower housing a turret clock by Gillett & Johnston of Croydon (1919), presented by alumnus Sir R. N. Mookerjee (Civil Engineering, 1883). The clock was restored to working order by the Mechanical Engineering Department in February 2024.",
    note: "Rebuilt from seven Wikimedia Commons photographs: cream shaft with red toothed quoins, lancet blind arches, green hipped roof with four clock dormers and a cockerel weather vane. Dimensions are estimated from the photographs. See references/clock-tower.", discoverRadius: 45,
  },
  {
    id: "main-building", name: "Main Academic Building", category: "academic", position: at("Main Academic Building"), verification: "gmaps",
    sources: [OSM + " way 517920591", GM + " (institute, CSE, EE, ETC, Metallurgy pins)"],
    purpose: "Four-storey academic complex housing several engineering departments, classrooms, laboratories and the Institute Canteen.",
    history: "The institute began in 1856 as the Civil Engineering College in the Writers' Building, Calcutta, moved to the Bishop's College premises at Shibpur in 1880, became Bengal Engineering College in 1921, BESU in 2004 and IIEST Shibpur in 2014.",
    note: "Enterable. The interior is a representative corridor/classroom layout, not a survey of the real floor plan.", discoverRadius: 70, interior: "main",
  },
  {
    id: "institute-hall", name: "Institute Hall", category: "academic", position: at("Institute Hall"), verification: "approx",
    sources: ["User-provided coordinates: 22.555534, 88.306556", "User-provided photograph"],
    purpose: "Assembly and events hall used for convocations, cultural programmes and examinations.",
    history: "Located on the northern side of the main academic complex.",
    note: "Separate one-storey building with an approximate footprint, informed by the user-provided photograph.", discoverRadius: 30,
  },
  {
    id: "madhusudan-bhavan", name: "Madhusudan Bhavan", category: "heritage", position: at("Madhusudan Bhavan"), verification: "gmaps",
    sources: [OSM + " way 517922500 (unnamed footprint)", GM + " 22.55515, 88.30430"],
    purpose: "Heritage building in the old quadrangle, named after the poet Michael Madhusudan Dutt, who studied at Bishop's College.",
    history: "Bishop's College occupied this riverside site from the 1820s; the engineering college took over the premises in 1880. The Gothic-revival buildings around this quadrangle are the oldest on campus.",
    note: "Gatehouse with twin crenellated turrets facing the Oval, rebuilt from eleven Wikimedia Commons photographs. See references/madhusudan-bhavan.", discoverRadius: 45,
  },
  {
    id: "first-gate", name: "1856 Centenary Gate (First Gate)", category: "gate", position: ll(22.5575471, 88.3069106), verification: "osm",
    sources: [OSM + " way 517920556 'First Gate'", GM + " 'IIEST First Gate'"],
    purpose: "Main entrance from College Road, next to the B.E. College bus stop.",
    history: "Named for the college's 1956 centenary. The low boundary wall beside the gate carries the lettering '1856 CENTENARY GATE'; the signboard above the guard canopy names the institute in English, Hindi and Bengali.",
    note: "Rebuilt from Wikimedia Commons photographs (2013, CC BY 3.0 Biswarup Ganguly; 2018, CC BY-SA 4.0 Sumasa) and the image on iiests.ac.in. See references/centenary-gate.", discoverRadius: 40,
  },
  {
    id: "second-gate", name: "Second Gate", category: "gate", position: ll(22.5578461, 88.3035785), verification: "osm",
    sources: [OSM + " way 517920603 'Second Gate'", GM + " '2nd Gate, IIEST'"],
    purpose: "Western entrance from College Road, closest to the hostels 7–11 and the Botanic Garden.",
    history: "—", note: "Rebuilt from the official photo: cream columns carrying stacked orange-edged slabs.", discoverRadius: 35,
  },
  {
    id: "third-gate", name: "Third Gate", category: "gate", position: ll(22.554683, 88.3007968), verification: "gmaps",
    sources: [GM + " 'IIEST 3rd Gate' 22.55468, 88.30080"],
    purpose: "South-western gate near Downing Hall, towards the Botanic Garden ferry ghat.",
    history: "—", discoverRadius: 35,
  },
  {
    id: "snt", name: "Science and Technology Building", category: "academic", position: at("Science and Technology Building"), verification: "osm",
    sources: [OSM + " way 517920585", GM + " 'S&T Building, IIEST Shibpur'", "User-provided coordinates: 22.553978, 88.306370", "User-provided photographs"],
    purpose: "Houses administrative offices, the UCO Bank branch, and the Architecture, Earth Sciences and Mechatronics units.",
    history: "Eight storeys and about 14,400 m². A red ribbed dome sits over the main entrance, with a terracotta stair tower at one end.", note: "Rebuilt from institute and user-provided photographs. The supplied coordinate falls within the mapped footprint, which remains the building placement; see references/science-technology-building.", discoverRadius: 55,
  },
  {
    id: "library", name: "Ramanujan Central Library", category: "academic", position: at("Ramanujan Central Library"), verification: "osm",
    sources: [OSM + " way 517920577", "User-provided coordinates: 22.555003, 88.308909", "User-provided photographs", "Wikipedia – IIEST Shibpur"],
    purpose: "Central library: about 3,000 m², 158,000 books and 41,000 bound journal volumes, including rare nineteenth-century titles.",
    history: "Named after Srinivasa Ramanujan. Member of the e-ShodhSindhu consortium.",
    note: "Enterable. Interior is representative.", discoverRadius: 50, interior: "library",
  },
  {
    id: "workshop", name: "Workshop Complex", category: "heritage", position: at("Workshop Complex"), verification: "osm",
    sources: [OSM + " way 517920589", "Wikipedia – IIEST Shibpur"],
    purpose: "Nine shops (carpentry, smithy, welding, fitting, machine, foundry, boiler, electric, automobile) covering about 8,500 m².",
    history: "The old workshop complex is where the engineering college first operated on this campus; it is regarded as a heritage structure.", discoverRadius: 50,
  },
  {
    id: "oval", name: "The Oval", category: "ground", position: [-103, -34], verification: "osm",
    sources: [OSM + " way 469377233 'Oval'"],
    purpose: "The main sports ground — cricket, football and the annual athletics meet.",
    history: "Named, like Lords, after the London cricket ground.", discoverRadius: 60,
  },
  {
    id: "lords", name: "Lords Ground", category: "ground", position: [252, -71], verification: "osm",
    sources: [OSM + " way 517920551 'Lords'", GM + " 'Lord's Ground, IIEST, Shibpur'"],
    purpose: "Large open ground on the eastern side, ringed by a road and the eastern halls.",
    history: "Named, like the Oval, after the London cricket ground.", discoverRadius: 60,
  },
  {
    id: "parade-ground", name: "Parade Ground", category: "ground", position: [183, 84], verification: "approx",
    sources: [OSM + " way 517920584 (unnamed lawn)", "oldwww.iiests.ac.in campus page – 'Main Building viewed from Parade Ground'"],
    purpose: "The lawn in front of the Main Academic Building, used for parades and assemblies.",
    history: "The institute's own caption places the Parade Ground in front of the Main Building. The only mapped lawn adjoining the building is this unnamed OSM polygon, so the identification is an inference, not a labelled fact.", discoverRadius: 45,
  },
  {
    id: "bidisha", name: "Bidisha Lake", category: "water", position: [-13, 51], verification: "osm",
    sources: [OSM + " way 517920538 'Bidisha Lake'"],
    purpose: "The lake between the Oval and the academic area.", history: "—", discoverRadius: 50,
  },
  {
    id: "neem-lake", name: "Neem Lake", category: "water", position: [-346, -28], verification: "osm",
    sources: [OSM + " way 225522457 'Neem Lake'"],
    purpose: "Lake in the western hostel zone between Slater Hall and Hostel 13.", history: "—", discoverRadius: 50,
  },
  {
    id: "slater", name: "Slater Hall", category: "hostel", position: at("Slater Hall"), verification: "osm",
    sources: [OSM + " way 517920618"], purpose: "One of the old halls of residence in the western hostel zone.", history: "—", discoverRadius: 35,
  },
  {
    id: "wolfenden", name: "Wolfenden Hall", category: "hostel", position: at("Wolfenden Hall"), verification: "osm",
    sources: [OSM + " way 517920601"], purpose: "Hall of residence near the Second Gate and the hospital.", history: "—", discoverRadius: 35,
  },
  {
    id: "richardson", name: "Richardson Hall", category: "hostel", position: at("Richardson Hall"), verification: "osm",
    sources: [OSM + " way 517920576", GM + " 'Richardson Hall'"], purpose: "Hall of residence north of Lords ground.", history: "—", discoverRadius: 35,
  },
  {
    id: "macdonald", name: "Macdonald Hall", category: "hostel", position: at("Macdonald Hall"), verification: "osm",
    sources: [OSM + " way 517920569 'McDonald Hostel'"], purpose: "Hall of residence at the north-east corner of Lords ground.", history: "—", discoverRadius: 35,
  },
  {
    id: "sengupta", name: "Sengupta & Sen Halls", category: "hostel", position: at("Sengupta Hall"), verification: "osm",
    sources: [OSM + " way 517920570", GM + " 'Sen Hall'"], purpose: "Eastern halls of residence beside Hostels 14, 15 and 16.", history: "—", discoverRadius: 40,
  },
  {
    id: "west-hostels", name: "Hostels 7–11", category: "hostel", position: at("Hostel 9"), verification: "osm",
    sources: [OSM + " ways 517920605–517920615"], purpose: "Cluster of hostel blocks in the north-west of the campus.", history: "—", discoverRadius: 45,
  },
  {
    id: "downing", name: "Downing Hall", category: "hostel", position: at("Downing Hall"), verification: "osm",
    sources: [OSM + " way 517920623", GM + " 'Downing Hall'"], purpose: "Old hall of residence at the far western end near the Third Gate.", history: "—", discoverRadius: 40,
  },
  {
    id: "hospital", name: "Institute Hospital", category: "facility", position: at("Institute Hospital"), verification: "osm",
    sources: [OSM + " way 517920595 'IIEST Hospital'"], purpose: "Campus health centre.", history: "—", discoverRadius: 35,
  },
  {
    id: "pool", name: "Swimming Pool & Sports Centre", category: "facility", position: [-266, 161], verification: "osm",
    sources: [OSM + " ways 517920635, 517920637"], purpose: "Swimming pool and sports complex on the south-western side.", history: "—", discoverRadius: 35,
  },
  {
    id: "spm-hall", name: "SPM Hall (1000 Seater)", category: "hostel", position: at("SPM Hall (1000 seater)"), verification: "gmaps",
    sources: ["IIEST Shibpur Campus Map", "Satellite Survey"],
    purpose: "15-storey mega hostel complex housing 1000 students, equipped with modern residential amenities.",
    history: "Named in honor of Dr. Syama Prasad Mookerjee. It is the tallest residential building on the IIEST Shibpur campus.",
    discoverRadius: 50,
  },
  {
    id: "spm-mess", name: "1000 Seater Mess", category: "facility", position: at("1000 Seater Mess"), verification: "gmaps",
    sources: ["IIEST Shibpur Campus Map", "Satellite Survey"],
    purpose: "Dedicated multi-level dining hall and kitchen facility serving the residents of SPM Hall.",
    history: "Adjoins the SPM Hall (1000 Seater) complex on the eastern perimeter.",
    discoverRadius: 35,
  },
];

// Structures modelled in src/game/world/Extras.tsx from the institute's campus-page photographs.
{
  const oval = GREENS.find((g) => g.name === "Oval");
  const amenitiesPosition = ll(22.556598, 88.307802);
  LANDMARKS.push(
    {
      id: "netaji-bhavan", name: "Netaji Bhavan", category: "facility", position: ll(22.555992, 88.307826), verification: "approx",
      sources: ["User-provided coordinates: 22.555992, 88.307826", "User-provided photographs", "oldwww.iiests.ac.in campus page – 'Netaji Bhavan'"],
      purpose: "Two-storey block named after Netaji Subhas Chandra Bose.", history: "—",
      note: "Position uses user-provided coordinates. The photo-informed facade has a central through-passage, patterned screens, dark structural framing, and a broad canopy; footprint size is estimated, with the entrance on the west side.", discoverRadius: 30,
    },
    {
      id: "amenities-centre", name: "Students' Amenities Centre", category: "facility", position: amenitiesPosition, verification: "approx",
      sources: ["User-provided coordinates: 22.556598, 88.307802", "User-provided photographs"],
      purpose: "Three-storey students' amenities block.", history: "—",
      note: "Approximate photo-informed footprint and facade; the entrance faces west.", discoverRadius: 30,
    },
    {
      id: "oval-pavilion", name: "Oval Pavilion", category: "ground", position: oval ? [oval.center[0], oval.box.minZ + 8] : [-103, -96], verification: "approx",
      sources: ["oldwww.iiests.ac.in campus page – 'Pavilion Oval'"],
      purpose: "Stepped spectators' gallery with a green canopy at the edge of the Oval.", history: "—",
      note: "Appearance is from the official photo. No map shows its exact location; it is placed just inside the Oval's north boundary.", discoverRadius: 30,
    },
    {
      id: "basketball-court", name: "Basketball Court", category: "ground", position: ll(22.556672, 88.305222), verification: "approx",
      sources: ["User-provided coordinates: 22.556672, 88.305222", "User-provided photographs"],
      purpose: "Outdoor basketball court enclosed by a green chain-link fence.", history: "—",
      note: "Photo-informed reconstruction of the blue court, green fence, hoops and red/cream entrance pavilion.", discoverRadius: 35,
    },
    {
      id: "volleyball-court", name: "Volleyball Court", category: "ground", position: VOLLEYBALL_COURT_POSITION,
      arrival: [VOLLEYBALL_COURT_POSITION[0], VOLLEYBALL_COURT_POSITION[1] - 13], verification: "approx",
      sources: ["User-provided coordinates: 22.555548, 88.307815", "User-provided photographs"],
      purpose: "Enclosed outdoor volleyball court with artificial turf and a north-facing entrance.", history: "—",
      note: "Photo-informed reconstruction; the dimensions and details are approximate.", discoverRadius: 35,
    },
    {
      id: "tagore-statue", name: "Rabindranath Tagore Statue", category: "heritage", position: TAGORE_STATUE_POSITION, verification: "approx",
      sources: ["User-provided coordinates: 22.556727, 88.307251", "Wikimedia Commons – Rabindranath Tagore Statue and Statue Area (2013, Biswarup Ganguly, CC BY 3.0)"],
      purpose: "Bronze statue beside the lake between the University Guest House and Students' Amenities Centre.", history: "Rabindranath Tagore (1861–1941) was a Bengali poet, writer and Nobel laureate.",
      note: "The map location uses user-provided coordinates; the 3D statue is placed on nearby free lakeshore ground.", discoverRadius: 28,
    },
    {
      id: "big-bell", name: "The Big Bell", category: "heritage", position: ll(22.556636, 88.307497), verification: "approx",
      sources: ["User-provided coordinates: 22.556636, 88.307497", "User-provided photograph"],
      purpose: "A memorial arch and suspended bell beside the campus road.", history: "—",
      note: "Photo-informed reconstruction of the yellow-orange arch and hanging bell; the 3D placement uses the supplied coordinates.", discoverRadius: 30,
    },
    {
      id: "gymnasium", name: "Gymnasium", category: "facility", position: GYMNASIUM_POSITION, verification: "approx",
      sources: ["User-provided coordinates: 22.555595, 88.303411", "oldwww.iiests.ac.in campus page – 'Gymnasium Entrance'"],
      purpose: "Campus gymnasium in a century-old heritage athletic club building.", history: "The gymnasium was upgraded by GAABESU and inaugurated in August 2014.",
      note: "The footprint, orientation and facade details are approximate reconstructions from the user-provided and official campus photographs.", discoverRadius: 35,
    },
    {
      id: "study-park", name: "Nature Study Park", category: "ground", position: NATURE_STUDY_PARK_POSITION, verification: "approx",
      sources: [OSM + " way 225522457 'Neem Lake'", "User-requested Nature Study Park location"],
      purpose: "A quiet lakeside study area with a shoreline nature trail beside Neem Lake.", history: "—",
      note: "No reliable public layout details were found; the trail is a photo-free, map-informed approximation around the mapped lake.", discoverRadius: 35,
    },
    {
      id: "crematorium", name: "Mid-nineteenth-century Cemetery", category: "heritage", position: CEMETERY_SITE_POSITION, verification: "approx",
      sources: ["User-provided coordinates: 22.556392, 88.306058", "User-provided photograph"],
      purpose: "Historic campus cemetery and memorial grounds.", history: "—",
      note: "The enclosure and grave markers are approximate photo-informed reconstructions at the user-provided location.", discoverRadius: 30,
    },
  );
}

export const landmarkById = (id: string) => LANDMARKS.find((l) => l.id === id);
