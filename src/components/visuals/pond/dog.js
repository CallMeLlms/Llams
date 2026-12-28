// Adapted from koi.js in https://github.com/stqfdyr/ascii-pond (MIT, Copyright (c) 2026 stqfdyr); see ./LICENSE.
// Top-down ASCII dogs that chase a thrown ball: the koi's spine, steering and tile rasterizer,
// with a trot gait, ears and a wagging tail in place of fins. Species modules for the pond engine
// (see `species` in pond.js): `dog()` and `ball()`. Needs these palette keys (see PondBackground):
// dogFur, dogPale, dogMuted, dogCobalt, dogDeep.
import { TAU, clamp, rand, smoothstep, angleDiff, mix, shade, packRgb, hash3, valueNoise, repel } from "./util.js";

// ─── constants ──────────────────────────────────────────────────────────────
const TILE_GLYPHS = "t%SX8@#";              // dense in shadow, sparse in light
const SUBSAMPLES = [0.25, 0.25, 0.75, 0.25, 0.25, 0.75, 0.75, 0.75];
const NODES = 14;                            // spine samples, snout first, rump last
const NECK = 4;                              // the head and neck yaw about this node
const MAX_BEND = 0.16;                       // most one joint may bend (radians): enough to curve through a turn, too little to fold
const SIZES = [1, 0.75, 1.35, 0.9];          // each dog its own size, x the base length
const PARTS = 8;                             // ear, ear, 4 legs, 2 tail joints: capsules (x1 y1 x2 y2 r1 r2 flag)
const PROBES = [0, 5, 10];                    // spine nodes tested for dog-on-dog contact
const GRAVITY = 1400, BOUNCE = 0.55, ROLL_DRAG = 2.4, LIFT = 0.6;  // ball: px/s², restitution, 1/s, screen px per px of height
const SIDES = [-1, 1, -1, 1];                // legs: front left, front right, back left, back right
const ROOTS = [0.38, 0.38, 0.8, 0.8];        // where on the body (0 snout .. 1 rump) each leg is rooted
const TROT = [0, 0.5, 0.5, 0];               // footfall offsets (fraction of a cycle): diagonal pairs together
const lerp = (a, b, t) => a + (b - a) * t;
const frac = (x) => x - Math.floor(x);
const F_BODY = 1, F_EAR = 2, F_LEG = 3, F_TAIL = 4, F_EYE = 5, F_NOSE = 6;

/** Coat = a fur colour, an optional mark colour, and the ears' colour (palette keys). */
const COATS = [
  { kind: "solid", fur: "dogFur", mark: null, ear: "dogMuted" },
  { kind: "spotted", fur: "dogPale", mark: "dogCobalt", ear: "dogCobalt" },
  { kind: "patched", fur: "dogFur", mark: "dogDeep", ear: "dogDeep" },
  { kind: "patched", fur: "dogPale", mark: "dogMuted", ear: "dogMuted" },
];

/**
 * What a dog can be up to. A mood with a `weight` is picked at random when the last one ends;
 * the rest are only ever started by the ball.
 *   secs  how long     speed  × cruise     radius  turning circle × length     roam  how far its wander swings it
 */
const MOODS = {
  wander: { weight: () => 3, secs: [5, 12], speed: [0.6, 1], radius: 0.6, roam: 0.6 },
  sniff: { weight: () => 2, secs: [3, 7], speed: [0.12, 0.3], radius: 0.4, roam: 0.9 },   // slow, nose weaving
  rest: { weight: (e) => 1.6 / e, secs: [6, 14], speed: [0, 0] },                        // lies down
  chase: { secs: [60, 60], speed: [1.9, 2.4], radius: 0.45 },                             // after the ball
  carry: { secs: [4, 8], speed: [0.9, 1.2], radius: 0.45, roam: 0.35 },                   // has the ball, trots about, then drops it
  follow: { secs: [60, 60], speed: [1, 1.3], radius: 0.45 },                              // trails the carrier
};
/** How worked up each mood is: drives the tail's wag. */
const EXCITE = { wander: 0.3, sniff: 0.2, rest: 0.05, chase: 0.85, carry: 1, follow: 0.6 };

// ─── outline: everything as a fraction of body length (snout 0 → rump 1) ────
// Rounded head with a short snout, a pinched neck, wide chest, narrower waist, round hips.
const KNOTS = [[0, 0.06], [0.07, 0.075], [0.13, 0.11], [0.21, 0.12], [0.27, 0.1], [0.36, 0.19], [0.5, 0.2], [0.62, 0.15], [0.8, 0.17], [0.94, 0.15], [1, 0.05]];
function halfWidth(s) {
  let i = 1;
  while (i < KNOTS.length - 1 && s > KNOTS[i][0]) i++;
  const [s0, w0] = KNOTS[i - 1], [s1, w1] = KNOTS[i];
  return w0 + (w1 - w0) * smoothstep(s0, s1, s);
}

/**
 * Classify a point in body coordinates, all fractions of length: `s` along the spine, `a` distance
 * from it, `ahead` before the snout, `past` beyond the rump (both end in round caps). Writes into
 * `out` and returns whether the point is on the body.
 */
function classify(s, a, ahead, past, out, bulge) {
  out.flag = 0;
  out.across = 1;
  if (ahead > 0 || past > 0) {
    const w = halfWidth(ahead > 0 ? 0 : 1) * bulge, d = Math.hypot(ahead || past, a);
    if (d > w) return false;
    out.across = d / w;
    out.flag = ahead > 0 ? F_NOSE : F_BODY;
    return true;
  }
  const w = halfWidth(s) * bulge;
  if (a > w) return false;
  const across = a / w;
  out.across = across;
  out.flag = s < 0.035 && across < 0.8 ? F_NOSE
    : s > 0.105 && s < 0.14 && across > 0.5 && across < 0.85 ? F_EYE : F_BODY;
  return true;
}

// ─── markings ───────────────────────────────────────────────────────────────
/** A marking in body space: centred at (s, v) along/across the spine, as fractions of length. */
const inPatch = (m, s, vn, wobble) => ((s - m.s) / m.rs) ** 2 + ((vn - m.v) / m.rv) ** 2 < 1 + wobble;

/** Each dog's marks are fixed by its id: spotted gets a scatter of spots, patched a saddle and a patch round one eye. */
function makeMarks(k) {
  const r = (j) => hash3(k.id, j, 41);
  const marks = [];
  if (k.coat.kind === "spotted") {
    for (let j = 0; j < 7; j++) marks.push({ s: 0.28 + r(j) * 0.67, v: (r(10 + j) - 0.5) * 0.28, rs: 0.04 + r(20 + j) * 0.025, rv: 0.05 + r(30 + j) * 0.03 });
  } else if (k.coat.kind === "patched") {
    marks.push({ s: 0.6, v: (r(0) - 0.5) * 0.06, rs: 0.17, rv: 0.13 });
    marks.push({ s: 0.14, v: (r(1) < 0.5 ? -1 : 1) * 0.045, rs: 0.065, rv: 0.07 });
  }
  return marks;
}

/** Coat colour for a body point. */
function skin(P, k, s, v) {
  const c = k.coat;
  if (c.kind === "solid") return P[c.fur];
  const vn = v / k.length;
  // Ragged edges, so marks read as painted rather than ellipses.
  const wobble = (valueNoise(s * 14 + k.id, vn * 30, k.id + 3) - 0.5) * 0.6;
  for (const m of k.marks) if (inPatch(m, s, vn, wobble)) return P[c.mark];
  return P[c.fur];
}

// ─── life ───────────────────────────────────────────────────────────────────
const ballOf = (pond) => pond.creatures.find((c) => c.isBall);

function spawn(pond, species, i) {
  const W = pond.width, H = pond.height;
  // rand(0.5, 0.70);
  const size = SIZES[i % SIZES.length] * 0.68 
  const length = clamp(Math.min(W, H) * 0.44, 260, 400) * size;
  const seg = length / (NODES - 1);
  const x = rand(W * 0.1, W * 0.9), y = rand(H * 0.1, H * 0.9), heading = rand(0, TAU);
  const nodes = new Float32Array(NODES * 2);
  for (let n = 0; n < NODES; n++) {
    nodes[n * 2] = x - Math.cos(heading) * seg * n;
    nodes[n * 2 + 1] = y - Math.sin(heading) * seg * n;
  }
  const k = {
    species, id: pond.nextId++, length, size, nodes, heading,
    coat: COATS[i % COATS.length], marks: [],
    speed: 0, gait: rand(0, TAU), wag: rand(0, TAU), turn: 0, turnRate: 0, look: 0, wander: 0,
    energy: rand(0.7, 1.3), excite: 0.3, lie: 0,
    mood: "wander", moodUntil: rand(2, 8), vMood: 1, follow: null, slot: 0,
    goalX: 0, goalY: 0, goalAt: 0, reactAt: 0,
    depth: rand(0.75, 1),
    spine: new Float32Array(NODES * 2), arc: new Float32Array(NODES), arcTotal: 1,
    parts: new Float32Array(PARTS * 7),
    // Locomotion (see gait()): low-passed speed, trot/gallop blend, moving blend, which foreleg leads,
    // the chest/hip see-saw and its delayed copies, spine stretch, airborne.
    gs: 0, gal: 0, mv: 0, lead: Math.random() < 0.5 ? 1 : -1, reach: 0, hc: 0, hh: 0, hcl: 0, hhl1: 0, hhl2: 0, es: 0, air: 0,
    legs: [0, 1, 2, 3].map(() => ({ stance: false, u: 0, px: 0, py: 0, w: 0 })),
  };
  k.marks = makeMarks(k);
  pond.creatures.push(k);
}

/** The window settled at a new size: pull any dog now off-screen back in. */
function grow(pond, species) {
  for (const k of pond.creatures) {
    if (k.species !== species) continue;
    const sx = clamp(k.nodes[0], 0, pond.width) - k.nodes[0], sy = clamp(k.nodes[1], 0, pond.height) - k.nodes[1];
    for (let n = 0; n < NODES; n++) { k.nodes[n * 2] += sx; k.nodes[n * 2 + 1] += sy; }
  }
}

/** A weighted draw over the idle moods, leaning on the dog's energy; never the one it is in. */
function pickMood(k) {
  const weight = (name) => (name === k.mood ? 0 : MOODS[name].weight?.(k.energy) ?? 0);
  let r = Math.random() * Object.keys(MOODS).reduce((sum, name) => sum + weight(name), 0);
  for (const name in MOODS) if (name !== k.mood && (r -= weight(name)) <= 0) return name;
  return "wander";
}

function setMood(pond, k, name, to = null) {
  const { secs, speed } = MOODS[name];
  k.mood = name;
  k.moodUntil = pond.time + rand(...secs);
  k.vMood = rand(...speed);
  k.goalAt = 0;
  k.follow = to;
}

// ─── sleep (the preloader's night) ──────────────────────────────────────────
// `k.sleep`: undefined until put down, true asleep, false woken. Call sleepAll every night frame so
// dogs seeded later lie down too; woken ones are left alone.

/** Every dog not yet put down lies down where it is, at once, and stays down. */
export function sleepAll(pond) {
  for (const k of pond.creatures) {
    if (k.isBall || k.sleep !== undefined) continue;
    Object.assign(k, { mood: "rest", moodUntil: pond.time + 1e6, vMood: 0, goalAt: 0, follow: null, speed: 0, lie: 1, sleep: true });
  }
}

/** `k` gets up and sniffs about, with a ripple where it lay. */
export function wakeDog(pond, k) {
  setMood(pond, k, "sniff");
  k.sleep = false;
  pond.ripples.push({ x: k.nodes[0], y: k.nodes[1], born: pond.time, strength: 0.22 });
}

/** Wakes one sleeping dog at random, if any. */
export function wakeAny(pond) {
  const asleep = pond.creatures.filter((k) => k.sleep);
  if (asleep.length) wakeDog(pond, asleep[(Math.random() * asleep.length) | 0]);
}

/** A tap at (x, y): a ripple, and the nearest sleeping dog within `maxDist` wakes. */
export function wakeNearest(pond, x, y, maxDist) {
  pond.ripples.push({ x, y, born: pond.time, strength: 0.35 });
  let best = null, bestD = maxDist;
  for (const k of pond.creatures) {
    if (!k.sleep) continue;
    const d = Math.hypot(k.nodes[0] - x, k.nodes[1] - y);
    if (d < bestD) { bestD = d; best = k; }
  }
  if (best) wakeDog(pond, best);
}

const cycle = (k) => frac(k.gait / TAU);
/** Spine stretch at `u` (0 rump .. 1 snout): the extension/gather wave runs from the hips to the chest, lagging a little. */
const stretch = (k, u) => k.length * 0.06 * k.es * u * Math.sin(TAU * (cycle(k) - 0.12) - 0.6 * u);
/** How far a point of the body (by s) is raised toward the camera: chest and hips rock out of phase, the head stays out of it. */
const rise = (k, s) => k.hc * smoothstep(0.12, 0.3, s) * (1 - smoothstep(0.4, 0.6, s)) + k.hh * smoothstep(0.55, 0.85, s);

/** Where the mouth is: the head and neck yaw toward where the dog is looking, ahead of the body. */
function snout(k, o) {
  const nodes = k.nodes, cx = nodes[NECK * 2], cy = nodes[NECK * 2 + 1], c = Math.cos(k.look), s = Math.sin(k.look);
  const dx = nodes[0] - cx, dy = nodes[1] - cy, a = k.heading + k.look, r = k.length * 0.05;
  o.x = cx + dx * c - dy * s + Math.cos(a) * r;
  o.y = cy + dx * s + dy * c + Math.sin(a) * r;
  const e = stretch(k, 1);
  o.x += Math.cos(k.heading) * e;
  o.y += Math.sin(k.heading) * e;
  return o;
}
const mouth = { x: 0, y: 0 };

/** The carrier lets the ball go at its mouth with a small hop; it rolls to a stop and nobody cares until it is thrown again. */
function drop(pond, k, ball) {
  if (ball?.carriedBy === k) {
    ball.carriedBy = null;
    snout(k, ball);
    ball.vx = Math.cos(k.heading) * 50;
    ball.vy = Math.sin(k.heading) * 50;
    ball.vz = 140;
  }
  setMood(pond, k, pickMood(k));
}

/** `k` got the ball: it trots off with it, and everyone still after it falls in behind. */
function grab(pond, k, ball) {
  ball.carriedBy = k;
  ball.chaseable = false;
  setMood(pond, k, "carry");
  let slot = 0;
  for (const o of pond.creatures) if (o !== k && o.species === k.species && o.mood === "chase") { setMood(pond, o, "follow", k); o.slot = slot++; }
}

/** Where the current mood draws the dog, if anywhere. */
function moodGoal(pond, k, ball) {
  const time = pond.time, L = k.length, hx = k.nodes[0], hy = k.nodes[1];
  if (k.mood === "chase") {
    if (!ball?.chaseable || ball.carriedBy) { setMood(pond, k, pickMood(k)); return null; }
    // Aims where the ball will be by the time it gets there, not where it is.
    const lead = clamp(Math.hypot(ball.x - hx, ball.y - hy) / (k.speed + 80), 0, 0.6);
    return { x: ball.x + ball.vx * lead, y: ball.y + ball.vy * lead };
  }
  if (k.mood === "carry") {
    if (ball?.carriedBy !== k) { setMood(pond, k, pickMood(k)); return null; }  // thrown again out of its mouth
    if (time > k.goalAt) {
      k.goalX = rand(pond.width * 0.1, pond.width * 0.9);
      k.goalY = rand(pond.height * 0.1, pond.height * 0.9);
      k.goalAt = time + rand(2, 4);
    }
    return { x: k.goalX, y: k.goalY };
  }
  if (k.mood === "follow") {
    const o = k.follow;
    if (!pond.creatures.includes(o) || o.mood !== "carry") { setMood(pond, k, pickMood(k)); return null; }
    // A spot behind and beside the carrier's rump, each follower its own.
    const c = Math.cos(o.heading), s = Math.sin(o.heading), t = (NODES - 1) * 2;
    const back = (L + o.length) * 0.5 * (1 + 0.6 * (k.slot >> 1)), side = (k.slot % 2 ? 1 : -1) * (L + o.length) * 0.25;
    return { x: o.nodes[t] - c * back - s * side, y: o.nodes[t + 1] - s * back + c * side };
  }
  if (k.mood === "sniff") {
    if (time > k.goalAt) {
      const a = k.heading + rand(-1.2, 1.2), r = L * rand(0.4, 0.9);
      k.goalX = hx + Math.cos(a) * r;
      k.goalY = hy + Math.sin(a) * r;
      k.goalAt = time + rand(1.5, 3);
    }
    return { x: k.goalX, y: k.goalY };
  }
  return null;
}

/** Scratch: steering push from content, the last spine projection. */
const PUSH = { x: 0, y: 0 };
const hit = { flag: 0, across: 1, s: 0, v: 0, dist: 0, tx: 1, ty: 0, seg: 0, inside: false };

function step(pond, k, dt) {
  const W = pond.width, H = pond.height, time = pond.time;
  const L = k.length, nodes = k.nodes, hx = nodes[0], hy = nodes[1];
  const cruise = 40 + L * 0.22, ball = ballOf(pond);

  // The ball is in play and this dog has noticed: after it. Otherwise moods run out and change.
  if (ball?.chaseable && !ball.carriedBy && time >= k.reactAt && k.mood !== "chase" && k.mood !== "carry") setMood(pond, k, "chase");
  else if (time > k.moodUntil) {
    if (k.mood === "carry") drop(pond, k, ball);
    else setMood(pond, k, pickMood(k));
  }
  const goal = moodGoal(pond, k, ball);
  const chasing = k.mood === "chase", mood = MOODS[k.mood];

  // A random walk: its step scales with √dt, so the wander is the same at any STEP.
  k.wander = clamp(k.wander + (Math.random() - 0.5) * 2.4 * Math.sqrt(dt / 60), -0.9, 0.9);
  const roam = mood.roam ?? 0.6;
  let dx = Math.cos(k.heading) + Math.cos(k.heading + k.wander) * roam;
  let dy = Math.sin(k.heading) + Math.sin(k.heading + k.wander) * roam;

  let goalD = 0, closing = 0;
  if (goal) {
    const tx = goal.x - hx, ty = goal.y - hy;
    goalD = Math.hypot(tx, ty) || 1;
    // Trailing the carrier, the pull fades as it arrives, or it would jitter on the spot.
    const pull = (chasing ? 4 : 1.3) * (k.mood === "follow" ? clamp(goalD / (L * 0.3), 0, 1) : 1);
    dx += (tx / goalD) * pull;
    dy += (ty / goalD) * pull;
    closing = clamp(1 - goalD / L, 0, 1);
  }

  // Body against body: push away along the deepest overlap only, so the single worst contact wins.
  for (const o of pond.creatures) {
    if (o === k || o.species !== k.species) continue;
    let worst = 0, nx = 0, ny = 0;
    for (const i of PROBES) {
      for (const j of PROBES) {
        const ox = nodes[i * 2] - o.nodes[j * 2], oy = nodes[i * 2 + 1] - o.nodes[j * 2 + 1];
        const d = Math.hypot(ox, oy) || 1e-3, pen = 1 - d / ((L + o.length) * 0.3);
        if (pen > worst) { worst = pen; nx = ox / d; ny = oy / d; }
      }
    }
    dx += nx * worst * 3;
    dy += ny * worst * 3;
  }

  // Walls: look ahead and turn along them in good time; past the edge it always heads back in.
  const look = L * (chasing ? 0.3 : 0.6);
  const ax = hx + Math.cos(k.heading) * look, ay = hy + Math.sin(k.heading) * look;
  const ex = Math.max(0, -ax) - Math.max(0, ax - W), ey = Math.max(0, -ay) - Math.max(0, ay - H);
  const wall = clamp(Math.hypot(ex, ey) / (L * 0.6), 0, 1);
  if (wall > 0) {
    const d = Math.hypot(ex, ey), nx = ex / d, ny = ey / d;
    const side = Math.sign(-ny * Math.cos(k.heading) + nx * Math.sin(k.heading) || k.wander) || 1;
    dx += (nx - ny * side * 0.6) * wall * 3;
    dy += (ny + nx * side * 0.6) * wall * 3;
  }
  const over = Math.max(-hx, hx - W, -hy, hy - H);
  if (over > 0) {
    const w = clamp(over / (L * 0.3), 0, 1) * 3.5;
    const toX = W / 2 - hx, toY = H / 2 - hy, d = Math.hypot(toX, toY) || 1;
    dx += (toX / d) * w;
    dy += (toY / d) * w;
  }
  // Drift around page content rather than over it; the ball can still lure a dog across.
  repel(pond.avoid, hx, hy, L * 0.4, PUSH);
  const yieldTo = (chasing ? 0.5 : 1.8) * (over > 0 ? 0 : 1 - wall);
  dx += PUSH.x * yieldTo;
  dy += PUSH.y * yieldTo;

  // Turning: the rate chases one proportional to how far off course it is, but can only change at a
  // limited angular acceleration, so the heading never snaps. Wider arcs at speed; a dog can pivot
  // slowly on the spot, and a chasing one turns harder.
  const desired = Math.atan2(dy, dx);
  const radius = (mood.radius ?? 0.6) * (1 + 0.5 * clamp(k.speed / (cruise * 2.4), 0, 1));
  const maxRate = k.mood === "rest" ? 0 : Math.min(chasing ? 5 : 2.4, Math.max(k.speed / (radius * L), 1));
  const err = angleDiff(k.heading, desired);
  const wantRate = maxRate * clamp(err / (chasing ? 0.4 : 0.8), -1, 1);
  const accel = (chasing ? 24 : 8) * dt;
  k.turnRate += clamp(wantRate - k.turnRate, -accel, accel);
  const turned = clamp(k.turnRate * dt, -Math.abs(err), Math.abs(err));
  k.heading += turned;
  k.turn += (turned / dt - k.turn) * Math.min(1, dt * 3);
  // The head leads: it yaws toward where the dog wants to go before the body has come round.
  k.look += ((k.mood === "rest" ? 0 : clamp(err * 0.5, -0.45, 0.45)) - k.look) * Math.min(1, dt * 6);

  // Speed: eases to what the mood wants. It brakes in tight turns, and chasing it brakes until it can
  // turn in on the ball: the circle through the dog's heading and the ball has radius d / (2 sin err),
  // and it can only turn that tight at speed <= maxRate x radius. Without that it would orbit the ball.
  const aligned = 1 - smoothstep(0.2, 0.7, Math.abs(err));
  let target = cruise * k.vMood * (1 - (0.3 + (chasing ? 0.6 * closing : 0)) * (1 - aligned));
  if (chasing) {
    const sin = Math.abs(err) > Math.PI / 2 ? 1 : Math.max(Math.abs(Math.sin(err)), 0.15);
    target = Math.min(target, Math.max((maxRate * goalD) / (2 * sin), cruise * 0.25));
  } else if (k.mood === "follow") target *= goalD < L * 0.25 ? 0 : clamp(goalD / (L * 0.9), 0, 1.5);
  if (k.mood !== "rest") target = Math.max(target, cruise * (over > 0 ? 1.2 : 0.8 * wall));  // a slow dog can't turn away from a wall
  k.speed = Math.max(0, k.speed + (target - k.speed) * Math.min(1, dt * (target > k.speed ? 3 : 6)));

  nodes[0] += Math.cos(k.heading) * k.speed * dt;
  nodes[1] += Math.sin(k.heading) * k.speed * dt;
  // Follow-the-leader: each node trails the one ahead, bending no more than MAX_BEND.
  const seg = L / (NODES - 1);
  let prevAngle = k.heading + Math.PI;
  for (let n = 1; n < NODES; n++) {
    const px = nodes[(n - 1) * 2], py = nodes[(n - 1) * 2 + 1];
    let angle = Math.atan2(nodes[n * 2 + 1] - py, nodes[n * 2] - px);
    angle = prevAngle + clamp(angleDiff(prevAngle, angle), -MAX_BEND, MAX_BEND);
    nodes[n * 2] = px + Math.cos(angle) * seg;
    nodes[n * 2 + 1] = py + Math.sin(angle) * seg;
    prevAngle = angle;
  }

  // The tail wags faster when worked up; the legs follow the distance run (gait()), so small dogs take quicker, shorter steps.
  k.excite += (EXCITE[k.mood] - k.excite) * Math.min(1, dt * 2);
  k.wag += dt * (3 + 11 * k.excite);
  k.lie += ((k.mood === "rest" && k.speed < 4 ? 1 : 0) - k.lie) * Math.min(1, dt * 2.5);
  gait(k, dt, cruise);

  // Jaws on the ball: close enough, and low enough to snatch.
  if (chasing && ball.z < L * 0.35) {
    snout(k, mouth);
    if (Math.hypot(ball.x - mouth.x, ball.y - mouth.y) < L * 0.16 + 8) grab(pond, k, ball);
  }
}

/**
 * Locomotion. Phase advances with distance run, so the feet keep up with the ground. Two gaits,
 * blended by (low-passed) speed: a trot, and a transverse gallop (trail hind, lead hind, trail fore,
 * lead fore, a few % of a cycle apart, then a suspension with no paw down). A paw is planted at
 * touchdown, one reach ahead of its root, and held there in world space until toe-off.
 * The chest and hips rock out of phase (chest drops as the forepaws land), the spine gathers and
 * stretches, and the delayed copies of those drive the ears and tail.
 */
function gait(k, dt, cruise) {
  const L = k.length, e = (rate) => Math.min(1, dt * rate);
  k.gs += (k.speed - k.gs) * e(8);
  k.mv = smoothstep(4, 30, k.gs) * (1 - k.lie);
  k.gal += (smoothstep(1.1 * cruise, 1.7 * cruise, k.gs) - k.gal) * e(3);
  // Off the gallop, the lead foreleg is free to follow a sharp turn (the inside one leads).
  if (k.gal < 0.15 && Math.abs(k.turn) > 0.8) k.lead = Math.sign(k.turn);
  const D = L * lerp(0.45, 0.95, k.gal), duty = lerp(0.55, 0.28, k.gal);
  k.reach = (D * duty) / 2;
  k.gait += (TAU * k.speed * dt) / D;
  const cyc = cycle(k);

  let down = 0;
  for (let j = 0; j < 4; j++) {
    const side = SIDES[j], hind = j > 1, leg = k.legs[j];
    const gallop = hind ? (side === k.lead ? 0.05 : 0) : side === k.lead ? 0.47 : 0.42;
    const p = frac(cyc - lerp(TROT[j], gallop, k.gal));
    const stance = p < duty;
    if (stance && !leg.stance) {
      const o = along(k.nodes, ROOTS[j], pt), hw = halfWidth(ROOTS[j]) * L * 0.8, reach = L * 0.06 * splay(k, side);
      const lx = -o.fy * side, ly = o.fx * side;
      leg.px = o.x + lx * (hw + reach) + o.fx * k.reach;
      leg.py = o.y + ly * (hw + reach) + o.fy * k.reach;
    }
    leg.stance = stance;
    leg.u = stance ? 0 : (p - duty) / (1 - duty);
    leg.w += ((stance ? 1 : 0) - leg.w) * e(30);
    if (stance) down++;
  }
  // The see-saw: chest lowest as the forepaws land (cycle .45), hips lowest as the hind ones do.
  const amp = k.mv * (0.25 + 0.75 * k.gal), c = Math.cos(TAU * (cyc - 0.45));
  k.hc += (-c * amp - k.hc) * e(25);
  k.hh += (c * amp - k.hh) * e(25);
  k.es += (k.mv * (0.3 + 0.7 * k.gal) - k.es) * e(10);
  k.air += ((down === 0 ? 1 : 0) - k.air) * e(30);
  // Ears and tail repeat it a few frames late, each joint of the tail later still.
  k.hcl += (k.hc - k.hcl) * e(40);
  k.hhl1 += (k.hh - k.hhl1) * e(40);
  k.hhl2 += (k.hhl1 - k.hhl2) * e(30);
}

/** Outer legs splay in a turn. */
const splay = (k, side) => 1 - 0.35 * side * clamp(k.turn * 0.5, -1, 1);

// ─── drawing ────────────────────────────────────────────────────────────────
/** Nearest point on the render spine over segments `from`..`to`, classified against the body outline into `hit`. */
function project(k, px, py, from = 0, to = NODES - 2) {
  const spine = k.spine;
  let best = Infinity, seg = from, u = 0, raw = 0, sx = 1, sy = 0;
  for (let n = from; n <= to; n++) {
    const ax = spine[n * 2], ay = spine[n * 2 + 1];
    const dx = spine[(n + 1) * 2] - ax, dy = spine[(n + 1) * 2 + 1] - ay;
    const len2 = dx * dx + dy * dy || 1;
    const r = ((px - ax) * dx + (py - ay) * dy) / len2;
    const c = clamp(r, 0, 1);
    const qx = px - ax - dx * c, qy = py - ay - dy * c;
    const d2 = qx * qx + qy * qy;
    if (d2 < best) { best = d2; seg = n; u = c; raw = r; sx = dx; sy = dy; }
  }
  const len = Math.hypot(sx, sy) || 1;
  const dist = Math.sqrt(best);
  const L = k.length;
  const sign = sx * (py - spine[seg * 2 + 1]) - sy * (px - spine[seg * 2]) >= 0 ? 1 : -1;
  const past = seg === NODES - 2 && raw > 1 ? (raw - 1) * len : 0;
  const ahead = seg === 0 && raw < 0 ? -raw * len : 0;

  hit.s = (k.arc[seg] + u * len) / k.arcTotal;
  hit.dist = dist;
  hit.v = dist * sign;
  hit.tx = sx / len;
  hit.ty = sy / len;
  hit.seg = seg;
  hit.inside = classify(hit.s, dist / L, ahead / L, past / L, hit, 1 + 0.09 * rise(k, hit.s));
  return hit.inside;
}

/** Is (px, py) inside capsule `i` of the dog's parts? Writes the flag and how far out from its axis. */
function inPart(parts, i, px, py) {
  const o = i * 7, x1 = parts[o], y1 = parts[o + 1], dx = parts[o + 2] - x1, dy = parts[o + 3] - y1;
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  const r = parts[o + 4] + (parts[o + 5] - parts[o + 4]) * t;
  const d = Math.hypot(px - x1 - dx * t, py - y1 - dy * t);
  if (d > r) return false;
  hit.flag = parts[o + 6];
  hit.across = d / r;
  return true;
}

/** Body first, then ears over it; legs and tail only show where the body isn't. */
function sample(k, px, py, from, to) {
  const inBody = project(k, px, py, from, to);
  for (let i = 0; i < PARTS; i++) {
    if (inBody && i >= 2) break;
    if (inPart(k.parts, i, px, py)) return (hit.inside = true);
  }
  return inBody;
}

const pt = { x: 0, y: 0, fx: 1, fy: 0 };
/** Position and forward direction (toward the snout) at fraction `s` along the spine. */
function along(sp, s, o) {
  const f = clamp(s, 0, 1) * (NODES - 1), n = Math.min(NODES - 2, f | 0), u = f - n;
  const x0 = sp[n * 2], y0 = sp[n * 2 + 1], x1 = sp[n * 2 + 2], y1 = sp[n * 2 + 3];
  const d = Math.hypot(x0 - x1, y0 - y1) || 1;
  o.x = x0 + (x1 - x0) * u; o.y = y0 + (y1 - y0) * u;
  o.fx = (x0 - x1) / d; o.fy = (y0 - y1) / d;
  return o;
}

function setPart(parts, i, x1, y1, x2, y2, r1, r2, flag) {
  const o = i * 7;
  parts[o] = x1; parts[o + 1] = y1; parts[o + 2] = x2; parts[o + 3] = y2;
  parts[o + 4] = r1; parts[o + 5] = r2; parts[o + 6] = flag;
}

/** The render spine and the dog's ears, legs and tail for this frame. */
function pose(k, t) {
  const L = k.length, nodes = k.nodes, spine = k.spine, arc = k.arc, parts = k.parts, lie = k.lie, mv = k.mv, cyc = cycle(k);
  spine.set(nodes);
  // Gather and stretch: each node slides along the spine, more toward the head, the wave lagging from hips to chest.
  for (let n = 0; n < NODES; n++) {
    const a = Math.max(0, n - 1), b = Math.min(NODES - 1, n + 1);
    const tx = nodes[a * 2] - nodes[b * 2], ty = nodes[a * 2 + 1] - nodes[b * 2 + 1], tl = Math.hypot(tx, ty) || 1;
    const e = stretch(k, 1 - n / (NODES - 1)) / tl;
    spine[n * 2] += tx * e;
    spine[n * 2 + 1] += ty * e;
  }
  // Head and neck yaw about the NECK node, most at the snout; at a run the head traces a small figure
  // eight (sideways once a stride, forward twice) so it stays level and steady against the chest's rock.
  const cx = spine[NECK * 2], cy = spine[NECK * 2 + 1], run = mv * k.gal;
  for (let n = 0; n < NECK; n++) {
    const w = 1 - n / NECK, a = k.look * w, c = Math.cos(a), s = Math.sin(a), dx = spine[n * 2] - cx, dy = spine[n * 2 + 1] - cy;
    const side = L * 0.012 * run * w * Math.sin(TAU * cyc), fwd = L * 0.008 * run * w * Math.sin(2 * TAU * cyc);
    spine[n * 2] = cx + dx * c - dy * s - Math.sin(k.heading) * side + Math.cos(k.heading) * fwd;
    spine[n * 2 + 1] = cy + dx * s + dy * c + Math.cos(k.heading) * side + Math.sin(k.heading) * fwd;
  }
  // Sniffing: the nose weaves from side to side.
  if (k.mood === "sniff") {
    for (let n = 0; n < NECK; n++) {
      const off = L * 0.03 * (1 - n / NECK) * Math.sin(t * 8 + k.id);
      spine[n * 2] -= Math.sin(k.heading) * off;
      spine[n * 2 + 1] += Math.cos(k.heading) * off;
    }
  }
  arc[0] = 0;
  for (let n = 1; n < NODES; n++) arc[n] = arc[n - 1] + Math.hypot(spine[n * 2] - spine[(n - 1) * 2], spine[n * 2 + 1] - spine[(n - 1) * 2 + 1]);
  k.arcTotal = arc[NODES - 1] || 1;

  // Ears hang from the head and blow back when it runs; they swing out on the outside of a turn and
  // flap with the chest's rock, a few frames late.
  let o = along(spine, 0.17, pt);
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1, lx = -o.fy * side, ly = o.fx * side;
    const rx = o.x + lx * L * 0.085, ry = o.y + ly * L * 0.085;
    const out = L * Math.max(0.02, 0.06 * (1 + 0.3 * lie) - 0.03 * side * clamp(k.turn, -2, 2) + 0.025 * k.hcl), back = L * (0.05 + 0.04 * mv);
    setPart(parts, i, rx, ry, rx + lx * out - o.fx * back, ry + ly * out - o.fy * back, L * 0.05, L * 0.04, F_EAR);
  }
  // Legs. Planted ones end at their world-space footprint (set at touchdown); swinging ones snap back
  // and up, then reach forward smoothly to where they will land, tucking toward the centreline on the
  // way (height isn't visible from above). Standing, they sit at neutral; lying down they tuck in.
  const A = k.reach;
  for (let j = 0; j < 4; j++) {
    const s = ROOTS[j], side = SIDES[j], leg = k.legs[j];
    o = along(spine, s, pt);
    const lx = -o.fy * side, ly = o.fx * side, hw = halfWidth(s) * L * 0.8;
    let rx = o.x + lx * hw, ry = o.y + ly * hw;
    // The shoulder blade rides up and out when the foreleg takes weight.
    if (j < 2) { rx += lx * L * 0.015 * leg.w + o.fx * L * 0.01 * leg.w; ry += ly * L * 0.015 * leg.w + o.fy * L * 0.01 * leg.w; }
    const reach = L * (0.06 - 0.04 * lie) * splay(k, side);
    const nx = rx + lx * reach, ny = ry + ly * reach;
    let gx = leg.px, gy = leg.py, tuck = 0;
    if (!leg.stance) {
      const u = leg.u;
      tuck = Math.sin(Math.PI * u);
      const along1 = -A + 2 * A * (1 - Math.pow(1 - u, 2.2)) - 0.2 * A * Math.sin(Math.PI * Math.min(1, u / 0.25));
      const lat = reach * (1 - 0.6 * tuck);
      gx = rx + o.fx * along1 + lx * lat;
      gy = ry + o.fy * along1 + ly * lat;
    }
    let fx = lerp(nx, gx, mv), fy = lerp(ny, gy, mv);
    const d = Math.hypot(fx - rx, fy - ry), lim = L * 0.3;
    if (d > lim) { fx = rx + ((fx - rx) * lim) / d; fy = ry + ((fy - ry) * lim) / d; }
    const bulge = 1 + 0.1 * rise(k, s);
    setPart(parts, 2 + j, rx, ry, fx, fy, L * 0.06 * bulge, L * (0.05 - 0.012 * lie) * (1 - 0.25 * tuck * mv), F_LEG);
  }
  // A short tail in two joints: each wags a little later than the one before and flicks with the hips' rock.
  o = along(spine, 1, pt);
  const a0 = Math.atan2(-o.fy, -o.fx) + clamp(k.turn, -3, 3) * 0.1, ex = k.excite;
  const a1 = a0 + Math.sin(k.wag - 0.15) * (0.1 + 0.25 * ex) + 0.1 * k.hhl1;
  const a2 = a1 + Math.sin(k.wag - 0.35) * (0.12 + 0.3 * ex) + 0.12 * k.hhl2;
  const tx = o.x + Math.cos(a1) * L * 0.11, ty = o.y + Math.sin(a1) * L * 0.11;
  setPart(parts, 6, o.x, o.y, tx, ty, L * 0.04, L * 0.034, F_TAIL);
  setPart(parts, 7, tx, ty, tx + Math.cos(a2) * L * 0.1, ty + Math.sin(a2) * L * 0.1, L * 0.034, L * 0.026, F_TAIL);
}

function draw(renderer, k, t) {
  const { cellW: cw, cellH: ch, cols, rows, grid, palette: P } = renderer;
  const L = k.length, spine = k.spine, coat = k.coat;
  pose(k, t);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let n = 0; n < NODES; n++) {
    minX = Math.min(minX, spine[n * 2]); maxX = Math.max(maxX, spine[n * 2]);
    minY = Math.min(minY, spine[n * 2 + 1]); maxY = Math.max(maxY, spine[n * 2 + 1]);
  }
  // Nothing (legs, ears, tail) reaches farther than this from the spine.
  const reach = L * 0.36;
  const c0 = Math.max(0, Math.floor((minX - reach) / cw));
  const c1 = Math.min(cols - 1, Math.floor((maxX + reach) / cw));
  const r0 = Math.max(0, Math.floor((minY - reach) / ch));
  const r1 = Math.min(rows - 1, Math.floor((maxY + reach) / ch));
  if (c0 > c1 || r0 > r1) return;

  const diag = Math.hypot(cw, ch);
  const dim = P.alpha * (P.depthFloor + (1 - P.depthFloor) * k.depth);
  const [tileLo, tileHi] = P.tile;
  // The shadow slips away from the body while it is airborne.
  const sh = k.air > 0.5 ? 1 : 0;

  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const x = c * cw, y = r * ch;
      const centerHit = sample(k, x + cw / 2, y + ch / 2, 0, NODES - 2);
      const centerDist = hit.dist, centerSeg = hit.seg;
      if (!centerHit && centerDist > L * 0.34 + diag) {
        // Distance to the spine changes by at most a cell per cell: skip ahead.
        c += Math.max(0, Math.floor((centerDist - L * 0.34 - diag) / cw));
        continue;
      }

      // Sub-samples sit within a cell of the centre, so only the neighbouring segments can be nearest.
      const from = Math.max(0, centerSeg - 2), to = Math.min(NODES - 2, centerSeg + 2);
      let flag = hit.flag, across = hit.across, s = hit.s, v = hit.v, tx = hit.tx, ty = hit.ty;
      let hits = centerHit ? 1 : 0;
      // Points from the cell centre toward the covered side, i.e. across the outline into the dog.
      let gx = 0, gy = 0;
      // Cells well inside the body can't have a sub-sample outside it: full coverage.
      const deepInside = centerHit && flag === F_BODY && s > 0.04 && s < 0.95 && halfWidth(s) * L * 0.9 - centerDist > diag * 0.35;
      if (deepInside) hits = 5;

      for (let q = 0; !deepInside && q < SUBSAMPLES.length; q += 2) {
        if (!sample(k, x + SUBSAMPLES[q] * cw, y + SUBSAMPLES[q + 1] * ch, from, to)) continue;
        gx += (SUBSAMPLES[q] - 0.5) * cw;
        gy += (SUBSAMPLES[q + 1] - 0.5) * ch;
        if (hits === 0) { flag = hit.flag; across = hit.across; s = hit.s; v = hit.v; tx = hit.tx; ty = hit.ty; }
        hits++;
      }
      if (hits === 0) continue;

      const coverage = hits / 5;
      const side = v >= 0 ? 1 : -1;
      const i = r * cols + c;
      // Body-anchored key, so each glyph rides along with the coat instead of boiling.
      const key = (hash3(Math.round((s * L) / cw), Math.round(v / (cw * 0.8)), k.id) * 4294967295) >>> 0;
      // The big parts need every sample; small ones (legs, ears, tail, face) a clear majority.
      const full = hits >= (flag === F_BODY ? 5 : 3);

      let glyph = " ", rgb = P.dogFur, alpha = dim, tile = null, tileAlpha = 0;
      if (flag === F_EYE && full) {
        tile = mix(P.bg, P.dogDeep, 0.85);
        tileAlpha = dim;
        glyph = "o";
        rgb = mix(P.bg, P.dogPale, 0.9);
      } else if (flag === F_NOSE && full) {
        tile = mix(P.bg, P.dogDeep, 0.9);
        tileAlpha = dim;
      } else {
        // Each coat cell is a tile washed in the fur colour, shaded like a rounded back lit from the
        // top-left, with a dense glyph etched on top.
        const color = flag === F_EAR ? P[coat.ear] : flag === F_BODY || flag === F_EYE || flag === F_NOSE ? skin(P, k, s, v) : P[coat.fur];
        const facing = side * (0.6 * ty - 0.8 * tx) * across;
        // Edges, legs and tail are shaded darker, so the silhouette and the limbs stand out from the back.
        const lum = clamp(0.22 + 0.5 * Math.sqrt(1 - across * across) + 0.18 * facing + 0.12 * rise(k, s) - 0.3 * smoothstep(0.7, 1, across) - (flag === F_LEG || flag === F_TAIL ? 0.15 : 0), 0, 1);
        tile = mix(P.bg, color, tileLo + (tileHi - tileLo) * lum);
        if (full) {
          if (flag === F_BODY && hits === 5 && c + 1 + sh < cols && r + 1 + sh < rows) grid.shadow[(r + 1 + sh) * cols + c + 1 + sh] = 1;
          tileAlpha = dim;
          glyph = TILE_GLYPHS[clamp(Math.round((1 - lum) * 4) + (key >>> 4) % 3, 0, TILE_GLYPHS.length - 1)];
          rgb = shade(tile, P.ink);
          // Pale coats are etched lightly so the marks carry the pattern.
          if (color === P.dogPale) alpha *= 0.6;
        } else {
          tileAlpha = dim * coverage * 0.55;
          if (Math.hypot(gx, gy) > cw * 0.2 && key % 3 === 0) {
            glyph = ".";
            rgb = shade(tile, P.ink);
          }
        }
      }
      if (glyph === " " && tileAlpha === 0) continue;
      // A faint fringe never punches a hole in a dog already drawn beneath it.
      if (grid.glyph[i] && grid.tileAlpha[i] > tileAlpha) continue;
      grid.tile[i] = tile ? packRgb(tile) : 0;
      grid.tileAlpha[i] = tileAlpha;
      grid.glyph[i] = glyph.charCodeAt(0);
      grid.color[i] = packRgb(rgb);
      grid.alpha[i] = alpha;
    }
  }
}

/** Running through grass: a faint rustle at the shoulders and hips. */
function wake(r, k) {
  if (k.speed < 8) return;
  for (const n of [2, NODES - 3]) r.stir(k.nodes[n * 2], k.nodes[n * 2 + 1], 0.03 + k.speed * 0.001);
}

/** The dog species: `count` dogs (default 4), each with its own coat. */
export function dog(config = {}) {
  const species = {
    name: "dog",
    seed: (pond) => { for (let i = 0; i < (config.count ?? 4); i++) spawn(pond, species, i); },
    grow: (pond) => grow(pond, species),
    step,
    draw,
    wake,
  };
  return species;
}

// ─── the ball ───────────────────────────────────────────────────────────────
// One ball, a creature like any other so the engine steps and draws it. x, y on the ground, z its
// height. Dogs go for it only while `chaseable` (thrown and not yet caught); a dropped ball just lies.

function seedBall(pond, species) {
  pond.creatures.push({
    species, id: pond.nextId++, isBall: true, depth: 2, chaseable: false, carriedBy: null,
    x: rand(pond.width * 0.3, pond.width * 0.7), y: rand(pond.height * 0.3, pond.height * 0.7), z: 0, vx: 0, vy: 0, vz: 0,
  });
}

function stepBall(pond, b, dt) {
  if (b.carriedBy) {
    const k = b.carriedBy;
    snout(k, b);
    b.z = k.length * 0.06;
    b.vx = b.vy = b.vz = 0;
    return;
  }
  b.vz -= GRAVITY * dt;
  b.z += b.vz * dt;
  if (b.z <= 0) {
    b.z = 0;
    // A hard landing bounces (and slows its roll); a soft one settles.
    if (b.vz < -80) { b.vz *= -BOUNCE; b.vx *= 0.8; b.vy *= 0.8; } else b.vz = 0;
  }
  if (b.z === 0 && b.vz === 0) {
    const d = Math.exp(-ROLL_DRAG * dt);
    b.vx *= d; b.vy *= d;
    if (Math.hypot(b.vx, b.vy) < 4) b.vx = b.vy = 0;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  // Off the edge it bounces back in.
  const m = 6;
  if (b.x < m || b.x > pond.width - m) { b.x = clamp(b.x, m, pond.width - m); b.vx *= -0.6; }
  if (b.y < m || b.y > pond.height - m) { b.y = clamp(b.y, m, pond.height - m); b.vy *= -0.6; }
}

function drawBall(renderer, b) {
  const { grid, palette: P } = renderer;
  const put = (i, glyph, rgb, alpha, tile = 0, tileAlpha = 0) => {
    grid.glyph[i] = glyph.charCodeAt(0);
    grid.color[i] = packRgb(rgb);
    grid.alpha[i] = alpha;
    grid.tile[i] = tile;
    grid.tileAlpha[i] = tileAlpha;
  };
  // The shadow stays on the ground and fades as the ball climbs; the ball itself rises on screen.
  const near = 1 - clamp(b.z / 90, 0, 1);
  const si = renderer.cellIndex(b.x, b.y), bi = renderer.cellIndex(b.x, b.y - b.z * LIFT);
  if (si >= 0) put(si, near > 0.5 ? ":" : ".", P.shadow, 0.15 + 0.6 * near);
  if (bi >= 0) put(bi, b.z > 40 ? "@" : b.z > 10 ? "O" : "o", P.dogDeep, 1, packRgb(mix(P.bg, P.dogPale, 0.9)), 0.9);
}

/** Throw the ball so it lands at (x, y): launched from the nearest screen edge, then it bounces and rolls on. */
export function throwBall(pond, x, y) {
  const b = ballOf(pond);
  if (!b) return;
  const W = pond.width, H = pond.height, near = Math.min(x, W - x, y, H - y);
  const ox = near === x ? 6 : near === W - x ? W - 6 : x, oy = near === y ? 6 : near === H - y ? H - 6 : y;
  // Flight time grows with distance; vz is whatever makes the arc come down on the target.
  const T = clamp(Math.hypot(x - ox, y - oy) / 450, 0.45, 0.9), z0 = 36;
  Object.assign(b, { x: ox, y: oy, z: z0, vx: (x - ox) / T, vy: (y - oy) / T, vz: (GRAVITY * T * T / 2 - z0) / T, carriedBy: null, chaseable: true });
  // Each dog notices after its own beat; one lying down takes longer.
  for (const k of pond.creatures) if (!k.isBall) k.reactAt = pond.time + 0.2 + rand(0, 0.7) + (k.mood === "rest" ? 0.5 : 0);
}

export function ball() {
  const species = {
    name: "ball",
    seed: (pond) => seedBall(pond, species),
    grow: (pond) => { const b = ballOf(pond); if (b) { b.x = clamp(b.x, 6, pond.width - 6); b.y = clamp(b.y, 6, pond.height - 6); } },
    step: stepBall,
    draw: drawBall,
  };
  return species;
}
