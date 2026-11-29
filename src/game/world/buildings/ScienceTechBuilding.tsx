"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { Detailed } from "@react-three/drei";
import { buildingByName } from "@/data/landmarks";
import { GeoBuilder } from "@/lib/geoBuilder";
import { nightMaterials } from "../materials";

/**
 * The Science and Technology Building (Acharya Jagadish Chandra Bose Bhavan), IIEST Shibpur,
 * modelled from photographs:
 *  - long eight-storey slab, mustard-yellow, with a deep projecting ledge at every floor edge,
 *    orange-red vertical fins between bays and recessed steel-framed window pairs
 *  - maroon wing at the west end: curved, stepped face with hooded windows, standing on four
 *    blue mosaic columns (open undercroft)
 *  - main entrance at the east end of the south face: wide concrete steps, glass doors and an
 *    orange canopy carrying the building name; a UCO Bank board beside it
 * The complex also has a north link block (running west) and a south block, same height and window tile
 * (positions read from a satellite view; see LINK and SOUTH below).
 * Documented as "eight-storeyed, 14,400 m2". Footprint and heights are ESTIMATED from the photographs.
 * Position comes from the OSM footprint; window glass glows at night.
 */
const NB = 14; // bays along the long face
const BAY = 4.8; // bay width = one texture tile
const L = NB * BAY; // long side (x)
const D = 20; // short side (z)
const HX = L / 2;
const HZ = D / 2;
const FLOORS = 8;
const STOREY = 3.5;
const PLINTH = 0.9;
const TOP = PLINTH + FLOORS * STOREY; // top of the slab
const ROT = -Math.PI / 2; // local +z (entrance face) -> world -x (west, towards the road and buildings, away from the lake); local +x -> world +z (south)
const YELLOW = "#dac77a";
const ORANGE = "#d4683f";
const MAROON = "#9d3a30";
const BLUE = "#5c84b2";
const GREY = "#a6a39a";
const WING_Y0 = PLINTH + 4.2; // underside of the maroon wing
const WING_Y1 = TOP - 3.5;
const EX = HX - 10; // entrance centre (x)
// four mosaic columns under the wing: [x, z]
const COLS: [number, number][] = [
  [-HX - 0.8, HZ + 10],
  [-HX + 2.8, HZ + 10.3],
  [-HX + 6.5, HZ + 9],
  [-HX + 8.8, HZ + 5.5],
];

// eight-storey blocks as [x0, x1, z0, z1] in local space (same height and window tile as the main slab)
type Block = [number, number, number, number];
const MAIN: Block = [-HX, HX, -HZ, HZ];
// north link: runs west (local +z) from the north end of the main slab (local -x = north), just beside the maroon wing
const LINK: Block = [-HX + 12, -HX + 32, 0, HZ + 64];
// south block: continues past the south end (local +x), set 8 m to the west of the main slab
const SOUTH: Block = [HX - 1, HX + 25, -HZ + 8, HZ + 8];

/** one window bay for one storey: wall, orange sun-shade beam, two steel-framed windows, sill */
function facadeTexture(lit: boolean) {
  const w = 256,
    h = 192;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.fillStyle = lit ? "#000" : YELLOW;
  x.fillRect(0, 0, w, h);
  if (!lit) {
    // damp streaks under the ledges
    for (let i = 0; i < 10; i++) {
      x.fillStyle = `rgba(70,80,50,${0.04 + Math.random() * 0.07})`;
      x.fillRect(Math.random() * w, 40, 2 + Math.random() * 5, 40 + Math.random() * 90);
    }
    // shadow under the ledge, then the orange beam
    x.fillStyle = "rgba(0,0,0,0.28)";
    x.fillRect(0, 44, w, 10);
    x.fillStyle = ORANGE;
    x.fillRect(0, 54, w, 16);
    // sill band
    x.fillStyle = "#c9b668";
    x.fillRect(0, 148, w, 12);
  }
  // two windows, each split into panes
  for (const wx of [22, 138]) {
    x.fillStyle = lit ? "#ffe6a8" : "#3f505b";
    x.fillRect(wx, 76, 96, 66);
    if (!lit) {
      x.fillStyle = "rgba(255,255,255,0.14)";
      x.fillRect(wx, 76, 96, 16);
      x.strokeStyle = "#cfd6d8";
      x.lineWidth = 3;
      x.strokeRect(wx, 76, 96, 66);
      for (const px of [32, 64]) {
        x.beginPath();
        x.moveTo(wx + px, 76);
        x.lineTo(wx + px, 142);
        x.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** blue speckled mosaic for the wing columns */
function mosaicTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  x.fillStyle = BLUE;
  x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) {
    x.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.55)" : "rgba(20,40,80,0.5)";
    x.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function labelTexture(text: string, bg: string, fg: string, w: number, h: number, size: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  x.fillStyle = fg;
  x.font = `bold ${size}px sans-serif`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function ScienceTechBuilding() {
  const b = buildingByName("Science and Technology Building")!;
  const [cx, cz] = b.center;

  const built = useMemo(() => {
    const yellow = new GeoBuilder();
    const orange = new GeoBuilder();
    const maroon = new GeoBuilder();
    const facade = new GeoBuilder();
    const glass = new GeoBuilder();
    const black = new GeoBuilder();
    const grey = new GeoBuilder();
    const mid = (PLINTH + TOP) / 2;
    const H = TOP - PLINTH;
    // one eight-storey block between x0..x1 and z0..z1: plinth, window walls, roof, ledges, fins
    const slab = ([x0, x1, z0, z1]: Block) => {
      const lx = x1 - x0,
        lz = z1 - z0;
      const cxs = (x0 + x1) / 2,
        czs = (z0 + z1) / 2;
      const q = (e: number): [number, number][] => [
        [x0 - e, z0 - e],
        [x1 + e, z0 - e],
        [x1 + e, z1 + e],
        [x0 - e, z1 + e],
      ];
      grey.extrude(q(0.2), 0, PLINTH);
      grey.poly(q(0.2), PLINTH, 3);
      // one repeating window texture per face
      const p = q(0);
      for (let i = 0; i < 4; i++) {
        const len = i % 2 === 0 ? lx : lz;
        facade.wall(p[(i + 1) % 4], p[i], PLINTH, TOP, [0, 0, Math.round(len / BAY), FLOORS]);
      }
      yellow.poly(p, TOP, 3);
      // deep ledge at every floor edge, all round
      for (let f = 1; f <= FLOORS; f++) {
        const y = PLINTH + f * STOREY - 0.4;
        yellow.box(cxs, y, z1 + 0.4, lx + 1.6, 0.8, 0.8);
        yellow.box(cxs, y, z0 - 0.4, lx + 1.6, 0.8, 0.8);
        yellow.box(x1 + 0.4, y, czs, 0.8, 0.8, lz);
        yellow.box(x0 - 0.4, y, czs, 0.8, 0.8, lz);
      }
      // orange vertical fins between bays
      const nx = Math.round(lx / BAY),
        nz = Math.round(lz / 5);
      for (let k = 0; k <= nx; k++) {
        const x = x0 + (k * lx) / nx;
        orange.box(x, mid, z1 + 0.2, 0.5, H, 0.4);
        orange.box(x, mid, z0 - 0.2, 0.5, H, 0.4);
      }
      for (let k = 0; k <= nz; k++) {
        const z = z0 + (k * lz) / nz;
        orange.box(x1 + 0.2, mid, z, 0.4, H, 0.5);
        orange.box(x0 - 0.2, mid, z, 0.4, H, 0.5);
      }
    };
    slab(MAIN);
    slab(LINK);
    slab(SOUTH);
    // maroon wing: curved face, on stilts
    const wing: [number, number][] = [
      [-HX - 2, HZ],
      [-HX + 9, HZ],
      [-HX + 10, HZ + 3],
      [-HX + 9.2, HZ + 6.5],
      [-HX + 7, HZ + 9.5],
      [-HX + 4.5, HZ + 11],
      [-HX - 2, HZ + 11],
    ];
    maroon.extrude(wing, WING_Y0, WING_Y1);
    maroon.poly(wing, WING_Y1, 3);
    // hooded windows stacked up the flat south face of the wing
    for (let f = 0; f < 6; f++) {
      const y = WING_Y0 + 2.9 + f * 3.0;
      maroon.box(-HX + 0.8, y + 0.7, HZ + 11.3, 3.4, 0.5, 0.8);
      glass.box(-HX + 0.8, y - 0.3, HZ + 11.04, 2.2, 1.6, 0.06);
    }
    // main entrance (south face, east end): steps, doors, pillars, canopy
    for (let s = 0; s < 4; s++) grey.box(EX, (PLINTH - 0.225 * s) / 2, HZ + 0.4 + 0.8 * s, 12, PLINTH - 0.225 * s, 0.8);
    black.box(EX, PLINTH + 1.6, HZ + 0.04, 6.4, 3.4, 0.06);
    glass.box(EX, PLINTH + 1.6, HZ + 0.1, 6, 3.2, 0.06);
    orange.box(EX - 6.6, PLINTH + 2.1, HZ + 0.4, 0.8, 4.2, 0.8);
    orange.box(EX + 6.6, PLINTH + 2.1, HZ + 0.4, 0.8, 4.2, 0.8);
    orange.box(EX, 4.6, HZ + 2.2, 13, 1.0, 4.4);
    // roof: machine room and tank plinths
    yellow.extrude(
      [
        [10, -HZ + 2],
        [18, -HZ + 2],
        [18, -HZ + 8],
        [10, -HZ + 8],
      ],
      TOP,
      TOP + 3.2,
    );
    return { yellow: yellow.build(), orange: orange.build(), maroon: maroon.build(), facade: facade.build(), glass: glass.build(), black: black.build(), grey: grey.build() };
  }, []);

  const mats = useMemo(() => {
    const facade = new THREE.MeshStandardMaterial({ map: facadeTexture(false), emissiveMap: facadeTexture(true), emissive: "#ffe6a8", emissiveIntensity: 0, roughness: 0.85, side: THREE.DoubleSide });
    nightMaterials.push({ mat: facade, max: 0.7 });
    const glass = new THREE.MeshStandardMaterial({ color: "#2c3b44", emissive: "#ffe6a8", emissiveIntensity: 0, roughness: 0.25, metalness: 0.3, side: THREE.DoubleSide });
    nightMaterials.push({ mat: glass, max: 0.5 });
    return {
      facade,
      glass,
      yellow: new THREE.MeshStandardMaterial({ color: YELLOW, roughness: 0.9, side: THREE.DoubleSide }),
      orange: new THREE.MeshStandardMaterial({ color: ORANGE, roughness: 0.9, side: THREE.DoubleSide }),
      maroon: new THREE.MeshStandardMaterial({ color: MAROON, roughness: 0.9, side: THREE.DoubleSide }),
      grey: new THREE.MeshStandardMaterial({ color: GREY, roughness: 0.95, side: THREE.DoubleSide }),
      black: new THREE.MeshStandardMaterial({ color: "#14181a", roughness: 0.6 }),
      blue: new THREE.MeshStandardMaterial({ map: mosaicTexture(), roughness: 0.6 }),
      sign: new THREE.MeshStandardMaterial({ map: labelTexture("ACHARYA JAGADISH CHANDRA BOSE BHAVAN", ORANGE, "#f6ead2", 1024, 64, 44), roughness: 0.8 }),
      bank: new THREE.MeshStandardMaterial({ map: labelTexture("UCO BANK", "#f2c230", "#1a2f6b", 256, 64, 40), roughness: 0.8 }),
    };
  }, []);

  const total = TOP + 3.2;
  return (
    <group position={[cx, 0, cz]} rotation={[0, ROT, 0]}>
      <Detailed distances={[0, 700]}>
        <group>
          <mesh geometry={built.facade} material={mats.facade} castShadow receiveShadow />
          <mesh geometry={built.yellow} material={mats.yellow} castShadow receiveShadow />
          <mesh geometry={built.orange} material={mats.orange} castShadow receiveShadow />
          <mesh geometry={built.maroon} material={mats.maroon} castShadow receiveShadow />
          <mesh geometry={built.grey} material={mats.grey} castShadow receiveShadow />
          <mesh geometry={built.glass} material={mats.glass} />
          <mesh geometry={built.black} material={mats.black} />
          {/* blue mosaic columns under the wing */}
          {COLS.map(([x, z], i) => (
            <mesh key={i} position={[x, WING_Y0 / 2, z]} material={mats.blue} castShadow>
              <cylinderGeometry args={[0.5, 0.5, WING_Y0, 16]} />
            </mesh>
          ))}
          {/* name board on the canopy and the bank board */}
          <mesh position={[EX, 4.6, HZ + 4.42]} material={mats.sign}>
            <planeGeometry args={[12.6, 0.8]} />
          </mesh>
          <mesh position={[EX + 8, 3.2, HZ + 0.06]} material={mats.bank}>
            <planeGeometry args={[3.6, 0.9]} />
          </mesh>
          {/* rooftop water tanks */}
          {[-18, -12, -6].map((x) => (
            <mesh key={x} position={[x, TOP + 1.1, -HZ + 4]} material={mats.black} castShadow>
              <cylinderGeometry args={[1.3, 1.3, 2.2, 16]} />
            </mesh>
          ))}
        </group>
        <group>
          {[MAIN, LINK, SOUTH].map(([x0, x1, z0, z1], i) => (
            <mesh key={i} position={[(x0 + x1) / 2, total / 2, (z0 + z1) / 2]} material={mats.yellow}>
              <boxGeometry args={[x1 - x0, total, z1 - z0]} />
            </mesh>
          ))}
        </group>
      </Detailed>
      <RigidBody type="fixed" colliders={false}>
        {[MAIN, LINK, SOUTH].map(([x0, x1, z0, z1], i) => (
          <CuboidCollider key={i} args={[(x1 - x0) / 2 + 0.5, TOP / 2, (z1 - z0) / 2 + 0.5]} position={[(x0 + x1) / 2, TOP / 2, (z0 + z1) / 2]} />
        ))}
        <CuboidCollider args={[6, (WING_Y1 - WING_Y0) / 2, 5.5]} position={[-HX + 4, (WING_Y0 + WING_Y1) / 2, HZ + 5.5]} />
        <CuboidCollider args={[4, 1.6, 3]} position={[14, TOP + 1.6, -HZ + 5]} />
        {COLS.map(([x, z], i) => (
          <CuboidCollider key={i} args={[0.5, WING_Y0 / 2, 0.5]} position={[x, WING_Y0 / 2, z]} />
        ))}
      </RigidBody>
    </group>
  );
}