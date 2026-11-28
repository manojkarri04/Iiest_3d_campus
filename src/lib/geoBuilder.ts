import * as THREE from "three";
import { P2 } from "./geo";

/**
 * Minimal mesh accumulator: lets world generators append quads/boxes/polygons into a single
 * BufferGeometry so that a whole category of objects renders in one draw call.
 */
export class GeoBuilder {
  pos: number[] = [];
  uv: number[] = [];
  idx: number[] = [];
  /** Vertex-colour runs: [first vertex, r, g, b]. Empty = no colour attribute. */
  private tints: [number, number, number, number][] = [];

  /** All geometry appended from now on gets this vertex colour (multiplies the material colour). */
  tint(r = 1, g = 1, b = 1) {
    this.tints.push([this.vertexCount, r, g, b]);
  }

  get vertexCount() {
    return this.pos.length / 3;
  }

  /** Quad a→b→c→d (counter-clockwise when seen from the front). */
  quad(a: number[], b: number[], c: number[], d: number[], uv: [number, number, number, number] = [0, 0, 1, 1]) {
    const i = this.vertexCount;
    this.pos.push(...a, ...b, ...c, ...d);
    const [u0, v0, u1, v1] = uv;
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  tri(a: number[], b: number[], c: number[]) {
    const i = this.vertexCount;
    this.pos.push(...a, ...b, ...c);
    this.uv.push(0, 0, 1, 0, 0.5, 1);
    this.idx.push(i, i + 1, i + 2);
  }

  /** Vertical wall from (a) to (b) between heights y0..y1, facing the right-hand side of a→b. */
  wall(a: P2, b: P2, y0: number, y1: number, uv: [number, number, number, number] = [0, 0, 1, 1]) {
    this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], uv);
  }

  /** Extrude a closed footprint into walls (double-sided material recommended). */
  extrude(pts: P2[], y0: number, y1: number, uvScale = 4) {
    let u = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.wall(a, b, y0, y1, [u / uvScale, y0 / uvScale, (u + l) / uvScale, y1 / uvScale]);
      u += l;
    }
  }

  /** Flat polygon at height y (earcut triangulated), world-space UVs. Faces up. */
  poly(pts: P2[], y: number, uvScale = 4, holes: P2[][] = []) {
    const contour = pts.map((p) => new THREE.Vector2(p[0], p[1]));
    const hs = holes.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1])));
    const tris = THREE.ShapeUtils.triangulateShape(contour, hs);
    const all = [...pts, ...holes.flat()];
    const base = this.vertexCount;
    for (const p of all) {
      this.pos.push(p[0], y, p[1]);
      this.uv.push(p[0] / uvScale, p[1] / uvScale);
    }
    for (const t of tris) {
      // make sure the triangle faces +y
      const [a, b, c] = t.map((i) => all[i]);
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross > 0) this.idx.push(base + t[0], base + t[2], base + t[1]);
      else this.idx.push(base + t[0], base + t[1], base + t[2]);
    }
  }

  /** Axis-aligned box rotated about Y by `rot` radians. */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, rot = 0, uvScale = 0) {
    const c = Math.cos(rot),
      s = Math.sin(rot);
    const hx = sx / 2,
      hy = sy / 2,
      hz = sz / 2;
    const v = (x: number, y: number, z: number) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];
    const su = uvScale ? sx / uvScale : 1,
      sv = uvScale ? sy / uvScale : 1,
      sw = uvScale ? sz / uvScale : 1;
    this.quad(v(-hx, -hy, hz), v(hx, -hy, hz), v(hx, hy, hz), v(-hx, hy, hz), [0, 0, su, sv]);
    this.quad(v(hx, -hy, -hz), v(-hx, -hy, -hz), v(-hx, hy, -hz), v(hx, hy, -hz), [0, 0, su, sv]);
    this.quad(v(hx, -hy, hz), v(hx, -hy, -hz), v(hx, hy, -hz), v(hx, hy, hz), [0, 0, sw, sv]);
    this.quad(v(-hx, -hy, -hz), v(-hx, -hy, hz), v(-hx, hy, hz), v(-hx, hy, -hz), [0, 0, sw, sv]);
    this.quad(v(-hx, hy, hz), v(hx, hy, hz), v(hx, hy, -hz), v(-hx, hy, -hz), [0, 0, su, sw]);
    this.quad(v(-hx, -hy, -hz), v(hx, -hy, -hz), v(hx, -hy, hz), v(-hx, -hy, hz), [0, 0, su, sw]);
  }

  /** Vertical n-sided prism (turrets, posts) with a flat cap. */
  prism(cx: number, cz: number, r: number, y0: number, y1: number, sides = 8, rot = 0) {
    const ring: P2[] = [];
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      ring.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
    this.extrude(ring, y0, y1);
    this.poly(ring, y1, 3);
  }

  /** Append an existing geometry transformed by a matrix. */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    const base = this.vertexCount;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      if (uv) this.uv.push(uv.getX(i), uv.getY(i));
      else this.uv.push(0, 0);
      this.idx.push(base + i);
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.tints.length) {
      const n = this.vertexCount;
      const col = new Float32Array(n * 3).fill(1);
      for (let t = 0; t < this.tints.length; t++) {
        const [from, r, gg, b] = this.tints[t];
        const to = t + 1 < this.tints.length ? this.tints[t + 1][0] : n;
        for (let i = from; i < to; i++) {
          col[i * 3] = r;
          col[i * 3 + 1] = gg;
          col[i * 3 + 2] = b;
        }
      }
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    }
    g.setIndex(this.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }

  /** Raw arrays for a Rapier trimesh collider. */
  trimesh(): [Float32Array, Uint32Array] {
    return [new Float32Array(this.pos), new Uint32Array(this.idx)];
  }
}
