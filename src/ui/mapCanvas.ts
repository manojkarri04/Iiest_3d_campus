/** 2D map rendering shared by the minimap and the full-screen campus map. */
import { BOUNDARY, CONTEXT_BUILDINGS, GREENS, RIVER, ROADS, WATER } from "@/lib/campus";
import { BUILDINGS } from "@/data/landmarks";
import { P2 } from "@/lib/geo";

export const MAP = { minX: -570, maxX: 650, minZ: -320, maxZ: 410, scale: 1.5 };
export const MAP_W = (MAP.maxX - MAP.minX) * MAP.scale;
export const MAP_H = (MAP.maxZ - MAP.minZ) * MAP.scale;
export const toMap = (x: number, z: number): P2 => [(x - MAP.minX) * MAP.scale, (z - MAP.minZ) * MAP.scale];

let cached: HTMLCanvasElement | null = null;

export function staticMap(): HTMLCanvasElement {
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = MAP_W;
  c.height = MAP_H;
  const ctx = c.getContext("2d")!;
  const path = (pts: P2[], close = true) => {
    ctx.beginPath();
    pts.forEach((p, i) => {
      const [x, y] = toMap(p[0], p[1]);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    if (close) ctx.closePath();
  };
  ctx.fillStyle = "#23301f";
  ctx.fillRect(0, 0, MAP_W, MAP_H);
  for (const r of RIVER) {
    path(r);
    ctx.fillStyle = "#2c5b70";
    ctx.fill();
  }
  // campus ground
  path(BOUNDARY);
  ctx.fillStyle = "#3d5a34";
  ctx.fill();
  for (const g of GREENS) {
    path(g.pts);
    ctx.fillStyle = g.kind === "wood" ? "#2f4d2a" : g.kind === "pool" ? "#3fa7c4" : g.kind === "sports" ? "#77786f" : g.campus ? "#5f8a45" : "#2c4226";
    ctx.fill();
  }
  for (const w of WATER) {
    path(w.pts);
    ctx.fillStyle = "#3b7f9a";
    ctx.fill();
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const pass of [0, 1])
    for (const r of ROADS) {
      path(r.pts, false);
      const foot = r.kind === "footway" || r.kind === "path" || r.kind === "track";
      ctx.lineWidth = (r.width + (pass ? 0 : 2)) * MAP.scale * (foot ? 0.8 : 1);
      ctx.strokeStyle = pass ? (r.campus ? (foot ? "#c9b08a" : "#d8d4c8") : "#6b6f6a") : "#1a2118";
      ctx.stroke();
    }
  for (const b of CONTEXT_BUILDINGS) {
    path(b.pts);
    ctx.fillStyle = "#4a4d49";
    ctx.fill();
  }
  for (const b of BUILDINGS) {
    path(b.pts);
    ctx.fillStyle = b.meta.verification === "approx" && !b.meta.osmId ? "#8f7a5a" : b.meta.style === "gothic" || b.meta.style === "tower" ? "#e9d9a8" : b.meta.style === "hostel" || b.meta.style === "colonial" ? "#c98f6b" : "#d9b77a";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#1a1510";
    if (b.meta.verification === "approx" && !b.meta.osmId) ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  path(BOUNDARY);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#e8c66a";
  ctx.setLineDash([10, 6]);
  ctx.stroke();
  ctx.setLineDash([]);
  // lake / ground labels
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = "italic 15px Georgia, serif";
  ctx.textAlign = "center";
  for (const a of [...WATER, ...GREENS]) {
    if (!a.name || !a.campus) continue;
    const [x, y] = toMap(a.center[0], a.center[1]);
    ctx.fillText(a.name, x, y);
  }
  ctx.fillStyle = "rgba(190,220,235,0.8)";
  ctx.font = "italic 22px Georgia, serif";
  const [rx, ry] = toMap(60, 372);
  ctx.fillText("H o o g h l y   R i v e r", rx, ry);
  cached = c;
  return c;
}
