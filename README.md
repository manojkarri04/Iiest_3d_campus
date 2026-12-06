# IIEST Shibpur — open-world campus

> Fork of [cneuralnetwork/iiest-shibpur-open-world](https://github.com/cneuralnetwork/iiest-shibpur-open-world) (MIT) with a building-realism pass.
> The original is playable at https://iiest-shibpur-open-world.netlify.app — this fork is not deployed there.

A browser game: spawn at the 1856 Centenary Gate, walk the IIEST Shibpur campus, talk to
students, enter buildings, and press **B** to fly over it on a broomstick.

```bash
npm install
npm run dev      # http://localhost:3000
```

## Controls
| Key | Action |
|---|---|
| W A S D / mouse | move / look (click the view to capture the mouse, or drag) |
| Shift / Space | sprint / jump |
| **B** | summon or land the broomstick |
| on the broom | W A S D steer · Space climb · Ctrl or C descend · Shift boost |
| E | interact, talk, read plaques, enter/leave buildings |
| F / M / P / Esc | first person / map & fast travel / photo mode / pause & settings |

Ctrl+W closes a tab on Windows/Linux browsers, so **C** is provided as a second descend key.

## What is real and what is not
- **Real (OpenStreetMap, ODbL):** campus boundary, 38 building footprints, roads, lakes, grounds, the Hooghly.
- **From photographs:** Clock Tower, Centenary Gate, the Madhusudan Bhavan quadrangle, Main Academic Building,
  S&T Building, Workshop, Slater Hall, and the colour scheme, storey count and facade character of every hall and
  hostel that has a photo. See [`references/`](references/README.md) for every photo, what it verifies and a confidence score.
- **Still estimated:** Institute Hall's footprint and unseen sides, Downing and Pandya halls, Third Gate; the Library is photo-based on its entrance
  side only. The two academic blocks beside the Main Building use the look of a BESU-era "University building" photo
  whose exact identity is not confirmed. Interiors are representative, not surveyed.
- **Invented backdrop:** the houses lining the streets outside the wall are procedural infill (OSM maps the streets
  but almost none of the houses). Tree positions are procedural everywhere.
- Models are stylised procedural geometry, not photogrammetry. The progress table in `references/README.md` is the honest status.

### Realism pass (buildings)
- Facades are painted at 1024 px with a matching **normal map**, so window reveals, frames, sills and floor bands
  catch the sun; walls carry monsoon streaking in proportion to the age of the building.
- Real relief on every block: projecting slab edges, sunshades (chajjas) over windows, pilasters and fins on the bay
  lines, deep balcony parapets on the multi-storey hostels, overhanging roof slabs.
- Flat roofs have stair-head rooms and black water tanks; every building is tinted slightly differently.
- Colours re-matched to photographs: cream-yellow Main Building with red-brown joinery and a terracotta signboard,
  salmon-pink Wolfenden Hall, peach-and-orange Guest House, buff Madhusudan Bhavan with brown shutters next to a pink
  range with green shutters, orange-banded S&T Building and Hostel 14, yellow-and-pink Hostel 15.
- Outside the wall: Shibpur's streets are lined with painted houses, and the ground is drier than the campus lawns.

### Atmosphere and campus life
- Drifting clouds that thicken with the weather; warmer bounce light; leaf-mottled, smooth tree canopies; gulmohar
  in flower and a few great banyans; red-earth verges along the campus roads.
- Statues of Tagore, Vivekananda and Sister Nivedita, the Badal Sarkar open-air stage site and the old cemetery,
  modelled from the photos in `references/` (**positions approximate** — see `src/game/world/CampusLife.tsx`).
- Tea stalls, parked scooters, notice boards, cycle rickshaws at the First Gate, a cricket square on the Oval.
- Round stair drums on Macdonald and Sen halls, a set-back top storey on the Nivedita hostel, terracotta mouldings
  and a pointed doorway on the Madhusudan Bhavan gatehouse.
- Vidyasagar Setu on the eastern skyline and country boats on the Hooghly (stylised backdrop, not surveyed).
- Street horns near the gates; **touch controls** (move stick, drag to look, action buttons) on phones and tablets.

## Project layout
```
scripts/build_campus_data.py   OSM extract -> src/data/campus.generated.json
references/                    per-landmark photo references, notes, confidence, attribution
src/data/landmarks.ts          building + landmark dataset (style, levels, source, verification)
src/lib/                       geometry, mesh builder, procedural textures (facades.ts), placement, town infill (context.ts)
src/state/                     Zustand store (UI/game state) + per-frame runtime state
src/game/world/                terrain, buildings, ClockTower, Boundary (gates), vegetation, props, interiors,
                               CampusLife (statues, stalls, rickshaws), Skyline (Setu, boats)
src/game/player/               character controller, camera, humanoid, Broom (flight + trail)
src/game/npc/ env/ systems/    students, sky/weather/audio, input, landmarks, photo mode
src/ui/                        HUD, minimap, map screen, menus, touch controls
```

### Adding or replacing a building
1. Add its OSM way id (or an `approxRect`) to `BUILDING_META` in `src/data/landmarks.ts` and pick a style.
2. For a hand-made model, export GLB from Blender (metres, +Y up, origin at the footprint centroid on the ground) to
   `public/models/` and set `model: "/models/name.glb"` on the entry. A missing file falls back to the procedural building.
3. Put the photos you worked from in `references/<landmark>/` and update its README.

## Performance
One merged mesh per facade style, instanced vegetation in 300 m cells with distance LOD, six instanced meshes for all
students, baked contact-shadow AO, and a quality setting (auto/low/medium/high) that scales resolution and shadows.

## Licence and credits
- **Code:** MIT (see `LICENSE`).
- **Map data:** © OpenStreetMap contributors, ODbL 1.0 (`research/osm.json`, `src/data/campus.generated.json`).
- **Reference photographs** in `references/` come from Wikimedia Commons under their own licences
  (mostly CC BY 3.0 and CC BY-SA 4.0); authors and licences are listed in `references/ATTRIBUTION.md`.
  They are modelling references only and are not shipped in the game. They are **not** covered by the MIT licence.
- Official IIEST photographs are linked from `references/`, never copied.
- This is an unofficial fan project, not affiliated with or endorsed by IIEST Shibpur.
- Contributions welcome, especially photos or measurements for the buildings marked low confidence in `references/README.md`.
