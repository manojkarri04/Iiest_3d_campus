import { create } from "zustand";
import { runtime } from "./runtime";
import { LANDMARKS, landmarkById } from "@/data/landmarks";
import { P2 } from "@/lib/geo";

export type Phase = "loading" | "menu" | "playing";
export type Weather = "clear" | "haze" | "overcast" | "rain";
export type Quality = "auto" | "low" | "medium" | "high";
export type InteriorId = "main" | "library";

export interface RouteTarget {
  id: string;
  name: string;
  category: string;
  position: P2;
}

export interface Settings {
  quality: Quality;
  fov: number;
  sensitivity: number;
  invertY: boolean;
  camDistance: number;
  volume: number;
  timeSpeed: number; // game minutes per real second (0 = frozen)
  showFps: boolean;
}

export interface Dialogue {
  speaker: string;
  lines: string[];
  index: number;
}

interface GameState {
  phase: Phase;
  loadProgress: number;
  loadLabel: string;
  paused: boolean;
  mapOpen: boolean;
  photoMode: boolean;
  firstPerson: boolean;
  flying: boolean;
  pointerLocked: boolean;
  timeOfDay: number;
  weather: Weather;
  /** Quality actually in use (auto resolves to one of these). */
  tier: Exclude<Quality, "auto">;
  settings: Settings;
  discovered: Record<string, boolean>;
  nearLandmark: string | null;
  infoCard: string | null;
  prompt: string | null;
  dialogue: Dialogue | null;
  waypoint: string | null;
  routeTarget: RouteTarget | null;
  inside: InteriorId | null;
  fade: boolean;
  toast: string | null;

  set: (p: Partial<GameState>) => void;
  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void;
  setTime: (h: number) => void;
  discover: (id: string) => void;
  showToast: (t: string) => void;
  start: () => void;
  fastTravel: (id: string) => void;
  travelTo: (x: number, y: number, z: number, yaw: number | undefined, inside: InteriorId | null) => void;
  advanceDialogue: () => void;
}

const SETTINGS_KEY = "iiest-settings-v1";
const DISCOVERED_KEY = "iiest-discovered-v1";

function load<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const v = window.localStorage.getItem(key);
    return v ? { ...fallback, ...JSON.parse(v) } : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, v: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage unavailable – settings just won't persist */
  }
}

const defaultSettings: Settings = {
  quality: "auto",
  fov: 62,
  sensitivity: 1,
  invertY: false,
  camDistance: 5.5,
  volume: 0.6,
  timeSpeed: 1,
  showFps: false,
};

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useGame = create<GameState>((set, get) => ({
  phase: "loading",
  loadProgress: 0,
  loadLabel: "Reading OpenStreetMap survey…",
  paused: false,
  mapOpen: false,
  photoMode: false,
  firstPerson: false,
  flying: false,
  pointerLocked: false,
  timeOfDay: runtime.time,
  weather: "clear",
  tier: "medium",
  settings: load(SETTINGS_KEY, defaultSettings),
  discovered: load(DISCOVERED_KEY, {} as Record<string, boolean>),
  nearLandmark: null,
  infoCard: null,
  prompt: null,
  dialogue: null,
  waypoint: null,
  routeTarget: null,
  inside: null,
  fade: false,
  toast: null,

  set: (p) => set(p),
  setSetting: (k, v) => {
    const settings = { ...get().settings, [k]: v };
    save(SETTINGS_KEY, settings);
    set({ settings });
  },
  setTime: (h) => {
    runtime.time = ((h % 24) + 24) % 24;
    set({ timeOfDay: runtime.time });
  },
  discover: (id) => {
    if (get().discovered[id]) return;
    const discovered = { ...get().discovered, [id]: true };
    save(DISCOVERED_KEY, discovered);
    set({ discovered });
    const lm = landmarkById(id);
    if (lm) get().showToast(`Discovered: ${lm.name}`);
  },
  showToast: (toast) => {
    set({ toast });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => set({ toast: null }), 3500);
  },
  start: () => set({ phase: "playing", paused: false }),
  travelTo: (x, y, z, yaw, inside) => {
    set({ fade: true });
    setTimeout(() => {
      runtime.pendingTeleport = { x, y, z, yaw };
      set({ inside, mapOpen: false, infoCard: null, dialogue: null, ...(inside ? { flying: false } : {}) });
      setTimeout(() => set({ fade: false }), 350);
    }, 280);
  },
  fastTravel: (id) => {
    const lm = landmarkById(id);
    if (!lm) return;
    const [x, z] = lm.arrival ?? lm.position;
    const yaw = Math.atan2(lm.position[0] - x, lm.position[1] - z);
    get().travelTo(x, 1.2, z, yaw, null);
    get().showToast(`Fast travelled to ${lm.name}`);
  },
  advanceDialogue: () => {
    const d = get().dialogue;
    if (!d) return;
    if (d.index + 1 >= d.lines.length) set({ dialogue: null });
    else set({ dialogue: { ...d, index: d.index + 1 } });
  },
}));

export const ALL_LANDMARK_IDS = LANDMARKS.map((l) => l.id);
/** True when gameplay input should be ignored (menus etc.). */
export const inputBlocked = () => {
  const s = useGame.getState();
  return s.phase !== "playing" || s.paused || s.mapOpen || s.fade;
};
