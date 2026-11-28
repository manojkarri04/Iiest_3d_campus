#!/usr/bin/env python3
"""Convert the raw Overpass extract (research/osm.json) into the compact campus
dataset consumed by the game (src/data/campus.generated.json).

Coordinates: local metres, x = east, y = north, origin at LAT0/LON0 (equirectangular).
Data © OpenStreetMap contributors, ODbL.
Re-run:  python3 scripts/build_campus_data.py
"""
import json, math, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAT0, LON0 = 22.5556, 88.3055
BBOX = (-900.0, -620.0, 950.0, 560.0)  # xmin, ymin, xmax, ymax of modelled world
CAMPUS_WAY = 52097578

d = json.load(open(os.path.join(ROOT, "research", "osm.json")))
els = d["elements"]
nodes = {e["id"]: e for e in els if e["type"] == "node"}
ways = {e["id"]: e for e in els if e["type"] == "way"}
rels = [e for e in els if e["type"] == "relation"]

def xy(n):
    return ((n["lon"] - LON0) * 111320 * math.cos(math.radians(LAT0)), (n["lat"] - LAT0) * 110574)

def pts(w):
    return [xy(nodes[n]) for n in w["nodes"] if n in nodes]

def r(p):
    return [round(p[0], 1), round(p[1], 1)]

def inside(p, poly):
    x, y = p; c = False
    for i in range(len(poly)):
        x1, y1 = poly[i]; x2, y2 = poly[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c

def in_bbox(p):
    return BBOX[0] <= p[0] <= BBOX[2] and BBOX[1] <= p[1] <= BBOX[3]

def centroid(p):
    return (sum(a for a, _ in p) / len(p), sum(b for _, b in p) / len(p))

def clip_poly(poly, bbox):
    """Sutherland–Hodgman clip against an axis-aligned box."""
    xmin, ymin, xmax, ymax = bbox
    def clip(pl, inside_fn, inter_fn):
        out = []
        for i in range(len(pl)):
            a, b = pl[i - 1], pl[i]
            ia, ib = inside_fn(a), inside_fn(b)
            if ia and ib: out.append(b)
            elif ia and not ib: out.append(inter_fn(a, b))
            elif not ia and ib: out.append(inter_fn(a, b)); out.append(b)
        return out
    def ix(x):
        return lambda a, b: (x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]))
    def iy(y):
        return lambda a, b: (a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y)
    for fn, it in ((lambda p: p[0] >= xmin, ix(xmin)), (lambda p: p[0] <= xmax, ix(xmax)),
                   (lambda p: p[1] >= ymin, iy(ymin)), (lambda p: p[1] <= ymax, iy(ymax))):
        if not poly: break
        poly = clip(poly, fn, it)
    return poly

def ring(w):
    p = pts(w)
    if len(p) > 1 and p[0] == p[-1]: p = p[:-1]
    return p

campus = ring(ways[CAMPUS_WAY])
out = {
    "meta": {
        "origin": {"lat": LAT0, "lon": LON0},
        "bbox": BBOX,
        "source": "OpenStreetMap via Overpass API",
        "license": "© OpenStreetMap contributors, ODbL 1.0",
        "osmTimestamp": d.get("osm3s", {}).get("timestamp_osm_base"),
    },
    "boundary": [r(p) for p in campus],
    "buildings": [], "contextBuildings": [], "roads": [], "water": [], "greens": [], "gates": [], "river": [],
}

GREEN_KEYS = {("landuse", "grass"): "grass", ("leisure", "pitch"): "pitch", ("leisure", "park"): "park",
              ("natural", "wood"): "wood", ("landuse", "recreation_ground"): "recreation",
              ("leisure", "swimming_pool"): "pool", ("leisure", "sports_centre"): "sports",
              ("leisure", "playground"): "playground"}

for w in ways.values():
    t = w.get("tags", {})
    if w["id"] == CAMPUS_WAY or not t: continue
    p = pts(w)
    if len(p) < 2: continue
    c = centroid(p)
    closed = w["nodes"][0] == w["nodes"][-1]
    in_campus = inside(c, campus)
    if "building" in t and closed:
        if not in_bbox(c): continue
        rec = {"id": w["id"], "name": t.get("name"), "kind": t["building"], "pts": [r(q) for q in ring(w)]}
        if "building:levels" in t: rec["levels"] = int(float(t["building:levels"]))
        (out["buildings"] if in_campus else out["contextBuildings"]).append(rec)
    elif "highway" in t and t["highway"] not in ("bus_stop",):
        keep = [(nid, xy(nodes[nid])) for nid in w["nodes"]]
        # keep the contiguous runs that fall inside the modelled bbox
        run = []
        def flush():
            if len(run) >= 2:
                out["roads"].append({"id": w["id"], "kind": t["highway"], "name": t.get("name"),
                                     "campus": any(inside(q, campus) for _, q in run),
                                     "nodes": [n for n, _ in run], "pts": [r(q) for _, q in run]})
        for nid, q in keep:
            if in_bbox(q): run.append((nid, q))
            else:
                flush(); run = []
        flush()
    elif t.get("natural") == "water" and closed:
        if not in_bbox(c): continue
        out["water"].append({"id": w["id"], "name": t.get("name"), "campus": in_campus, "pts": [r(q) for q in ring(w)]})
    elif t.get("barrier") == "gate":
        out["gates"].append({"id": w["id"], "name": t.get("name"), "pts": [r(q) for q in p]})
    else:
        for (k, v), kind in GREEN_KEYS.items():
            if t.get(k) == v and closed:
                poly = clip_poly(ring(w), BBOX)
                if len(poly) >= 3:
                    out["greens"].append({"id": w["id"], "name": t.get("name"), "kind": kind,
                                          "campus": in_campus, "pts": [r(q) for q in poly]})
                break

# Hooghly river: clip the multipolygon outer ring to the world bbox.
for rel in rels:
    if rel.get("tags", {}).get("name") == "Hooghly" and rel["tags"].get("type") == "multipolygon":
        for m in rel["members"]:
            if m["type"] == "way" and m["role"] == "outer" and m["ref"] in ways:
                poly = clip_poly(ring(ways[m["ref"]]), BBOX)
                if len(poly) >= 3: out["river"].append([r(q) for q in poly])

for k in ("buildings", "contextBuildings", "roads", "water", "greens", "gates", "river"):
    print(k, len(out[k]))
dst = os.path.join(ROOT, "src", "data", "campus.generated.json")
json.dump(out, open(dst, "w"), separators=(",", ":"))
print("wrote", dst, os.path.getsize(dst), "bytes")
