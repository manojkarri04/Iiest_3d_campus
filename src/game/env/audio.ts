/**
 * Fully synthesised ambience (Web Audio): wind, birds, koel calls, night crickets, rain,
 * footsteps and the Clock Tower's hourly bell. No audio files are shipped.
 */
import { runtime } from "@/state/runtime";
import { useGame } from "@/state/useGame";
import { landmarkById } from "@/data/landmarks";

let ctx: AudioContext | null = null;
let master: GainNode;
let ambience: GainNode; // everything except footsteps; muffled indoors
let ambFilter: BiquadFilterNode;
let wind: GainNode;
let rain: GainNode;
let crickets: GainNode;
let flight: GainNode;
let flightFilter: BiquadFilterNode;
let noiseBuf: AudioBuffer;
let nextBird = 2;
let lastHour = -1;

function noiseSource() {
  const src = ctx!.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  return src;
}

export function resumeAudio() {
  if (typeof window === "undefined") return;
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = useGame.getState().settings.volume;
      master.connect(ctx.destination);
      ambFilter = ctx.createBiquadFilter();
      ambFilter.type = "lowpass";
      ambFilter.frequency.value = 18000;
      ambience = ctx.createGain();
      ambience.connect(ambFilter).connect(master);

      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02; // brown-ish noise
        d[i] = last * 3.5 + w * 0.15;
      }

      // wind through the trees
      const w = noiseSource();
      const wf = ctx.createBiquadFilter();
      wf.type = "lowpass";
      wf.frequency.value = 420;
      wind = ctx.createGain();
      wind.gain.value = 0.12;
      w.connect(wf).connect(wind).connect(ambience);
      w.start();
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lg = ctx.createGain();
      lg.gain.value = 160;
      lfo.connect(lg).connect(wf.frequency);
      lfo.start();

      // rushing air while flying: band-passed noise whose pitch and level follow airspeed
      const fl = noiseSource();
      flightFilter = ctx.createBiquadFilter();
      flightFilter.type = "bandpass";
      flightFilter.frequency.value = 500;
      flightFilter.Q.value = 0.6;
      flight = ctx.createGain();
      flight.gain.value = 0;
      fl.connect(flightFilter).connect(flight).connect(master);
      fl.start();

      // rain
      const r = noiseSource();
      const rf = ctx.createBiquadFilter();
      rf.type = "highpass";
      rf.frequency.value = 1400;
      rain = ctx.createGain();
      rain.gain.value = 0;
      r.connect(rf).connect(rain).connect(ambience);
      r.start();

      // crickets: a high tone chopped at ~28 Hz
      const c = ctx.createOscillator();
      c.frequency.value = 4300;
      const chop = ctx.createGain();
      chop.gain.value = 0;
      const sq = ctx.createOscillator();
      sq.type = "square";
      sq.frequency.value = 28;
      const sqg = ctx.createGain();
      sqg.gain.value = 0.5;
      sq.connect(sqg).connect(chop.gain);
      crickets = ctx.createGain();
      crickets.gain.value = 0;
      c.connect(chop).connect(crickets).connect(ambience);
      c.start();
      sq.start();
    }
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null; // audio is optional
  }
}

function chirp(f0: number, f1: number, dur: number, gain: number, pan: number, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(p).connect(ambience);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function birdCall() {
  const pan = Math.random() * 1.6 - 0.8;
  const kind = Math.random();
  if (kind < 0.22) {
    // Asian koel: rising "ku-oo, ku-oo"
    for (let i = 0; i < 3; i++) {
      chirp(700 + i * 40, 1150 + i * 70, 0.32, 0.035, pan, i * 0.55);
    }
  } else if (kind < 0.6) {
    // sparrow / myna chatter
    const n = 3 + Math.floor(Math.random() * 5);
    const base = 2600 + Math.random() * 1800;
    for (let i = 0; i < n; i++) chirp(base + Math.random() * 600, base - 500 + Math.random() * 900, 0.06 + Math.random() * 0.05, 0.02, pan, i * 0.11);
  } else {
    // crow
    for (let i = 0; i < 2; i++) chirp(620, 480, 0.22, 0.018, pan, i * 0.34);
  }
}

function bell(strikes: number, gain: number) {
  if (!ctx) return;
  for (let s = 0; s < strikes; s++) {
    const t = ctx.currentTime + s * 1.6;
    for (const [mult, amp, dec] of [
      [1, 1, 3.2],
      [2.01, 0.5, 2.2],
      [2.76, 0.3, 1.6],
      [5.4, 0.12, 0.9],
    ]) {
      const o = ctx.createOscillator();
      o.frequency.value = 311 * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain * amp, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g).connect(ambience);
      o.start(t);
      o.stop(t + dec + 0.1);
    }
  }
}

/** A passing horn from College Road, heard near the gates. */
function horn(gain: number) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const two = Math.random() < 0.5;
  for (const [f, start, len] of two ? [[415, 0, 0.16], [415, 0.24, 0.3]] : [[392, 0, 0.42]]) {
    for (const mult of [1, 1.26]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = f * mult;
      const flt = ctx.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.value = 1400;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + start);
      g.gain.linearRampToValueAtTime(gain * 0.5, t + start + 0.02);
      g.gain.setValueAtTime(gain * 0.5, t + start + len - 0.04);
      g.gain.linearRampToValueAtTime(0.0001, t + start + len);
      o.connect(flt).connect(g).connect(ambience);
      o.start(t + start);
      o.stop(t + start + len + 0.05);
    }
  }
}
let nextHorn = 6;

export function footstep(strength: number) {
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.playbackRate.value = 0.8 + Math.random() * 0.5;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = useGame.getState().inside ? 900 : 420 + Math.random() * 200;
  f.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.5 * strength, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 2, 0.12);
}

/** Called every frame by the environment system. */
export function updateAudio(dt: number) {
  if (!ctx || ctx.state !== "running") return;
  const s = useGame.getState();
  const t = ctx.currentTime;
  const active = s.phase === "playing" && !s.paused;
  master.gain.setTargetAtTime(active ? s.settings.volume : s.settings.volume * 0.25, t, 0.2);
  ambFilter.frequency.setTargetAtTime(s.inside ? 700 : 18000, t, 0.3);
  ambience.gain.setTargetAtTime(s.inside ? 0.35 : 1, t, 0.3);
  wind.gain.setTargetAtTime(0.1 + runtime.rain * 0.12 + (s.weather === "overcast" ? 0.05 : 0), t, 1);
  rain.gain.setTargetAtTime(runtime.rain * 0.22, t, 0.5);
  crickets.gain.setTargetAtTime(runtime.night * 0.018 * (1 - runtime.rain), t, 1);

  const air = Math.min(1, runtime.flightSpeed / 36);
  flight.gain.setTargetAtTime(s.flying && active ? 0.05 + air * 0.5 : 0, t, 0.25);
  flightFilter.frequency.setTargetAtTime(380 + air * 1100, t, 0.2);

  nextBird -= dt;
  if (nextBird <= 0) {
    const day = 1 - runtime.night;
    nextBird = 1.5 + Math.random() * 6 + runtime.night * 30 + runtime.rain * 10;
    if (active && day > 0.3 && runtime.rain < 0.5) birdCall();
  }

  // street noise leaks in through the gates
  nextHorn -= dt;
  if (nextHorn <= 0) {
    nextHorn = 5 + Math.random() * 14;
    let d = Infinity;
    for (const id of ["first-gate", "second-gate", "third-gate"]) {
      const gate = landmarkById(id);
      if (gate) d = Math.min(d, Math.hypot(runtime.player.x - gate.position[0], runtime.player.z - gate.position[1]));
    }
    const g = 0.05 / (1 + (d / 70) ** 2);
    if (active && !s.inside && g > 0.004 && runtime.night < 0.8) horn(g);
  }

  // the turret clock strikes the hour (louder the closer you are)
  const hour = Math.floor(runtime.time);
  if (lastHour === -1) lastHour = hour;
  if (hour !== lastHour) {
    lastHour = hour;
    const tower = landmarkById("clock-tower")!;
    const d = Math.hypot(runtime.player.x - tower.position[0], runtime.player.z - tower.position[1]);
    const g = 0.22 / (1 + (d / 90) ** 2);
    if (active && !s.inside && g > 0.004 && s.settings.timeSpeed <= 30) bell(Math.min(hour % 12 || 12, 4), g);
  }
}
