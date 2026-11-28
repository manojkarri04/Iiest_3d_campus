import { CuboidCollider } from "@react-three/rapier";
import { P2 } from "@/lib/geo";

/** Invisible (or wall-backing) cuboid colliders following a polyline. */
export function SegmentWalls({ pts, closed = true, height = 3, thickness = 0.4, y = 0 }: { pts: P2[]; closed?: boolean; height?: number; thickness?: number; y?: number }) {
  const n = closed ? pts.length : pts.length - 1;
  const items = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05) continue;
    items.push(
      <CuboidCollider
        key={i}
        args={[len / 2 + thickness / 2, height / 2, thickness / 2]}
        position={[(a[0] + b[0]) / 2, y + height / 2, (a[1] + b[1]) / 2]}
        rotation={[0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0]}
      />,
    );
  }
  return <>{items}</>;
}
