"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Sky, Stars } from "@react-three/drei";
import { damp } from "@/lib/geo";
import { runtime } from "@/state/runtime";
import { useGame } from "@/state/useGame";
import { nightMaterials, windUniforms } from "@/game/world/materials";
import { updateAudio } from "./audio";

const MOON_DIR = new THREE.Vector3(-0.4, 0.8, 0.45).normalize();
const C = (h: string) => new THREE.Color(h);
const PALETTE = {
  dayFog: C("#c9dbe6"),
  duskFog: C("#e0a67a"),
  nightFog: C("#1a2540"),
  overcastFog: C("#aab2b8"),
  sunDay: C("#fff3dc"),
  sunDusk: C("#ff9a55"),
  moon: C("#b9c8ee"),
  skyDay: C("#bcd7ff"),
  skyNight: C("#8fa3d6"),
  groundDay: C("#8d8a6e"),
  groundNight: C("#454c5c"),
};

/** Sun, moon, sky, fog, stars and exposure, all driven by the time of day and the weather. */
export function Environment() {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sky = useRef<THREE.Mesh>(null);
  const stars = useRef<THREE.Points>(null);
  const clouds = useRef<THREE.Mesh>(null);
  const cloudMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uCover: { value: 0.45 }, uLight: { value: new THREE.Color("#ffffff") }, uShade: { value: new THREE.Color("#b9c4d0") }, uSun: { value: new THREE.Vector2(1, 0) } },
        vertexShader: `varying vec3 vW; varying vec2 vL; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vL = position.xy; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `
          varying vec3 vW; varying vec2 vL;
          uniform float uTime; uniform float uCover; uniform vec3 uLight; uniform vec3 uShade; uniform vec2 uSun;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*n(p); p = p*2.03 + 17.0; a *= 0.5; } return s; }
          void main(){
            vec2 p = vW.xz * 0.00085 + vec2(uTime * 0.006, uTime * 0.0025);
            float d = fbm(p) + 0.35 * fbm(p * 3.1 + 5.0) - 0.18;
            float a = smoothstep(1.0 - uCover, 1.0 - uCover + 0.28, d);
            // thicker cloud is greyer underneath; the side towards the sun is brighter
            float lit = clamp(0.62 + 0.9 * (fbm(p + uSun * 0.05) - d + 0.12), 0.0, 1.0);
            vec3 col = mix(uShade, uLight, lit);
            float edge = 1.0 - smoothstep(2200.0, 3800.0, length(vL));
            gl_FragColor = vec4(col, a * edge * 0.92);
          }`,
      }),
    [],
  );
  const indoor = useRef<THREE.AmbientLight>(null);
  const tier = useGame((s) => s.tier);
  const st = useRef({ cloud: 0, fogDensity: 0.0016, minuteAcc: 0, sunDir: new THREE.Vector3(0, 1, 0) });
  const fog = useMemo(() => new THREE.FogExp2("#c9dbe6", 0.0016), []);
  const tmp = useMemo(() => ({ a: new THREE.Color(), b: new THREE.Color() }), []);

  useEffect(() => {
    scene.fog = fog;
    scene.background = new THREE.Color("#c9dbe6");
    return () => {
      scene.fog = null;
    };
  }, [scene, fog]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const g = useGame.getState();
    const s = st.current;

    // ── clock ──
    if (g.phase === "playing" && !g.paused) {
      runtime.time = (runtime.time + (dt * g.settings.timeSpeed) / 60) % 24;
      s.minuteAcc += dt;
      if (s.minuteAcc > 1) {
        s.minuteAcc = 0;
        g.set({ timeOfDay: runtime.time });
      }
    }
    const t = runtime.time;

    // ── sun path: rises due east at 06:00, culminates to the south (Howrah is at 22.5°N) ──
    const ang = ((t - 6) / 12) * Math.PI;
    const elev = Math.sin(ang);
    s.sunDir.set(Math.cos(ang), Math.max(elev, -0.25) * 0.92, 0.38 * Math.max(0.2, elev)).normalize();
    const day = THREE.MathUtils.smoothstep(elev, -0.08, 0.22);
    const dusk = Math.max(0, 1 - Math.abs(elev) / 0.32) * (elev > -0.15 ? 1 : 0);
    runtime.night = 1 - day;

    // ── weather blend ──
    const wantCloud = g.weather === "overcast" ? 0.8 : g.weather === "rain" ? 1 : g.weather === "haze" ? 0.35 : 0;
    s.cloud = damp(s.cloud, wantCloud, 0.8, dt);
    runtime.rain = damp(runtime.rain, g.weather === "rain" ? 1 : 0, 0.7, dt);
    windUniforms.uWind.value = 1 + s.cloud * 1.2 + runtime.rain * 1.3;
    const wantFog = g.inside ? 0.0001 : g.weather === "haze" ? 0.0075 : g.weather === "rain" ? 0.0052 : g.weather === "overcast" ? 0.003 : 0.0015 + runtime.night * 0.0012;
    s.fogDensity = damp(s.fogDensity, wantFog, 1.2, dt);
    // thinner haze with altitude so the whole campus reads from a broom
    fog.density = s.fogDensity * (1 - Math.min(0.6, Math.max(0, runtime.player.y) / 120));

    tmp.a.copy(PALETTE.nightFog).lerp(PALETTE.dayFog, day).lerp(PALETTE.duskFog, dusk * 0.55 * (1 - s.cloud));
    tmp.b.copy(PALETTE.overcastFog).multiplyScalar(0.12 + day * 0.88);
    tmp.a.lerp(tmp.b, s.cloud);
    fog.color.copy(tmp.a);
    (scene.background as THREE.Color).copy(tmp.a);

    // ── lights ──
    const p = runtime.player;
    if (sun.current) {
      const moonUp = day < 0.05;
      const dir = moonUp ? MOON_DIR : s.sunDir;
      sun.current.position.set(p.x + dir.x * 160, Math.max(30, dir.y * 160), p.z + dir.z * 160);
      sun.current.target.position.set(p.x, 0, p.z);
      sun.current.target.updateMatrixWorld();
      const sunI = day * (4.2 - s.cloud * 3.3) * Math.min(1, Math.max(0.15, elev * 3.5));
      sun.current.intensity = g.inside ? 0 : moonUp ? 1.5 * (1 - s.cloud * 0.7) : sunI;
      sun.current.color.copy(moonUp ? PALETTE.moon : tmp.b.copy(PALETTE.sunDusk).lerp(PALETTE.sunDay, Math.min(1, Math.max(0, elev * 2.6))));
      sun.current.castShadow = tier !== "low" && !g.inside;
    }
    if (hemi.current) {
      hemi.current.intensity = g.inside ? 0.25 : 1.1 + day * (0.45 + s.cloud * 0.7);
      hemi.current.color.copy(PALETTE.skyNight).lerp(PALETTE.skyDay, day).lerp(PALETTE.overcastFog, s.cloud * 0.6 * day);
      hemi.current.groundColor.copy(PALETTE.groundNight).lerp(PALETTE.groundDay, day);
    }
    if (indoor.current) indoor.current.intensity = g.inside ? 1.5 : 0;

    // ── sky dome ──
    if (sky.current) {
      sky.current.visible = !g.inside && s.cloud < 0.7 && runtime.night < 0.98;
      const u = (sky.current.material as THREE.ShaderMaterial).uniforms;
      u.sunPosition.value.copy(s.sunDir);
      u.turbidity.value = 2.2 + s.cloud * 16;
      u.rayleigh.value = THREE.MathUtils.lerp(0.2, 1.9, day) + dusk * 1.6;
      sky.current.position.set(p.x, 0, p.z);
    }
    if (clouds.current) {
      clouds.current.visible = !g.inside;
      clouds.current.position.set(p.x, 620, p.z);
      const u = cloudMat.uniforms;
      u.uTime.value += dt * (1 + runtime.rain);
      u.uCover.value = 0.56 + s.cloud * 0.44;
      // lit by the sun by day, warm at dusk, dim blue at night; overcast flattens it to grey
      (u.uLight.value as THREE.Color).set("#3a4560").lerp(tmp.b.set("#ffffff"), day).lerp(tmp.b.set("#ffc79a"), dusk * 0.7).lerp(tmp.b.set("#c9ced3"), s.cloud * 0.7 * day);
      (u.uShade.value as THREE.Color).set("#1c2338").lerp(tmp.b.set("#aab6c4"), day).lerp(tmp.b.set("#b9806a"), dusk * 0.5).lerp(tmp.b.set("#7f868d"), s.cloud * day);
      (u.uSun.value as THREE.Vector2).set(s.sunDir.x, s.sunDir.z);
    }
    if (stars.current) {
      stars.current.visible = !g.inside && runtime.night > 0.35 && s.cloud < 0.6;
      stars.current.position.set(p.x, 0, p.z);
    }
    gl.toneMappingExposure = g.inside ? 1 : 0.68 + day * 0.14 - s.cloud * 0.05 * day;

    // lit windows & lamps come on at dusk
    const glow = Math.max(runtime.night, s.cloud * 0.25);
    for (const n of nightMaterials) n.mat.emissiveIntensity = glow * n.max;

    updateAudio(dt);
    void state;
  });

  const shadowSize = tier === "high" ? 4096 : 2048;
  return (
    <>
      <hemisphereLight ref={hemi} intensity={1} />
      <ambientLight ref={indoor} intensity={0} color="#fff1dc" />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-110}
        shadow-camera-right={110}
        shadow-camera-top={110}
        shadow-camera-bottom={-110}
        shadow-camera-near={1}
        shadow-camera-far={420}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
      />
      <Sky ref={sky as never} distance={4000} mieCoefficient={0.006} mieDirectionalG={0.86} />
      <mesh ref={clouds} rotation={[-Math.PI / 2, 0, 0]} material={cloudMat} renderOrder={-1} frustumCulled={false}>
        <planeGeometry args={[8000, 8000]} />
      </mesh>
      <Stars ref={stars as never} radius={900} depth={120} count={2200} factor={9} fade speed={0.4} />
    </>
  );
}
