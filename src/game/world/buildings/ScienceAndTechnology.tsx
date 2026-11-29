"use client";
import { useMemo } from "react";
import * as THREE from "three";
import { CuboidCollider, RigidBody, TrimeshCollider } from "@react-three/rapier";
import { buildingByName } from "@/data/landmarks";
import { GeoBuilder } from "@/lib/geoBuilder";
import { ENTRANCES } from "@/lib/placement";
import { offsetPoly } from "@/lib/geo";

/**
 * Science & Technology Building (SnT and UCO Bank building):
 * Modelled from official reference photographs (references/science-technology-building):
 * - Eight storeys, ~14,400 m² floor space.
 * - Modern concrete frame with rhythmic horizontal ribbon glazing and terracotta spandrels.
 * - Distinctive spherical RED RIBBED ENTRANCE DOME over the main entry portal.
 * - Grand stepped front entrance plinth with multiple glazed doorway bays.
 * - Tall red terracotta stair tower at the building's terminus rising above the main roof.
 * - Full Rapier physics collision system for walls, entrance portal, and stair tower.
 */

const CREAM_CONCRETE = "#ebe6d8";
const TERRACOTTA_RED = "#ab3a2f";
const DARK_GLASS = "#262e33";
const ROOF_GREY = "#889096";

export function ScienceAndTechnology() {
  const b = buildingByName("Science & Technology Building");
  const e = ENTRANCES.get("Science & Technology Building");

  const built = useMemo(() => {
    if (!b) return null;

    const pts = b.pts;
    const H = b.height; // ~29.6m (8 storeys * 3.7m)
    const levels = b.meta.levels;
    const LH = 3.7;

    const concrete = new GeoBuilder();
    const terracotta = new GeoBuilder();
    const glass = new GeoBuilder();
    const roof = new GeoBuilder();
    const collider = new GeoBuilder();

    // 1. Main 8-Storey Extruded Structural Core
    concrete.extrude(pts, 0, H);
    // Roof slab and parapet
    roof.poly(pts, H, 5);
    concrete.extrude(offsetPoly(pts, 0.1), H, H + 0.9);

    // 2. Horizontal Ribbon Windows & Spandrel Bands across all 8 floors
    for (let fl = 0; fl < levels; fl++) {
      const y0 = fl * LH + 0.85;
      const y1 = y0 + 1.8;
      // Dark continuous ribbon glass
      glass.extrude(offsetPoly(pts, 0.04), y0, y1);
      // Terracotta sunshade & spandrel trim band
      terracotta.extrude(offsetPoly(pts, 0.16), y1, y1 + 0.35);
    }

    // 3. Ground Entrance Plinth & Base
    terracotta.extrude(offsetPoly(pts, 0.25), 0, 0.6);

    // 4. Custom Architecture from References: Red Entrance Dome & Stair Tower
    let domeMesh: THREE.BufferGeometry | null = null;
    let domeMat = new THREE.MeshStandardMaterial({ color: TERRACOTTA_RED, roughness: 0.65 });

    if (e) {
      const rot = Math.atan2(e.normal[0], e.normal[1]);
      const px = -e.normal[1];
      const pz = e.normal[0];

      // Red Dome over main entrance
      const sphereGeo = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      const domeM = new THREE.Matrix4().compose(
        new THREE.Vector3(e.pos[0] + e.normal[0] * 4.5, 3.4, e.pos[1] + e.normal[1] * 4.5),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot),
        new THREE.Vector3(9.2, 4.4, 6.8)
      );
      domeMesh = sphereGeo.clone();
      domeMesh.applyMatrix4(domeM);

      // Entrance portico columns & canopy
      concrete.box(e.pos[0] + e.normal[0] * 4.5, 1.7, e.pos[1] + e.normal[1] * 4.5, 17.5, 3.4, 8.8, rot);

      // Wide glazed entrance doors
      for (let k = -3; k <= 3; k++) {
        glass.box(
          e.pos[0] + e.normal[0] * 8.9 - e.normal[1] * k * 2.2,
          1.6,
          e.pos[1] + e.normal[1] * 8.9 + e.normal[0] * k * 2.2,
          1.7,
          2.6,
          0.08,
          rot
        );
      }

      // Entrance steps
      for (let s = 0; s < 4; s++) {
        concrete.box(
          e.pos[0] + e.normal[0] * (9.2 + s * 0.45),
          0.25 - s * 0.06,
          e.pos[1] + e.normal[1] * (9.2 + s * 0.45),
          18.5 + s * 0.5,
          0.12,
          0.5,
          rot
        );
      }

      // 5. Terracotta Stair Tower (at the far wing terminus)
      let far = pts[0];
      let best = -Infinity;
      for (const q of pts) {
        const d = (q[0] - e.pos[0]) * px + (q[1] - e.pos[1]) * pz + ((q[0] - b.center[0]) * e.normal[0] + (q[1] - b.center[1]) * e.normal[1]) * 0.5;
        if (d > best) {
          best = d;
          far = q;
        }
      }

      const tx = far[0] + px * 2.5 + e.normal[0] * 1.5;
      const tz = far[1] + pz * 2.5 + e.normal[1] * 1.5;

      // Tower structure rises 3.5m above main 8-storey roof
      const towerH = H + 3.5;
      terracotta.box(tx, towerH / 2, tz, 8.4, towerH, 9.4, rot);
      roof.box(tx, towerH + 0.15, tz, 8.8, 0.3, 9.8, rot);

      // Square stairwell ventilation/light openings on tower face
      for (let lv = 0; lv < levels; lv++) {
        for (const o of [-2.2, 2.2]) {
          glass.box(
            tx + e.normal[0] * 4.75 + px * o,
            lv * LH + 2.2,
            tz + e.normal[1] * 4.75 + pz * o,
            1.6,
            1.6,
            0.08,
            rot
          );
        }
      }

      // Colliders for entrance and tower
      collider.box(e.pos[0] + e.normal[0] * 4.5, 3.6, e.pos[1] + e.normal[1] * 4.5, 17.5, 7.2, 8.8, rot);
      collider.box(tx, towerH / 2, tz, 8.4, towerH, 9.4, rot);
    }

    // Main building collider
    collider.extrude(pts, -1, H);
    collider.poly(pts, H, 4);

    return {
      concrete: concrete.build(),
      terracotta: terracotta.build(),
      glass: glass.build(),
      roof: roof.build(),
      domeMesh,
      domeMat,
      collider: collider.trimesh(),
    };
  }, [b, e]);

  if (!built) return null;

  return (
    <group>
      {/* 3D Visual Meshes */}
      <mesh geometry={built.concrete} castShadow receiveShadow>
        <meshStandardMaterial color={CREAM_CONCRETE} roughness={0.88} />
      </mesh>
      <mesh geometry={built.terracotta} castShadow receiveShadow>
        <meshStandardMaterial color={TERRACOTTA_RED} roughness={0.78} />
      </mesh>
      <mesh geometry={built.glass}>
        <meshStandardMaterial color={DARK_GLASS} roughness={0.25} metalness={0.4} />
      </mesh>
      <mesh geometry={built.roof} receiveShadow>
        <meshStandardMaterial color={ROOF_GREY} roughness={0.9} />
      </mesh>
      {built.domeMesh && (
        <mesh geometry={built.domeMesh} material={built.domeMat} castShadow receiveShadow />
      )}

      {/* Physics Rigid Body Collision */}
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={built.collider} />
      </RigidBody>
    </group>
  );
}
