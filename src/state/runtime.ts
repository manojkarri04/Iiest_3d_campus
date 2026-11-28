/**
 * Per-frame mutable game state that must NOT trigger React renders.
 * Systems read/write this directly inside useFrame.
 */
export interface Interactable {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  label: string;
  /** Only active in this space (null = outdoors). */
  space: string | null;
  action: () => void;
}

export const runtime = {
  player: { x: 0, y: 0, z: 0, yaw: 0, speed: 0, grounded: true },
  camYaw: 0,
  camPitch: 0.25,
  /** Time of day in hours, authoritative copy (store mirrors it at low frequency). */
  time: 9.5,
  night: 0, // 0 day … 1 night
  rain: 0, // 0..1 smoothed
  pendingTeleport: null as null | { x: number; y: number; z: number; yaw?: number },
  interactables: new Map<string, Interactable>(),
  keys: new Set<string>(),
  npcs: [] as { x: number; z: number; talking: boolean }[],
  fps: 60,
  captureRequested: false,
  dismountRequested: false,
  flightSpeed: 0,
  altitude: 0,
};

export function registerInteractable(i: Interactable) {
  runtime.interactables.set(i.id, i);
  return () => {
    runtime.interactables.delete(i.id);
  };
}
