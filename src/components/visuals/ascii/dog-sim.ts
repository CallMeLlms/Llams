import type { AsciiDogConfig } from "./config";

export const MAX_DOGS = 8;

/** Floats per dog in `data`: four vec4s the shader reads as uDogs[i * 4 + k]. */
export const DOG_FLOATS = 16;

export type DogSim = {
  /**
   * Per dog: [J0.xy J1.xy] [J2.xy J3.xy] [J4.xy heading phase] [speed01 rest 0 0],
   * J0..J4 = head, chest, hips, tail base, tail tip, in grid cells (origin bottom-left).
   */
  data: Float32Array;
  count: number;
  /** Effective dog length in cells (capped on narrow canvases); updated by resize. */
  length: number;
  /** Sets the world size in cells; call whenever the grid changes. */
  resize(cols: number, rows: number): void;
  step(dt: number): void;
};

type Config = Pick<
  AsciiDogConfig,
  "dogCount" | "dogLength" | "playChance" | "restChance" | "textBand"
>;

const WANDER = 0;
const PLAY = 1;
const REST = 2;

const TICK = 1 / 60;
const MAX_FRAME = 0.1;
const TAU = Math.PI * 2;

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const wrap = (a: number) => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};

// Segment lengths as fractions of the dog length: head-chest, chest-hips, hips-tail base, tail.
// Nose to rump comes to about 75% of the length, the tail the rest.
const SEG = [0.2, 0.3, 0.1, 0.25];

// Resting pose: cumulative bend of each segment away from "straight back", so the dog curls into a C
// with its tail tip beside its head. The side (+1/-1) is picked per dog.
const CURL = [0.9, 2.0, 2.9, 3.9];

export function createDogSim(config: Config): DogSim {
  const n = clamp(Math.round(config.dogCount), 1, MAX_DOGS);
  let L = config.dogLength;

  let seed = 0x9e3779b9;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const jx = new Float32Array(n * 5);
  const jy = new Float32Array(n * 5);
  const heading = new Float32Array(n);
  const speed = new Float32Array(n);
  const phase = new Float32Array(n);
  const wag = new Float32Array(n);
  const rest = new Float32Array(n);
  const timer = new Float32Array(n);
  const noise = new Float32Array(n);
  const state = new Uint8Array(n);
  const partner = new Int8Array(n);
  const chaser = new Uint8Array(n);
  const side = new Int8Array(n);
  const data = new Float32Array(MAX_DOGS * DOG_FLOATS);

  let cruise = 0.45 * L; // cells per second at a calm trot
  let playSpeed = 2 * cruise;
  let cols = 1;
  let rows = 1;
  let time = 0;
  let acc = 0;
  let placed = false;

  const buildSpine = (i: number) => {
    const o = i * 5;
    const r = rest[i];
    for (let k = 1; k < 5; k++) {
      let dx = jx[o + k] - jx[o + k - 1];
      let dy = jy[o + k] - jy[o + k - 1];
      if (k === 4) {
        // tail wag: push the tip sideways before re-normalising to the segment length
        const px = -(jy[o + 3] - jy[o + 2]);
        const py = jx[o + 3] - jx[o + 2];
        const pl = Math.hypot(px, py) || 1;
        const amp = Math.sin(wag[i]) * 0.8 * (1 - 0.7 * r);
        const d0 = Math.hypot(dx, dy) || 1;
        dx += (px / pl) * amp * d0;
        dy += (py / pl) * amp * d0;
      }
      let d = Math.hypot(dx, dy);
      if (d < 1e-4) {
        dx = -Math.cos(heading[i]);
        dy = -Math.sin(heading[i]);
        d = 1;
      }
      let ux = dx / d;
      let uy = dy / d;
      if (r > 0.001) {
        // blend towards the curled pose, which is defined relative to the heading
        const a = heading[i] + Math.PI + side[i] * CURL[k - 1];
        ux = ux * (1 - r) + Math.cos(a) * r;
        uy = uy * (1 - r) + Math.sin(a) * r;
        const ul = Math.hypot(ux, uy) || 1;
        ux /= ul;
        uy /= ul;
      }
      jx[o + k] = jx[o + k - 1] + ux * SEG[k - 1] * L;
      jy[o + k] = jy[o + k - 1] + uy * SEG[k - 1] * L;
    }
  };

  const writeData = (i: number) => {
    const o = i * 5;
    const b = i * DOG_FLOATS;
    data[b] = jx[o];
    data[b + 1] = jy[o];
    data[b + 2] = jx[o + 1];
    data[b + 3] = jy[o + 1];
    data[b + 4] = jx[o + 2];
    data[b + 5] = jy[o + 2];
    data[b + 6] = jx[o + 3];
    data[b + 7] = jy[o + 3];
    data[b + 8] = jx[o + 4];
    data[b + 9] = jy[o + 4];
    data[b + 10] = heading[i];
    data[b + 11] = phase[i];
    data[b + 12] = clamp(speed[i] / playSpeed, 0, 1);
    data[b + 13] = rest[i];
  };

  const place = () => {
    for (let i = 0; i < n; i++) {
      const o = i * 5;
      heading[i] = rand() * TAU;
      jx[o] = cols * (0.12 + 0.76 * rand());
      jy[o] = rows * (config.textBand + (1 - config.textBand) * (0.1 + 0.8 * rand()));
      speed[i] = cruise * 0.6;
      noise[i] = rand() * 100;
      phase[i] = rand() * TAU;
      wag[i] = rand() * TAU;
      state[i] = WANDER;
      partner[i] = -1;
      side[i] = rand() < 0.5 ? 1 : -1;
      // start as a straight line behind the head so the first frames are not scrambled
      for (let k = 1; k < 5; k++) {
        jx[o + k] = jx[o + k - 1] - Math.cos(heading[i]) * SEG[k - 1] * L;
        jy[o + k] = jy[o + k - 1] - Math.sin(heading[i]) * SEG[k - 1] * L;
      }
    }
    placed = true;
  };

  const startPlay = () => {
    const a = Math.floor(rand() * n);
    if (state[a] !== WANDER) return;
    let b = -1;
    let best = Infinity;
    for (let j = 0; j < n; j++) {
      if (j === a || state[j] !== WANDER) continue;
      const d = Math.hypot(jx[j * 5 + 1] - jx[a * 5 + 1], jy[j * 5 + 1] - jy[a * 5 + 1]);
      if (d < best) {
        best = d;
        b = j;
      }
    }
    if (b < 0) return;
    const t = 4 + rand() * 3;
    state[a] = state[b] = PLAY;
    partner[a] = b;
    partner[b] = a;
    chaser[a] = 1;
    chaser[b] = 0;
    timer[a] = timer[b] = t;
  };

  const updateDog = (i: number, h: number) => {
    const o = i * 5;
    const x = jx[o];
    const y = jy[o];
    const t = time + noise[i];
    let turn = 0;
    let target = 0;

    if (state[i] === WANDER) {
      turn = Math.sin(t * 0.7) * 0.8 + Math.sin(t * 1.9) * 0.4;
      target = cruise * (0.7 + 0.3 * Math.sin(t * 0.4));
      if (rand() < config.restChance * h) {
        state[i] = REST;
        timer[i] = 3 + rand() * 3;
      }
    } else if (state[i] === PLAY) {
      const p = partner[i];
      timer[i] -= h;
      if (p < 0 || state[p] !== PLAY || timer[i] <= 0) {
        state[i] = WANDER;
        if (p >= 0 && state[p] === PLAY) state[p] = WANDER;
        partner[i] = -1;
      } else if (chaser[i]) {
        const dx = jx[p * 5 + 1] - x;
        const dy = jy[p * 5 + 1] - y;
        turn = clamp(wrap(Math.atan2(dy, dx) - heading[i]) * 4, -4, 4);
        target = playSpeed;
        if (Math.hypot(dx, dy) < 0.45 * L) {
          chaser[i] = 0; // tagged: roles swap
          chaser[p] = 1;
        }
      } else {
        turn = Math.sin(t * 2.3) * 2;
        target = playSpeed * 0.9;
      }
    } else {
      target = 0;
      timer[i] -= h;
      if (timer[i] <= 0) state[i] = WANDER;
    }

    // soft steering back from the edges and away from the text band
    const m = 0.7 * L;
    const bottom = Math.max(m, config.textBand * rows);
    const sx = clamp((m - x) / m, 0, 1) - clamp((x - (cols - m)) / m, 0, 1);
    const sy = clamp((bottom - y) / m, 0, 1) - clamp((y - (rows - m)) / m, 0, 1);
    const mag = Math.min(1, Math.hypot(sx, sy));
    if (mag > 0) {
      const back = clamp(wrap(Math.atan2(sy, sx) - heading[i]) * 3, -3, 3);
      turn = turn * (1 - mag) + back * mag;
    }

    // separation (a play partner is allowed close)
    const sep = 0.8 * L;
    for (let j = 0; j < n; j++) {
      if (j === i || j === partner[i]) continue;
      const dx = x - jx[j * 5];
      const dy = y - jy[j * 5];
      const d = Math.hypot(dx, dy);
      if (d < sep && d > 1e-4) {
        turn += clamp(wrap(Math.atan2(dy, dx) - heading[i]) * 1.5, -2, 2) * (1 - d / sep);
      }
    }

    speed[i] += (target - speed[i]) * Math.min(1, h * (state[i] === REST ? 3 : 1.5));
    const maxTurn = state[i] === PLAY ? 4 : 2.2;
    heading[i] += clamp(turn, -maxTurn, maxTurn) * h * Math.min(1, speed[i] / 2);
    jx[o] = clamp(x + Math.cos(heading[i]) * speed[i] * h, 0.5, cols - 0.5);
    jy[o] = clamp(y + Math.sin(heading[i]) * speed[i] * h, 0.5, rows - 0.5);

    const lying = state[i] === REST && speed[i] < 1 ? 1 : 0;
    rest[i] += (lying - rest[i]) * Math.min(1, h * 1.5);
    phase[i] += (h * TAU * speed[i]) / (0.5 * L); // one stride per half dog length
    wag[i] += h * (2.5 + speed[i] * 0.25);
  };

  const tick = (h: number) => {
    time += h;
    if (rand() < config.playChance * h) startPlay();
    for (let i = 0; i < n; i++) updateDog(i, h);
    for (let i = 0; i < n; i++) buildSpine(i);
    // Hard no-overlap: any two joints of different dogs must keep a distance of about 1.2 body
    // widths (a little less for tail joints). Whole dogs are translated, so segment lengths hold.
    const body = 0.28 * L;
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          for (let a = 0; a < 5; a++) {
            for (let b = 0; b < 5; b++) {
              const min = (a <= 2 && b <= 2 ? 1.2 : 0.8) * body;
              const dx = jx[i * 5 + a] - jx[j * 5 + b];
              const dy = jy[i * 5 + a] - jy[j * 5 + b];
              const d = Math.hypot(dx, dy);
              if (d >= min) continue;
              const push = d > 1e-4 ? ((min - d) / d) * 0.5 : 0.5;
              const px = d > 1e-4 ? dx * push : push;
              const py = d > 1e-4 ? dy * push : 0;
              for (let k = 0; k < 5; k++) {
                jx[i * 5 + k] += px;
                jy[i * 5 + k] += py;
                jx[j * 5 + k] -= px;
                jy[j * 5 + k] -= py;
              }
            }
          }
        }
      }
    }
    // keep every joint on the canvas by shifting the whole dog back
    for (let i = 0; i < n; i++) {
      let sx = 0;
      let sy = 0;
      for (let k = 0; k < 5; k++) {
        const x = jx[i * 5 + k];
        const y = jy[i * 5 + k];
        if (x < 0.5) sx = Math.max(sx, 0.5 - x);
        else if (x > cols - 0.5) sx = Math.min(sx, cols - 0.5 - x);
        if (y < 0.5) sy = Math.max(sy, 0.5 - y);
        else if (y > rows - 0.5) sy = Math.min(sy, rows - 0.5 - y);
      }
      if (sx !== 0 || sy !== 0) {
        for (let k = 0; k < 5; k++) {
          jx[i * 5 + k] += sx;
          jy[i * 5 + k] += sy;
        }
      }
      writeData(i);
    }
  };

  const sim: DogSim = {
    data,
    count: n,
    length: L,
    resize(c, r) {
      cols = Math.max(1, c);
      rows = Math.max(1, r);
      // dogs must stay a sensible fraction of a narrow (portrait) canvas
      L = Math.min(config.dogLength, Math.max(8, cols * 0.4));
      cruise = 0.45 * L;
      playSpeed = 2 * cruise;
      sim.length = L;
      if (!placed) {
        place();
        for (let i = 0; i < n; i++) {
          buildSpine(i);
          writeData(i);
        }
      }
    },
    step(dt) {
      acc += Math.min(dt, MAX_FRAME);
      while (acc >= TICK) {
        tick(TICK);
        acc -= TICK;
      }
    },
  };
  return sim;
}
