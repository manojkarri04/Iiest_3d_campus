"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { RigidBody, TrimeshCollider } from "@react-three/rapier";
import { buildingByName } from "@/data/landmarks";
import { GeoBuilder } from "@/lib/geoBuilder";
import { ENTRANCES } from "@/lib/placement";
import { offsetPoly } from "@/lib/geo";
import { textTexture } from "@/lib/textures";

/**
 * Ramanujan Central Library:
 * Modelled faithfully from photographic references (references/ramanujan-central-library):
 * - 3-storey institutional library structure (~12.5m tall).
 * - Plain crisp modern white/cream walls with sparse rectangular study-window fenestrations.
 * - Prominent Entrance Front composition:
 *   1. Glazed double door portal under a deep PLUM/MAROON SIGN BAND lettered "RAMANUJAN CENTRAL LIBRARY".
 *   2. Towering two-tier blue-green glass curtain wall rising directly above the entrance canopy with vertical aluminum mullions.
 *   3. Secondary upper plum fascia band capping the curtain wall below the parapet.
 *   4. Curved single-storey reading wing on the left flank with continuous panoramic ribbon glazing.
 *   5. Tall cream vertical circulation block on the right flank with a vertical glazed viewing slot.
 * - Solid ground entrance plinth, stepped approach, and Rapier collision geometry.
 */

const WALL_WHITE = "#ecebe6";
const WALL_CREAM = "#f2efe9";
const PLUM_BAND = "#802b28";
const CURTAIN_GLASS = "#1e3848";
const MULLION_TRIM = "#cfd4d8";
const ROOF_GREY = "#8a9296";
const PLINTH_GREY = "#686f75";

export function RamanujanLibrary() {
  const b = buildingByName("Ramanujan Central Library");
  const e = ENTRANCES.get("Ramanujan Central Library");

  const signTexture = useMemo(
    () =>
      textTexture("RAMANUJAN CENTRAL LIBRARY", {
        w: 1024,
        h: 120,
        bg: PLUM_BAND,
        fg: "#fdfcf9",
        font: 56,
        border: "",
      }),
    []
  );

  const built = useMemo(() => {
    if (!b) return null;

    const pts = b.pts;
    const H = b.height || 12.5; // ~12.5m
    const levels = b.meta.levels || 3;
    const LH = H / levels; // ~4.16m per floor

    const whiteWalls = new GeoBuilder();
    const creamWalls = new GeoBuilder();
    const plumFascia = new GeoBuilder();
    const glass = new GeoBuilder();
    const trim = new GeoBuilder();
    const roof = new GeoBuilder();
    const collider = new GeoBuilder();

    // 1. Main 3-Storey Extruded Body
    whiteWalls.extrude(pts, 0, H);
    // Roof flat slab & parapet
    roof.poly(pts, H, 5);
    whiteWalls.extrude(offsetPoly(pts, 0.12), H, H + 0.85);
    roof.extrude(offsetPoly(pts, 0.18), H + 0.8, H + 0.95);

    // 2. Base foundation plinth around perimeter
    plumFascia.extrude(offsetPoly(pts, 0.16), 0, 0.45);

    // 3. Regular window rhythm on non-curtain facade walls
    for (let fl = 0; fl < levels; fl++) {
      const wy0 = fl * LH + 1.2;
      const wy1 = wy0 + 1.6;
      // Recessed horizontal accent band between floors
      if (fl > 0) {
        trim.extrude(offsetPoly(pts, 0.14), fl * LH - 0.1, fl * LH + 0.15);
      }
    }

    // 4. Custom Signature Entrance Facade
    let signTransform = { pos: [0, 0, 0] as [number, number, number], rot: 0 };

    if (e) {
      const rot = Math.atan2(e.normal[0], e.normal[1]);
      const px = -e.normal[1];
      const pz = e.normal[0];

      const at = (along: number, out: number): [number, number] => [
        e.pos[0] + px * along + e.normal[0] * out,
        e.pos[1] + pz * along + e.normal[1] * out,
      ];

      // A. Ground glazed double doors
      const [dx, dz] = at(0, 0.35);
      glass.box(dx, 1.45, dz, 6.2, 2.7, 0.25, rot);
      // Dark door framing
      trim.box(dx, 2.8, dz, 6.4, 0.15, 0.3, rot);
      trim.box(dx, 1.45, dz, 0.12, 2.7, 0.3, rot);

      // B. Stepped Entrance Plinth approach
      for (let s = 0; s < 3; s++) {
        const [stx, stz] = at(0, 0.8 + s * 0.45);
        plumFascia.box(stx, 0.25 - s * 0.08, stz, 9.5 + s * 0.6, 0.16, 0.45, rot);
      }

      // C. Entrance Sign Band Canopy (Plum band with white lettering)
      const [sx, sz] = at(0, 0.95);
      plumFascia.box(sx, 3.35, sz, 10.8, 1.15, 1.8, rot);
      signTransform = {
        pos: [sx + e.normal[0] * 0.92, 3.35, sz + e.normal[1] * 0.92],
        rot,
      };

      // D. Towering Blue-Green Glass Curtain Wall (above canopy)
      const curtainHeight = H - 4.2;
      const [gx, gz] = at(0, 0.3);
      glass.box(gx, 4.0 + curtainHeight / 2, gz, 10.2, curtainHeight, 0.25, rot);

      // Vertical mullions dividing the glass curtain
      for (let k = -2; k <= 2; k++) {
        const [mx, mz] = at(k * 2.1, 0.45);
        trim.box(mx, 4.0 + curtainHeight / 2, mz, 0.1, curtainHeight, 0.12, rot);
      }
      // Horizontal transoms
      trim.box(gx, 4.0 + curtainHeight * 0.5, gz + 0.1, 10.2, 0.08, 0.14, rot);

      // E. Upper Plum Fascia capping the curtain wall below roof
      const [fx, fz] = at(0, 0.55);
      plumFascia.box(fx, H - 0.7, fz, 10.8, 1.25, 0.9, rot);

      // F. Right Cream Vertical Circulation Tower (with vertical glazed slot)
      const [tx, tz] = at(-9.2, 1.3);
      creamWalls.box(tx, (H + 1.8) / 2, tz, 7.8, H + 1.8, 3.8, rot);
      roof.box(tx, H + 1.85, tz, 8.2, 0.3, 4.2, rot);

      // Vertical glazed slot on tower
      const [wx, wz] = at(-9.2, 3.22);
      glass.box(wx, H * 0.62, wz, 2.2, H * 0.58, 0.12, rot);
      trim.box(wx, H * 0.62, wz, 2.24, 0.08, 0.14, rot);
      collider.box(tx, (H + 1.8) / 2, tz, 7.8, H + 1.8, 3.8, rot);

      // G. Left Curved Single-Storey Reading Wing (quarter-round wing with panoramic strip window)
      const [cx, cz] = at(10.5, 1.6);
      creamWalls.prism(cx, cz, 6.4, 0, 4.0, 24);
      // Roof trim & parapet on curved wing
      creamWalls.prism(cx, cz, 6.7, 4.0, 4.35, 24);
      roof.prism(cx, cz, 6.4, 4.36, 4.4, 24);

      // Panoramic curved glass window segments
      for (let k = -3; k <= 3; k++) {
        const a = rot + k * 0.24;
        glass.box(
          cx + Math.sin(a) * 6.42,
          2.15,
          cz + Math.cos(a) * 6.42,
          1.5,
          1.4,
          0.1,
          a
        );
        trim.box(
          cx + Math.sin(a) * 6.45,
          2.9,
          cz + Math.cos(a) * 6.45,
          1.55,
          0.1,
          0.15,
          a
        );
      }
      collider.prism(cx, cz, 6.5, 0, 4.35, 16);

      // Entry canopy collider
      collider.box(sx, 1.8, sz, 10.8, 3.6, 1.8, rot);
    }

    // Main building body collider
    collider.extrude(pts, -1, H);
    collider.poly(pts, H, 4);

    return {
      whiteWalls: whiteWalls.build(),
      creamWalls: creamWalls.build(),
      plumFascia: plumFascia.build(),
      glass: glass.build(),
      trim: trim.build(),
      roof: roof.build(),
      collider: collider.trimesh(),
      signTransform,
    };
  }, [b, e]);

  if (!built) return null;

  return (
    <group>
      {/* 3D Visual Meshes */}
      <mesh geometry={built.whiteWalls} castShadow receiveShadow>
        <meshStandardMaterial color={WALL_WHITE} roughness={0.88} />
      </mesh>
      <mesh geometry={built.creamWalls} castShadow receiveShadow>
        <meshStandardMaterial color={WALL_CREAM} roughness={0.85} />
      </mesh>
      <mesh geometry={built.plumFascia} castShadow receiveShadow>
        <meshStandardMaterial color={PLUM_BAND} roughness={0.72} />
      </mesh>
      <mesh geometry={built.glass}>
        <meshStandardMaterial color={CURTAIN_GLASS} roughness={0.18} metalness={0.5} />
      </mesh>
      <mesh geometry={built.trim} castShadow receiveShadow>
        <meshStandardMaterial color={MULLION_TRIM} roughness={0.65} />
      </mesh>
      <mesh geometry={built.roof} receiveShadow>
        <meshStandardMaterial color={ROOF_GREY} roughness={0.92} />
      </mesh>

      {/* Ramanujan Central Library 3D Signboard */}
      {built.signTransform && (
        <mesh
          position={built.signTransform.pos}
          rotation={[0, built.signTransform.rot, 0]}
        >
          <planeGeometry args={[9.8, 0.95]} />
          <meshStandardMaterial map={signTexture} roughness={0.7} />
        </mesh>
      )}

      {/* Physics Collider */}
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={built.collider} />
      </RigidBody>
    </group>
  );
}
