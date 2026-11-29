import { CAMPUS_ROADS } from "./campus";
import { P2, closestOnSegment, polylineLength } from "./geo";

interface RouteNode {
  id: number;
  point: P2;
  links: Map<number, number>;
}

export interface CampusRoute {
  points: P2[];
  distance: number;
}

function buildGraph(): RouteNode[] {
  const nodes: RouteNode[] = [];
  const byOsmId = new Map<number, number>();
  const link = (a: number, b: number) => {
    if (a === b) return;
    const distance = Math.hypot(nodes[a].point[0] - nodes[b].point[0], nodes[a].point[1] - nodes[b].point[1]);
    nodes[a].links.set(b, distance);
    nodes[b].links.set(a, distance);
  };

  for (const road of CAMPUS_ROADS) {
    let previous = -1;
    road.pts.forEach((point, index) => {
      const osmId = road.nodes[index];
      let node = byOsmId.get(osmId);
      if (node === undefined) {
        node = nodes.length;
        nodes.push({ id: osmId, point, links: new Map() });
        byOsmId.set(osmId, node);
      }
      if (previous >= 0) link(previous, node);
      previous = node;
    });
  }

  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (Math.hypot(nodes[i].point[0] - nodes[j].point[0], nodes[i].point[1] - nodes[j].point[1]) < 9) link(i, j);
    }
  }
  return nodes;
}

const graph = buildGraph();

function closestNode(point: P2): number {
  let closest = -1;
  let distance = Infinity;
  for (let i = 0; i < graph.length; i++) {
    const d = Math.hypot(graph[i].point[0] - point[0], graph[i].point[1] - point[1]);
    if (d < distance) {
      closest = i;
      distance = d;
    }
  }
  return closest;
}

export function nearestPointOnRoad(point: P2, roadId: number): P2 | null {
  const road = CAMPUS_ROADS.find((candidate) => candidate.id === roadId);
  if (!road) return null;
  let nearest: P2 | null = null;
  let distance = Infinity;
  for (let i = 0; i < road.pts.length - 1; i++) {
    const candidate = closestOnSegment(point[0], point[1], road.pts[i], road.pts[i + 1]);
    const d = Math.hypot(candidate[0] - point[0], candidate[1] - point[1]);
    if (d < distance) {
      nearest = candidate;
      distance = d;
    }
  }
  return nearest;
}

export function findCampusRoute(start: P2, end: P2): CampusRoute | null {
  const startNode = closestNode(start);
  const endNode = closestNode(end);
  if (startNode < 0 || endNode < 0) return null;

  const distances = new Array<number>(graph.length).fill(Infinity);
  const previous = new Array<number>(graph.length).fill(-1);
  const remaining = new Set<number>(graph.map((_, index) => index));
  distances[startNode] = 0;

  while (remaining.size) {
    let current = -1;
    for (const index of remaining) {
      if (current < 0 || distances[index] < distances[current]) current = index;
    }
    if (current < 0 || !Number.isFinite(distances[current])) break;
    if (current === endNode) break;
    remaining.delete(current);

    for (const [next, cost] of graph[current].links) {
      if (!remaining.has(next)) continue;
      const candidate = distances[current] + cost;
      if (candidate < distances[next]) {
        distances[next] = candidate;
        previous[next] = current;
      }
    }
  }

  if (startNode !== endNode && previous[endNode] < 0) return null;
  const path: P2[] = [];
  for (let node = endNode; node >= 0; node = previous[node]) {
    path.push(graph[node].point);
    if (node === startNode) break;
  }
  if (path[path.length - 1] !== graph[startNode].point) return null;
  path.reverse();
  const points = [start, ...path, end];
  return { points, distance: polylineLength(points) };
}
