import type {
  EnvSpec,
  GateSnapshot,
  MovingGateSpec,
  Obstacle,
  SimState,
} from './types';

export const ARENA_W = 800;
export const ARENA_H = 500;
export const MAX_STEPS = 840;
export const DRONE_R = 13;
export const CARGO_R = 10;
export const ROPE_LEN = 54;
export const GRAVITY = 0.155;
export const DEFAULT_SEEDS = [101, 202, 303, 404, 505, 606, 707, 808];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(lo, Math.min(hi, v));
}

function rayRectDist(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  maxDist: number
): number {
  let tMin = 0;
  let tMax = maxDist;
  if (Math.abs(dx) < 1e-6) {
    if (ox < rx || ox > rx + rw) return maxDist;
  } else {
    const inv = 1 / dx;
    let t1 = (rx - ox) * inv;
    let t2 = (rx + rw - ox) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return maxDist;
  }
  if (Math.abs(dy) < 1e-6) {
    if (oy < ry || oy > ry + rh) return maxDist;
  } else {
    const inv = 1 / dy;
    let t1 = (ry - oy) * inv;
    let t2 = (ry + rh - oy) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return maxDist;
  }
  return tMin >= 0 ? tMin : maxDist;
}

export function computeRays(
  ox: number,
  oy: number,
  obstacles: Obstacle[],
  maxDist = 220
): number[] {
  const rays: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let best = maxDist;
    if (dx > 1e-6) best = Math.min(best, (ARENA_W - ox) / dx);
    if (dx < -1e-6) best = Math.min(best, (0 - ox) / dx);
    if (dy > 1e-6) best = Math.min(best, (ARENA_H - oy) / dy);
    if (dy < -1e-6) best = Math.min(best, (0 - oy) / dy);
    for (let j = 0; j < obstacles.length; j++) {
      const o = obstacles[j];
      const d = rayRectDist(ox, oy, dx, dy, o.x, o.y, o.w, o.h, maxDist);
      if (d < best) best = d;
    }
    rays.push(Number(clamp(best / maxDist, 0, 1).toFixed(3)));
  }
  return rays;
}

function pointRectHit(px: number, py: number, r: number, o: Obstacle): boolean {
  const cx = Math.max(o.x, Math.min(px, o.x + o.w));
  const cy = Math.max(o.y, Math.min(py, o.y + o.h));
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= r * r;
}

export const DEFAULT_OBSTACLES: Obstacle[] = [
  { id: 'baffle-1', x: 215, y: 235, w: 38, h: 265 },
];

export function makeMovingGates(rng: () => number): MovingGateSpec[] {
  return [
    {
      id: 'gate-1',
      x: 375,
      w: 34,
      baseY: 250,
      amp: 78,
      freq: 0.022,
      phase: rng() * Math.PI * 2,
      gapH: 168,
    },
    {
      id: 'gate-2',
      x: 565,
      w: 34,
      baseY: 250,
      amp: 82,
      freq: 0.027,
      phase: rng() * Math.PI * 2,
      gapH: 164,
    },
  ];
}

export function computeGateBars(
  gates: MovingGateSpec[],
  step: number
): { snapshots: GateSnapshot[]; bars: Obstacle[] } {
  const snapshots: GateSnapshot[] = [];
  const bars: Obstacle[] = [];
  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    const gapY = g.baseY + Math.sin(step * g.freq + g.phase) * g.amp;
    const gapVy = Math.cos(step * g.freq + g.phase) * g.amp * g.freq;
    const topH = Math.max(0, gapY - g.gapH / 2);
    const botY = Math.min(ARENA_H, gapY + g.gapH / 2);
    const botH = Math.max(0, ARENA_H - botY);
    snapshots.push({
      id: g.id,
      x: g.x,
      w: g.w,
      gapY: Number(gapY.toFixed(2)),
      gapH: g.gapH,
      gapVy: Number(gapVy.toFixed(3)),
    });
    if (topH > 0) {
      bars.push({
        id: `${g.id}-top`,
        x: g.x,
        y: 0,
        w: g.w,
        h: topH,
        isGate: true,
      });
    }
    if (botH > 0) {
      bars.push({
        id: `${g.id}-bot`,
        x: g.x,
        y: botY,
        w: g.w,
        h: botH,
        isGate: true,
      });
    }
  }
  return { snapshots, bars };
}

export const NAIVE_POLICY_CODE = `function policy(obs, step, mem) {
  // Naive Gen-0: fly straight toward the drop zone ignoring baffles, gates, wind, and rope swing
  const targetX = obs.padX;
  const targetY = obs.padY - obs.ropeLen;
  const fx = Math.max(-1, Math.min(1, (targetX - obs.x) * 0.02));
  const fy = Math.max(-1, Math.min(1, (targetY - obs.y) * 0.025 - 0.408));
  return { fx, fy };
}`;

export const TETHERED_CARGO_SPEC: EnvSpec = {
  id: 'tethered-cargo',
  name: 'Tethered Cargo Drone',
  shortDesc:
    'Carry a swinging pendulum payload past canyon baffles, two moving gates, and wind gusts for a soft drop.',
  supportsWalls: true,
  supportsWind: true,
  obsSchema:
    '{ x, y, vx, vy, angle, fuel (0..100), ropeAngle (rad, +right/-left), ropeOmega (rad/step), ropeLen (54), cargoX, cargoY, cargoVx, cargoVy, padX (720), padY (345..445), padW (104), width (800), height (500), gravity (0.155), windX, gates: [{ id, x, w, gapY, gapH, gapVy }], staticObstacles: [{ x, y, w, h }], obstacles: [{ x, y, w, h, isGate? }], rays (8 drone lidar 0..1 max 220px), cargoRays (8 cargo lidar 0..1 max 160px) }',
  actionSchema:
    '{ fx: number (-1..1), fy: number (-1..1) } // 2D drone thrusters. Hover is fy ≈ -0.408 (fy scales by 0.38 against gravity +0.155). fx scales by 0.34.',
  physicsNotes:
    'Arena is 800x500. Drone radius=13px, cargo radius=10px, tether ropeLen=54px (cargo hangs below drone). Coupled pendulum physics: horizontal drone acceleration ax whips the cargo opposite (alpha ≈ -(g/L)*sin(theta) - (ax/L)*cos(theta)); light damping 0.984/step means sudden braking swings the cargo into walls or gates. Fuel=100, drains |fx|*0.04 + |fy|*0.05 per step. Gravity=+0.155 downward; velocity drag=0.968/step. Two oscillating vertical gates sit at x=375 (gapH=168) and x=565 (gapH=164) with randomized phases per seed; gapY oscillates sinusoidally with current velocity gapVy. Delivery passes ONLY when cargo center lands inside |cargoX - padX| <= 54 and padY-20 <= cargoY <= padY+14 with cargoSpeed <= 2.6, |ropeAngle| <= 0.34 rad, and |ropeOmega| <= 0.08 rad/step. Any hit by drone, cargo, or rope midpoint against static obstacles, gates, or arena borders crashes immediately. Max steps=840.',
  defaultObstacles: DEFAULT_OBSTACLES,
  naiveCode: NAIVE_POLICY_CODE,
};

export function createInitialState(
  seed: number,
  staticObstacles: Obstacle[],
  windEnabled: boolean
): SimState {
  const rng = mulberry32(seed);
  const startX = 82;
  const startY = 135 + (rng() - 0.5) * 70;
  const ropeAngle = (rng() - 0.5) * 0.25;
  const ropeOmega = 0;
  const padX = 720;
  const padY = 395 + (rng() - 0.5) * 50;
  const padW = 104;
  const windBase = windEnabled ? (rng() * 2 - 1) * 0.042 : 0;
  const windPhase = rng() * Math.PI * 2;
  const windX = windBase === 0 ? 0 : Number((windBase + Math.sin(windPhase) * 0.015).toFixed(4));
  const staticCopy = staticObstacles.map((o) => ({ ...o, isGate: false }));
  const gates = makeMovingGates(rng);
  const { snapshots, bars } = computeGateBars(gates, 0);
  const obstacles = [...staticCopy, ...bars];

  const cargoX = startX + Math.sin(ropeAngle) * ROPE_LEN;
  const cargoY = startY + Math.cos(ropeAngle) * ROPE_LEN;

  return {
    envId: 'tethered-cargo',
    step: 0,
    width: ARENA_W,
    height: ARENA_H,
    done: false,
    passed: false,
    score: 0,
    reason: 'running',
    crashDetail: '',
    maxXReached: startX,
    swingSum: 0,
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    angle: 0,
    fuel: 100,
    lastFx: 0,
    lastFy: 0,
    ropeAngle,
    ropeOmega,
    ropeLen: ROPE_LEN,
    cargoX,
    cargoY,
    cargoVx: 0,
    cargoVy: 0,
    padX,
    padY,
    padW,
    windBase,
    windPhase,
    windX,
    gravity: GRAVITY,
    rays: computeRays(startX, startY, obstacles, 220),
    cargoRays: computeRays(cargoX, cargoY, obstacles, 160),
    staticObstacles: staticCopy,
    gates,
    gateSnapshots: snapshots,
    obstacles,
  };
}

export function buildObs(state: SimState): Record<string, unknown> {
  return {
    step: state.step,
    x: Number(state.x.toFixed(1)),
    y: Number(state.y.toFixed(1)),
    vx: Number(state.vx.toFixed(2)),
    vy: Number(state.vy.toFixed(2)),
    angle: Number(state.angle.toFixed(3)),
    fuel: Number(state.fuel.toFixed(1)),
    ropeAngle: Number(state.ropeAngle.toFixed(3)),
    ropeOmega: Number(state.ropeOmega.toFixed(4)),
    ropeLen: state.ropeLen,
    cargoX: Number(state.cargoX.toFixed(1)),
    cargoY: Number(state.cargoY.toFixed(1)),
    cargoVx: Number(state.cargoVx.toFixed(2)),
    cargoVy: Number(state.cargoVy.toFixed(2)),
    padX: state.padX,
    padY: Number(state.padY.toFixed(1)),
    padW: state.padW,
    width: state.width,
    height: state.height,
    gravity: state.gravity,
    windX: state.windX,
    gates: state.gateSnapshots.map((g) => ({
      id: g.id,
      x: g.x,
      w: g.w,
      gapY: g.gapY,
      gapH: g.gapH,
      gapVy: g.gapVy,
    })),
    staticObstacles: state.staticObstacles.map((o) => ({
      x: Math.round(o.x),
      y: Math.round(o.y),
      w: Math.round(o.w),
      h: Math.round(o.h),
    })),
    obstacles: state.obstacles.map((o) => ({
      x: Math.round(o.x),
      y: Math.round(o.y),
      w: Math.round(o.w),
      h: Math.round(o.h),
      isGate: Boolean(o.isGate),
    })),
    rays: state.rays,
    cargoRays: state.cargoRays,
  };
}

function computePartialScore(state: SimState): number {
  const progress = clamp((state.maxXReached - 82) / Math.max(1, state.padX - 82), 0, 1);
  const distCargo = Math.hypot(state.cargoX - state.padX, state.cargoY - state.padY);
  const prox = clamp(1 - distCargo / 650, 0, 1);
  const gateBonus = (state.maxXReached > 410 ? 7 : 0) + (state.maxXReached > 600 ? 7 : 0);
  const avgSwing = state.step > 0 ? state.swingSum / state.step : 0;
  const whipPenalty = Math.min(24, Math.round(Math.max(0, avgSwing - 0.22) * 36));
  const calmBonus = avgSwing <= 0.28 && state.maxXReached > 250 ? 8 : 0;
  return clamp(Math.round(progress * 44 + prox * 14 + gateBonus + calmBonus - whipPenalty), 0, 68);
}

export function stepSim(
  state: SimState,
  rawAction: Record<string, unknown> | null | undefined
): void {
  if (state.done) return;

  const act = rawAction && typeof rawAction === 'object' ? rawAction : {};
  let fx = clamp(Number(act.fx ?? 0), -1, 1);
  let fy = clamp(Number(act.fy ?? 0), -1, 1);

  const fuelEmpty = state.fuel <= 0;
  if (fuelEmpty) {
    fx = 0;
    fy = 0;
  } else {
    state.fuel = Math.max(0, state.fuel - (Math.abs(fx) * 0.04 + Math.abs(fy) * 0.05));
  }

  state.lastFx = fx;
  state.lastFy = fy;
  state.step += 1;

  const windX =
    state.windBase === 0
      ? 0
      : state.windBase + Math.sin(state.step * 0.02 + state.windPhase) * 0.015;
  state.windX = Number(windX.toFixed(4));

  const ax = fx * 0.34 + windX + Math.sin(state.ropeAngle) * 0.022;
  const ay = fy * 0.38 + GRAVITY;

  state.vx = (state.vx + ax) * 0.968;
  state.vy = (state.vy + ay) * 0.968;
  state.x += state.vx;
  state.y += state.vy;
  state.angle = clamp(fx * 0.32 + state.vx * 0.03, -0.45, 0.45);

  // Coupled pendulum update (2 sub-steps for stability)
  let theta = state.ropeAngle;
  let omega = state.ropeOmega;
  const dt = 0.5;
  for (let sub = 0; sub < 2; sub++) {
    const alpha =
      -(GRAVITY / ROPE_LEN) * Math.sin(theta) -
      (ax / ROPE_LEN) * Math.cos(theta) +
      ((windX * 0.45) / ROPE_LEN) * Math.cos(theta);
    omega = (omega + alpha * dt) * 0.992;
    theta = clamp(theta + omega * dt, -1.45, 1.45);
    omega = clamp(omega, -0.22, 0.22);
  }
  state.ropeAngle = theta;
  state.ropeOmega = omega;
  state.swingSum += Math.abs(theta);

  state.cargoX = state.x + Math.sin(theta) * ROPE_LEN;
  state.cargoY = state.y + Math.cos(theta) * ROPE_LEN;
  state.cargoVx = state.vx + Math.cos(theta) * omega * ROPE_LEN;
  state.cargoVy = state.vy - Math.sin(theta) * omega * ROPE_LEN;

  // Update moving gates for this step
  const { snapshots, bars } = computeGateBars(state.gates, state.step);
  state.gateSnapshots = snapshots;
  state.obstacles = [...state.staticObstacles, ...bars];
  state.rays = computeRays(state.x, state.y, state.obstacles, 220);
  state.cargoRays = computeRays(state.cargoX, state.cargoY, state.obstacles, 160);
  state.maxXReached = Math.max(state.maxXReached, state.x);

  // 1) Soft delivery check (before bottom boundary check)
  if (
    Math.abs(state.cargoX - state.padX) <= state.padW * 0.52 &&
    state.cargoY >= state.padY - 20 &&
    state.cargoY <= state.padY + 14
  ) {
    const cargoSpeed = Math.hypot(state.cargoVx, state.cargoVy);
    if (
      cargoSpeed <= 2.6 &&
      Math.abs(state.ropeAngle) <= 0.34 &&
      Math.abs(state.ropeOmega) <= 0.08
    ) {
      state.passed = true;
      state.done = true;
      state.reason = 'clean_delivery';
      state.crashDetail = `clean_delivery at pad (${Math.round(state.padX)},${Math.round(state.padY)}): cargoSpeed=${cargoSpeed.toFixed(2)}, ropeAngle=${state.ropeAngle.toFixed(2)}`;
      state.score = clamp(
        Math.round(
          85 +
            10 * (1 - state.step / MAX_STEPS) +
            5 * (1 - Math.abs(state.ropeAngle) / 0.34)
        ),
        85,
        100
      );
      return;
    }
    state.passed = false;
    state.done = true;
    state.reason = 'hard_delivery';
    state.crashDetail = `hard_delivery at pad (${Math.round(state.padX)},${Math.round(state.padY)}): cargoSpeed=${cargoSpeed.toFixed(2)} (limit 2.60), ropeAngle=${state.ropeAngle.toFixed(2)} (limit 0.34), ropeOmega=${state.ropeOmega.toFixed(3)} (limit 0.080)`;
    state.score = clamp(
      Math.round(76 - Math.min(18, cargoSpeed * 2.2 + Math.abs(state.ropeAngle) * 12)),
      58,
      76
    );
    return;
  }

  const midX = (state.x + state.cargoX) * 0.5;
  const midY = (state.y + state.cargoY) * 0.5;

  // 2) Arena boundary collisions
  if (
    state.x < DRONE_R ||
    state.x > ARENA_W - DRONE_R ||
    state.y < DRONE_R ||
    state.y > ARENA_H - DRONE_R
  ) {
    state.done = true;
    state.passed = false;
    state.reason = state.fuel <= 0 ? 'fuel_empty' : 'drone_wall_hit';
    state.crashDetail = `drone hit arena border at (${Math.round(state.x)},${Math.round(state.y)}) with vel=(${state.vx.toFixed(2)},${state.vy.toFixed(2)})`;
    state.score = computePartialScore(state);
    return;
  }
  if (
    state.cargoX < CARGO_R ||
    state.cargoX > ARENA_W - CARGO_R ||
    state.cargoY < CARGO_R ||
    state.cargoY > ARENA_H - CARGO_R
  ) {
    state.done = true;
    state.passed = false;
    state.reason = state.fuel <= 0 ? 'fuel_empty' : 'cargo_wall_whip';
    state.crashDetail = `cargo whipped into arena border at (${Math.round(state.cargoX)},${Math.round(state.cargoY)}) with ropeAngle=${state.ropeAngle.toFixed(2)}`;
    state.score = computePartialScore(state);
    return;
  }

  // 3) Static obstacle collisions
  for (let i = 0; i < state.staticObstacles.length; i++) {
    const o = state.staticObstacles[i];
    if (pointRectHit(state.x, state.y, DRONE_R, o)) {
      state.done = true;
      state.passed = false;
      state.reason = state.fuel <= 0 ? 'fuel_empty' : 'drone_wall_hit';
      state.crashDetail = `drone hit static obstacle [x=${Math.round(o.x)}..${Math.round(o.x + o.w)}, y=${Math.round(o.y)}..${Math.round(o.y + o.h)}] at (${Math.round(state.x)},${Math.round(state.y)}); clear top needs drone y < ${Math.round(o.y - ROPE_LEN - 16)} before x=${Math.round(o.x - 18)}`;
      state.score = computePartialScore(state);
      return;
    }
    if (
      pointRectHit(state.cargoX, state.cargoY, CARGO_R, o) ||
      pointRectHit(midX, midY, 3, o)
    ) {
      state.done = true;
      state.passed = false;
      state.reason = state.fuel <= 0 ? 'fuel_empty' : 'cargo_wall_whip';
      state.crashDetail = `cargo whipped into static obstacle [x=${Math.round(o.x)}..${Math.round(o.x + o.w)}, y=${Math.round(o.y)}..${Math.round(o.y + o.h)}] at cargo(${Math.round(state.cargoX)},${Math.round(state.cargoY)}), drone(${Math.round(state.x)},${Math.round(state.y)}), ropeAngle=${state.ropeAngle.toFixed(2)}; clear top needs drone y < ${Math.round(o.y - ROPE_LEN - 18)}`;
      state.score = computePartialScore(state);
      return;
    }
  }

  // 4) Moving gate collisions
  for (let i = 0; i < bars.length; i++) {
    const o = bars[i];
    if (pointRectHit(state.x, state.y, DRONE_R, o)) {
      const snap = snapshots.find((g) => o.id.startsWith(g.id));
      state.done = true;
      state.passed = false;
      state.reason = state.fuel <= 0 ? 'fuel_empty' : 'drone_gate_hit';
      state.crashDetail = snap
        ? `drone hit ${snap.id} [x=${snap.x}, gapY=${Math.round(snap.gapY)}, gapH=${snap.gapH}, gapVy=${snap.gapVy.toFixed(2)}] at (${Math.round(state.x)},${Math.round(state.y)}) with ropeAngle=${state.ropeAngle.toFixed(2)}`
        : `drone hit moving gate at (${Math.round(state.x)},${Math.round(state.y)})`;
      state.score = computePartialScore(state);
      return;
    }
    if (
      pointRectHit(state.cargoX, state.cargoY, CARGO_R, o) ||
      pointRectHit(midX, midY, 3, o)
    ) {
      const snap = snapshots.find((g) => o.id.startsWith(g.id));
      state.done = true;
      state.passed = false;
      state.reason = state.fuel <= 0 ? 'fuel_empty' : 'cargo_gate_clip';
      state.crashDetail = snap
        ? `cargo clipped ${snap.id} [x=${snap.x}, gapY=${Math.round(snap.gapY)}, gapH=${snap.gapH}, gapVy=${snap.gapVy.toFixed(2)}] at cargo(${Math.round(state.cargoX)},${Math.round(state.cargoY)}), drone y=${Math.round(state.y)}, ropeAngle=${state.ropeAngle.toFixed(2)}`
        : `cargo clipped moving gate at (${Math.round(state.cargoX)},${Math.round(state.cargoY)})`;
      state.score = computePartialScore(state);
      return;
    }
  }

  // 5) Timeout
  if (state.step >= MAX_STEPS) {
    state.done = true;
    state.passed = false;
    state.reason = state.fuel <= 0 ? 'fuel_empty' : 'timeout';
    state.crashDetail = `timeout at step ${state.step}: drone(${Math.round(state.x)},${Math.round(state.y)}), pad(${Math.round(state.padX)},${Math.round(state.padY)}), maxX=${Math.round(state.maxXReached)}, ropeAngle=${state.ropeAngle.toFixed(2)}`;
    state.score = computePartialScore(state);
    return;
  }

  state.score = computePartialScore(state);
}

export function describeTopology(staticObstacles: Obstacle[], windEnabled: boolean): string {
  const obsSummary =
    staticObstacles.length === 0
      ? 'no static baffles'
      : `${staticObstacles.length} static baffles (${staticObstacles
          .map((o) => `rect@${Math.round(o.x)},${Math.round(o.y)},${Math.round(o.w)}x${Math.round(o.h)}`)
          .join('; ')})`;
  return `Tethered Cargo Drone 800x500 with 54px swinging pendulum payload, 2 oscillating moving gates (x=375 gapH=168, x=565 gapH=164), ${obsSummary}, ${
    windEnabled ? 'sinusoidal crosswind gusts' : 'zero wind'
  }, soft delivery drop pad on lower-right (cargoSpeed<=2.6, |ropeAngle|<=0.34, |ropeOmega|<=0.08).`;
}
