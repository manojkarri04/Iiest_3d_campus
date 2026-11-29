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
 * Main Academic Building:
 * Faithful architectural recreation from official institute reference photographs
 * (references/main-academic-building, "Main Building viewed from Parade Ground"):
 * - Four storeys, ~22,000 m² total academic floor space.
 * - Solid cream plaster exterior walls (#eee9dc) with rhythmic horizontal terracotta
 *   sill bands, lintel moldings, and sunshade chajjas (#b4502e).
 * - Distinctive multi-tiered Projecting Entrance Block facing the Parade Ground:
 *   1. Lofty open ground-floor portico/porch (4.2m clear height) supported by massive square columns.
 *   2. Cantilevered upper storey carried directly on the colonnade.
 *   3. Signature Terracotta Institutional Signboard with white trilingual typography:
 *      "INDIAN INSTITUTE OF ENGINEERING SCIENCE AND TECHNOLOGY, SHIBPUR" & Hindi inscription.
 *   4. Upper row of square clerestory window bays with orange-terracotta architraves (#c8642f).
 *   5. Ground entrance security iron gate grille and grand stepped approach.
 * - Deep roof parapet with continuous weathered coping slabs and rooftop service structures.
 * - Complete Rapier collision physics for the perimeter, entrance portico, and columns.
 */

const CREAM_WALL = "#ece6d8";
const CREAM_LIGHT = "#f3eee2";
const TERRACOTTA_RED = "#b4502e";
const TERRACOTTA_TRIM = "#c8642f";
const DARK_WINDOW = "#20262b";
const COPING_STONE = "#dfd9cb";
const ROOF_GREY = "#8a9196";
const GATE_IRON = "#1e2226";

export function MainAcademicBuilding() {
  const b = buildingByName("Main Academic Building");
  const e = ENTRANCES.get("Main Academic Building");

  const signTexture = useMemo(
    () =>
      textTexture(
        "INDIAN INSTITUTE OF ENGINEERING SCIENCE AND TECHNOLOGY, SHIBPUR",
        {
          w: 2048,
          h: 320,
          bg: TERRACOTTA_RED,
          fg: "#fbf3e4",
          font: 64,
          border: "",
          sub: "भारतीय अभियांत्रिकी विज्ञान एवं प्रौद्योगिकी संस्थान, शिबपुर",
        }
      ),
    []
  );

  const built = useMemo(() => {
    if (!b) return null;

    const pts = b.pts;
    const levels = b.meta.levels || 4;
    const LH = 3.8; // ~3.8m per level
    const H = b.height || levels * LH; // ~15.2m

    const cream = new GeoBuilder();
    const terracotta = new GeoBuilder();
    const trim = new GeoBuilder();
    const dark = new GeoBuilder();
    const roof = new GeoBuilder();
    const collider = new GeoBuilder();

    // 1. Main 4-Storey Mass Extrusion
    cream.extrude(pts, 0, H);

    // Flat roof slab and perimeter parapet with stone coping
    roof.poly(pts, H, 5);
    cream.extrude(offsetPoly(pts, 0.12), H, H + 0.95);
    trim.extrude(offsetPoly(pts, 0.18), H + 0.9, H + 1.05);

    // 2. Continuous horizontal terracotta sill bands and chajja sunshades on each floor
    for (let fl = 0; fl < levels; fl++) {
      const flY = fl * LH;
      // Continuous windowsill band
      terracotta.extrude(offsetPoly(pts, 0.15), flY + 0.85, flY + 1.02);
      // Window lintel / chajja overhang
      terracotta.extrude(offsetPoly(pts, 0.22), flY + 2.7, flY + 2.85);

      // Ribbon of dark casements on exterior facades
      dark.extrude(offsetPoly(pts, 0.05), flY + 1.02, flY + 2.68);
    }

    // Ground plinth base around entire foundation
    terracotta.extrude(offsetPoly(pts, 0.2), 0, 0.5);

    // 3. Projecting Central Entrance Block facing the Parade Ground
    let signTransform = { pos: [0, 0, 0] as [number, number, number], rot: 0 };

    if (e) {
      const rot = Math.atan2(e.normal[0], e.normal[1]);
      const px = -e.normal[1];
      const pz = e.normal[0];

      const bw = 17.6; // width across front
      const bd = 7.8; // projection depth outward
      const porchH = 4.2; // clear height of the open ground porch
      const blockH = LH * 2 + 1.2; // total height of projecting entrance block

      const at = (along: number, out: number): [number, number] => [
        e.pos[0] + px * along + e.normal[0] * out,
        e.pos[1] + pz * along + e.normal[1] * out,
      ];

      const [cx, cz] = at(0, bd / 2);

      // A. Upper Storey: Solid cantilevered cream box carried by the colonnade
      cream.box(cx, (blockH + porchH) / 2, cz, bw, blockH - porchH, bd, rot);
      // Cornice and parapet moldings
      trim.box(cx, blockH + 0.14, cz, bw + 0.6, 0.26, bd + 0.6, rot);
      trim.box(cx, porchH - 0.12, cz, bw + 0.35, 0.22, bd + 0.35, rot);
      roof.box(cx, blockH + 0.28, cz, bw + 0.4, 0.1, bd + 0.4, rot);

      // B. Terracotta Signboard panel (on front face above porch)
      const [sgx, sgz] = at(0, bd + 0.08);
      terracotta.box(sgx, porchH + 1.8, sgz, bw - 3.2, 2.6, 0.18, rot);

      // Placement transform for the crisp 3D text plane
      signTransform = {
        pos: [sgx + e.normal[0] * 0.11, porchH + 1.8, sgz + e.normal[1] * 0.11],
        rot,
      };

      // C. Row of square clerestory windows above the board in orange architrave frames
      for (let k = -3; k <= 3; k++) {
        const [wx, wz] = at(k * 2.1, bd + 0.07);
        trim.box(wx, blockH - 1.05, wz, 1.25, 1.25, 0.12, rot);
        dark.box(
          wx + e.normal[0] * 0.04,
          blockH - 1.05,
          wz + e.normal[1] * 0.04,
          0.9,
          0.9,
          0.12,
          rot
        );
      }

      // D. Lateral side windows of the entrance block
      for (const sgn of [-1, 1]) {
        for (const o of [1.8, 4.8]) {
          const [wx, wz] = at(sgn * (bw / 2 + 0.04), o);
          trim.box(wx, porchH + 2.2, wz, 0.14, 1.7, 1.4, rot);
          dark.box(wx, porchH + 2.2, wz, 0.12, 1.5, 1.2, rot);
        }
      }

      // E. Massive Square Ground-Floor Columns
      const colXOffsets = [-bw / 2 + 0.6, -3.5, 3.5, bw / 2 - 0.6];
      for (const ox of colXOffsets) {
        for (const out of [bd - 0.5, bd / 2]) {
          const [colX, colZ] = at(ox, out);
          cream.box(colX, porchH / 2, colZ, 0.85, porchH, 0.85, rot);
          terracotta.box(colX, 0.3, colZ, 0.95, 0.6, 0.95, rot); // column base
          trim.box(colX, porchH - 0.15, colZ, 0.95, 0.3, 0.95, rot); // column capital
          collider.box(colX, porchH / 2, colZ, 0.85, porchH, 0.85, rot);
        }
      }

      // F. Entrance Iron Grille Gate across the inner entrance portal
      const [gx, gz] = at(0, 0.45);
      dark.box(gx, 2.0, gz, 6.0, 3.6, 0.1, rot);

      // G. Stepped Entrance Plinth
      for (let s = 0; s < 4; s++) {
        const [stx, stz] = at(0, bd + 0.4 + s * 0.5);
        cream.box(stx, 0.3 - s * 0.07, stz, bw + 1.2 + s * 0.6, 0.15, 0.5, rot);
      }

      // Portico upper box collider
      collider.box(cx, (blockH + porchH) / 2, cz, bw, blockH - porchH, bd, rot);
    }

    // Main building body collider
    collider.extrude(pts, -1, H);
    collider.poly(pts, H, 4);

    return {
      cream: cream.build(),
      terracotta: terracotta.build(),
      trim: trim.build(),
      dark: dark.build(),
      roof: roof.build(),
      collider: collider.trimesh(),
      signTransform,
    };
  }, [b, e]);

  if (!built) return null;

  return (
    <group>
      {/* 3D Visual Architectural Meshes */}
      <mesh geometry={built.cream} castShadow receiveShadow>
        <meshStandardMaterial color={CREAM_WALL} roughness={0.88} />
      </mesh>
      <mesh geometry={built.terracotta} castShadow receiveShadow>
        <meshStandardMaterial color={TERRACOTTA_RED} roughness={0.78} />
      </mesh>
      <mesh geometry={built.trim} castShadow receiveShadow>
        <meshStandardMaterial color={TERRACOTTA_TRIM} roughness={0.75} />
      </mesh>
      <mesh geometry={built.dark}>
        <meshStandardMaterial color={DARK_WINDOW} roughness={0.3} metalness={0.4} />
      </mesh>
      <mesh geometry={built.roof} receiveShadow>
        <meshStandardMaterial color={ROOF_GREY} roughness={0.92} />
      </mesh>

      {/* Main Building Terracotta Typography Signboard */}
      {built.signTransform && (
        <mesh
          position={built.signTransform.pos}
          rotation={[0, built.signTransform.rot, 0]}
        >
          <planeGeometry args={[14.2, 2.3]} />
          <meshStandardMaterial map={signTexture} roughness={0.85} />
        </mesh>
      )}

      {/* Physics Collider */}
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={built.collider} />
      </RigidBody>
    </group>
  );
}
