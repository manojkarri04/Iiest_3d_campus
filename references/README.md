# Reference directory & reconstruction progress

One folder per landmark: the photographs studied, what they verify, what is still a guess,
and a confidence score. Photo credits and licences: [ATTRIBUTION.md](ATTRIBUTION.md).

## How references were gathered (and what could not be)
- **Wikimedia Commons** – 56 freely licensed photographs downloaded and studied at full size. This is the backbone.
- **Official site (iiests.ac.in)** – front-gate hero image viewed in the browser; not copied (all rights reserved).
- **Old official campus page (oldwww.iiests.ac.in)** – 56 captioned photos of buildings, halls, grounds and gates, viewed at ~400 px and linked from each landmark folder. This is the source for the academic core.
- **Google Maps** – place pins used for building identities and positions.
- **Google / Bing image search** – used only to find source pages. Google later showed a CAPTCHA, which was not bypassed.
- **Google Street View / satellite tiles** – **not inspected.** No Street View imagery inside the campus was opened and no satellite imagery was examined, so nothing here is checked against them.
- **YouTube** – two video *thumbnails* were used for the Library. No walkthrough video was watched.

## Progress
| Landmark | Researched | Modelled from photos | Compared with photo | Confidence |
|---|---|---|---|---|
| Clock Tower | 7 photos | yes – rebuilt | yes (in-game vs `clock-tower/`) | high |
| 1856 Centenary Gate | 3 photos + official image | yes – rebuilt | yes | high |
| Madhusudan Bhavan & quadrangle | 11 photos | yes – gatehouse, turrets, battlements | yes; colours corrected after first comparison | medium-high |
| Sen / Sengupta Halls | 1 photo | facade treatment | yes | medium |
| Wolfenden Hall | 2 photos | yes – salmon pink, cream surrounds, 3 storeys | yes | medium |
| Lt. Williams Hall | 2 Wikimedia photos + user-provided front/rear views | weathered pale facade, olive entrance fascia, projecting rear core; eight-storey massing estimate | yes | medium / low |
| Numbered hostels | 1 photo | facade treatment | not yet | medium |
| Adjacent Boys' Hostel Block | user-provided photo and pin | yes – estimated three-storey cream block with maroon bands and balconies | not yet | low |
| Institute Hall | user-provided photos and pin | yes – two-storey yellow block, north-side hall sign and grilled windows, east gate with tiled canopy; footprint estimated | not yet | low |
| University Guest House | 3 photos | yes – peach walls, orange bands and sunshades, grilled strip windows | yes | medium |
| Roads, avenue trees, hedges | 6 photos | painted trunks, hedges, palms, Ashoka row | partly | medium |
| Oval, Bidisha Lake | 7 photos | OSM outlines | partly | medium |
| Main Academic Building | 2 official + 3 user-provided photos (shared with IT block) | yes – pale yellow 4-storey and terracotta bands; shifted to meet IT block, entrance moved per user request | yes | medium |
| Science & Technology Building | 2 official + 3 user-provided photos | yes – 8 storeys, grey ribbon facade, AC units, coral entrance frame and wide steps | yes | medium |
| Workshop Complex | 2 official photos | yes – white Gothic buttressed range | yes | medium |
| Slater Hall (gymnasium) | 3 official photos | yes – red buttresses, battlements, pinnacles | yes | medium-high |
| Richardson / Macdonald / Sengupta | 3 official photos | facade treatment (maroon + cream panels) | not yet | medium |
| Hostels 14–16, Hospital | 3 official photos + image-search thumbnails | Hostel 14/16: orange balcony parapets on pale walls; Hostel 15: yellow and pink | yes | low-medium |
| Parade Ground | official caption | relabelled to the lawn before the Main Building | – | inferred |
| Ramanujan Central Library | 2 video thumbnails (entrance only) | yes – entrance front; other sides generic | yes | medium / low |
| IT & Management Sciences Block | 3 user-provided photos (shared facade reference) | yes – pale yellow walls, terracotta bands, window AC units and centered entrance block; joined to Main block | not yet | medium |
| Civil, Aerospace & Mechanical Block | 1 photo of an unidentified BESU 'University building' | cream with terracotta-orange fins (identity of the photo not confirmed) | yes | low |
| Downing, Pandya | searched; none found | **no** | no | **low** |
| Second Gate | 1 official photo | yes – stacked-slab pavilions | yes | medium-high |
| Netaji Bhavan, Amenities Centre | official and user-provided photos | yes; user coordinates, estimated footprint | yes | low-medium |
| Oval Pavilion | 1 official photo | yes; **position is a guess** | yes | low |
| Meditation Centre | 1 official photo | yes – open red-roofed pavilion | not yet | medium |
| Nature Study Park | Neem Lake (OSM way 225522457); no reliable published layout found | clear shoreline-path segments and wayfinding sign | yes | low |
| Volleyball Court | user-provided coordinates and photographs | yes – enclosed artificial-turf court with north-facing entrance | yes | low |
| Crematorium | user-provided coordinates (22.556437, 88.305959) | map destination only at the cemetery's location; no 3D building is modelled | position supplied by user | — |
| Alumni Swimming Pool | user-provided photos and map pin | yes – yellow/orange perimeter wall, vent openings, and signed entrance canopy at the supplied location | not yet | low |
| Third Gate | 1 photo of the approach road only | no – generic pillars | no | low |
| Statues, open-air stage, cemetery | photos held | yes – from the photos; cemetery at user-provided coordinates, other positions approximate | yes | appearance medium / position low |

## Honest summary
Seven landmarks are now rebuilt from photographs and compared against them: Clock Tower, Centenary
Gate, Madhusudan Bhavan, Main Academic Building, S&T Building, Workshop and Slater Hall. Halls and
hostels carry photographed colour schemes. The Second Gate, Netaji Bhavan, Amenities Centre, Oval
pavilion and Meditation Centre are modelled from official photos, three of them at estimated or
guessed positions. The Library's entrance front is rebuilt from two video thumbnails. Still generic:
the IT and Civil blocks, Downing and Pandya halls, and the Third Gate. Institute Hall is photo-informed, with its footprint and unseen sides still approximate. The official photos for the
academic core are small (400 px), so those rebuilds are right in massing, storeys and colour but
approximate in detail. Models remain stylised low-poly geometry – recognisable, not photorealistic.
The Nature Study Park is a requested, map-informed approximation beside Neem Lake, not a verified surveyed site; its shoreline trail is illustrative, and no reliable published layout was found. The gymnasium
destination uses user-provided coordinates; its 3D building representation remains Slater Hall,
matching the institute's gymnasium-entrance photo.

## Realism pass
A later pass re-examined the photographs in this directory plus image-search thumbnails for the Main Building,
S&T Building, Library, the halls and Hostels 14/15 (viewed in a browser, not copied). Changes are summarised in the
top-level README under "Realism pass". Things that are still guesses after it: storey counts for Hostels 14–16 (5)
and the 1000-seater hostel (8); the height of each storey; which quadrangle ranges are pink; everything about the
houses outside the wall.

A further search (Bing Images, viewed in a browser) for Institute Hall, Downing Hall, Pandya Hall and the Third Gate
returned only generic, uncaptioned campus pictures. A user-provided Institute Hall photo now informs its visible
facade and roof; Downing Hall, Pandya Hall and the Third Gate are still not photo-based.
