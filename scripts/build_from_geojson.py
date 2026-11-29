#!/usr/bin/env python3
"""Build campus.generated.json directly from the clean GeoJSON files in data/
and the natural environment features (water, greenery, river) from research/osm.json.

Coordinates: local metres, x = east, z = -north, origin at LAT0/LON0.
Re-run:  python scripts/build_from_geojson.py
"""
import json, math, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
LAT0, LON0 = 22.5556, 88.3055
BBOX = (-900.0, -620.0, 950.0, 560.0)

def project(lon, lat):
    x = (lon - LON0) * 111320 * math.cos(math.radians(LAT0))
    y = (lat - LAT0) * 110574
    return [round(x, 1), round(y, 1)]

# 1. Load boundary
boundary_path = os.path.join(DATA_DIR, "campus-boundary.geojson")
boundary_data = json.load(open(boundary_path, "r", encoding="utf-8"))
b_poly = boundary_data["features"][0]["geometry"]["coordinates"][0]
if len(b_poly) > 1 and b_poly[0] == b_poly[-1]:
    b_poly = b_poly[:-1]
boundary_pts = [project(p[0], p[1]) for p in b_poly]

# 2. Load buildings
buildings_path = os.path.join(DATA_DIR, "buildings.geojson")
buildings_data = json.load(open(buildings_path, "r", encoding="utf-8"))
buildings_out = []
for f in buildings_data["features"]:
    p = f["properties"]
    coords = f["geometry"]["coordinates"][0]
    if len(coords) > 1 and coords[0] == coords[-1]:
        coords = coords[:-1]
    pts = [project(pt[0], pt[1]) for pt in coords]
    
    # Parse id cleanly: if it's "way/517920591" or string "517920591", convert to integer 517920591
    raw_id = p.get("id") or p.get("osm_id") or 99000
    if isinstance(raw_id, str):
        if raw_id.startswith("way/"):
            raw_id = raw_id.replace("way/", "")
        try:
            raw_id = int(raw_id)
        except ValueError:
            pass

    buildings_out.append({
        "id": raw_id,
        "name": p.get("name"),
        "kind": p.get("category", "building"),
        "style": p.get("style", "institutional"),
        "levels": p.get("levels", 2),
        "height_m": p.get("height_m", 12),
        "pts": pts
    })

# 3. Load roads
roads_path = os.path.join(DATA_DIR, "roads.geojson")
roads_data = json.load(open(roads_path, "r", encoding="utf-8"))
roads_out = []
for f in roads_data["features"]:
    p = f["properties"]
    coords = f["geometry"]["coordinates"]
    pts = [project(pt[0], pt[1]) for pt in coords]
    node_ids = p.get("nodes")
    if not node_ids or len(node_ids) != len(pts):
        node_ids = [int(p.get("id", 1)) * 1000 + i for i in range(len(pts))]
    roads_out.append({
        "id": p.get("id", 1),
        "kind": p.get("highway", "residential"),
        "name": p.get("name"),
        "campus": p.get("campus", True),
        "nodes": node_ids,
        "width": p.get("width", 6),
        "pts": pts
    })

# 4. Load natural layers (greens, water, river) from existing generated dataset to preserve lush landscape
src_generated = os.path.join(ROOT, "src", "data", "campus.generated.json")
greens = []
water = []
river = []
context_buildings = []
gates = []

if os.path.exists(src_generated):
    prev = json.load(open(src_generated, "r", encoding="utf-8"))
    greens = prev.get("greens", [])
    water = prev.get("water", [])
    river = prev.get("river", [])
    context_buildings = prev.get("contextBuildings", [])
    gates = prev.get("gates", [])

out = {
    "meta": {
        "origin": {"lat": LAT0, "lon": LON0},
        "bbox": BBOX,
        "source": "GeoJSON layers in data/ and OpenStreetMap",
    },
    "boundary": boundary_pts,
    "buildings": buildings_out,
    "contextBuildings": context_buildings,
    "roads": roads_out,
    "water": water,
    "greens": greens,
    "gates": gates,
    "river": river
}

dst = os.path.join(ROOT, "src", "data", "campus.generated.json")
json.dump(out, open(dst, "w", encoding="utf-8"), separators=(",", ":"))
print(f"Successfully compiled:")
print(f"- Buildings: {len(buildings_out)}")
print(f"- Roads: {len(roads_out)}")
print(f"- Boundary points: {len(boundary_pts)}")
print(f"- Output saved to: {dst} ({os.path.getsize(dst)} bytes)")
