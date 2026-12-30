// Adapted from Misakago and contributors, Make It Miss (Apache-2.0).
// https://github.com/Misakago/make-it-miss/tree/9b6485bdd100982ba7b9d05c27e6cce05d2014c9
// Solver loading, asset paths and resumable observation points changed for this gallery.
// See tools/throw/prepare.py and the adjacent LICENSE and NOTICE files.
// src/lift.ts
import { invoke as call, nested as frame } from "../calls.js";
var depth = 0;
function invoke(name, fn) {
  return depth ? fn() : call(name, fn);
}
function nested(name, it) {
  return depth ? it : frame(name, it);
}
function drain(it) {
  depth++;
  try {
    let next;
    do
      next = it.next();
    while (!next.done);
    return next.value;
  } finally {
    depth--;
  }
}

// src/contract.ts
var GEOMETRY = {
  blue: [0.46, 0],
  white: [0.245, 0.28],
  orange: [0.62, -0.24],
  red: [0.62, 0.22],
  barrier: [0.61, -0.04],
  barrierSize: [0.014, 0.11, 0.25],
  ballRadius: 0.025,
  cupRadius: 0.077,
  rim: 0.12,
  clearance: 0.045,
  standRadius: 0.023,
  xMin: 0.405,
  xMax: 0.515,
  yMin: -0.34,
  yMax: 0.34
};

// src/sim/plant.ts
var substeps = 10;
var dt = 0.01 / substeps;
var ballStartZ = 0.032;
var jawDepth = 0.0584 + 0.0445;
var shoulder = Math.hypot(0.316, 0.0825);
var forearm = Math.hypot(0.384, 0.0825);
var alpha = Math.atan2(0.0825, 0.316);
var beta = Math.atan2(0.0825, 0.384);
var gains = [4500, 4500, 3500, 3500, 2e3, 2e3, 2e3];
var clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
function joints([x, y, z]) {
  const yaw = Math.atan2(y, x);
  const r = Math.hypot(x, y) - 0.088;
  const h = z + jawDepth + 0.107 - 0.333;
  const cos = (r * r + h * h - shoulder * shoulder - forearm * forearm) / (2 * shoulder * forearm);
  const angle = Math.acos(clamp(cos, -1, 1));
  const q2 = Math.atan2(r, h) - alpha - Math.atan2(forearm * Math.sin(angle), shoulder + forearm * cos);
  const q4 = -(angle + alpha + beta);
  return [yaw, q2, 0, q4, 0, q2 - q4, yaw + Math.PI / 4];
}
function ring(n, inner, outer, z, height) {
  const r = (outer + inner) / 2;
  const half = outer * Math.tan(Math.PI / n);
  return Array.from({ length: n }, (_, i) => {
    const a = 2 * Math.PI * i / n;
    return `<geom type="box" size="${(outer - inner) / 2} ${half} ${height / 2}"
      pos="${r * Math.cos(a)} ${r * Math.sin(a)} ${z + height / 2}" euler="0 0 ${a}"
      contype="2" conaffinity="1" />`;
  }).join("\n");
}
function buildXML(panda, twin) {
  const cup = `<geom type="cylinder" size="${GEOMETRY.cupRadius} .004" pos="0 0 .004" contype="2" conaffinity="1"/>
      ${ring(28, GEOMETRY.clearance + GEOMETRY.ballRadius, GEOMETRY.cupRadius, 0, GEOMETRY.rim)}`;
  const white = twin ? `<body name="white" pos="${GEOMETRY.white[0]} 0 0">
      <inertial pos="0 0 .06" mass="10" diaginertia=".1 .1 .1"/>
      <joint type="slide" axis="0 1 0" name="whiteY"/>
      ${cup}
    </body>` : `<body name="white" mocap="true" pos="${GEOMETRY.white.join(" ")} 0">${cup}</body>`;
  const [bx, by, bz] = GEOMETRY.barrierSize;
  const station = `
    <geom name="table" type="plane" size="0 0 .05" contype="2" conaffinity="1"/>
    <body name="blue">
      <inertial pos="0 0 .06" mass="10" diaginertia=".1 .1 .1"/>
      <joint type="slide" axis="1 0 0" name="driveX"/>
      <joint type="slide" axis="0 1 0" name="driveY"/>
      ${cup}
    </body>
    ${white}
    <body name="barrier" gravcomp="1" pos="${GEOMETRY.barrier.join(" ")} ${-bz / 2}">
      <joint type="slide" axis="0 0 1" name="slide" range="0 ${bz}"/>
      <inertial mass=".1" pos="0 0 0" diaginertia=".00062 .00053 .00011"/>
      <geom type="box" size="${bx / 2} ${by / 2} ${bz / 2}" contype="2" conaffinity="1"/>
    </body>
    ${["orange", "red"].map((id) => `
    <body name="${id}Stand" mocap="true" pos="${GEOMETRY[id].join(" ")} 0">
      <geom type="cylinder" size="${GEOMETRY.standRadius} .0035" pos="0 0 .0035" contype="2" conaffinity="1"/>
      ${ring(10, 0.014, 0.02, 7e-3, 4e-3)}
    </body>
    <body name="${id}" pos="${GEOMETRY[id].join(" ")} ${ballStartZ}">
      <freejoint name="${id}Joint"/>
      <geom type="sphere" size="${GEOMETRY.ballRadius}" mass=".030" friction=".9 .002 .0008"
        condim="6" solref=".003 1" solimp=".95 .995 .001" priority="1"/>
    </body>`).join("")}
  `;
  return panda.replace(
    '<option integrator="implicitfast" />',
    `<option integrator="implicitfast" timestep="${dt}" cone="elliptic" impratio="40" iterations="30" />`
  ).replace('<body name="left_finger"', `<site name="pinch" pos="0 0 ${jawDepth}" /><body name="left_finger"`).replace("</actuator>", `<position joint="slide" kp="800" kv="18" forcerange="-3 3"/></actuator>`).replace("</worldbody>", station + "</worldbody>");
}
var vec = (a, i) => [a[i], a[i + 1], a[i + 2]];
var names = [
  "link0",
  "link1",
  "link2",
  "link3",
  "link4",
  "link5",
  "link6",
  "link7",
  "hand",
  "left_finger",
  "right_finger",
  "blue",
  "white",
  "barrier",
  "orange",
  "red",
  "orangeStand",
  "redStand"
];
var Plant = class {
  constructor(mj, xml) {
    this.mj = mj;
    this.xml = xml;
    this.selectWorld(false);
  }
  worlds = /* @__PURE__ */ new Map();
  world;
  get m() {
    return this.world.m;
  }
  get d() {
    return this.world.d;
  }
  ids = {};
  v = {};
  q = {};
  mocap = {};
  hidden = /* @__PURE__ */ new Set();
  previous = [];
  cup = [0, 0];
  slideTarget = 0;
  push;
  // Keep the original number of degrees of freedom for single-drive runs.
  // Compile the second rail lazily and reset every state on a mode change.
  selectWorld(twin) {
    if (this.world?.twin === twin) return;
    let world = this.worlds.get(twin);
    if (!world) {
      const m2 = this.mj.MjModel.from_xml_string(buildXML(this.xml, twin));
      world = { twin, m: m2, d: new this.mj.MjData(m2) };
      this.worlds.set(twin, world);
    }
    this.world = world;
    const { m } = world;
    for (const name of names) {
      const body = m.body(name);
      this.ids[name] = body.id;
      this.mocap[name] = m.body_mocapid[body.id] * 3;
      const j = m.body_jntadr[body.id];
      if (j >= 0) {
        this.v[name] = m.jnt_dofadr[j];
        this.q[name] = m.jnt_qposadr[j];
      }
      body.delete();
    }
  }
  dispose() {
    for (const { m, d } of this.worlds.values()) {
      d.delete();
      m.delete();
    }
    this.worlds.clear();
  }
  reset(config, start) {
    this.selectWorld(!!config.twin);
    const { mj, m, d } = this;
    mj.mj_resetData(m, d);
    this.push = void 0;
    this.previous = joints(start);
    d.qpos.set([...this.previous, 0.04, 0.04]);
    d.ctrl.set([...this.previous, 255]);
    this.cup = [...config.start];
    d.qpos.set(this.cup, this.q.blue);
    this.slideTarget = 0;
    this.hidden.clear();
    if (this.world.twin) {
      d.qpos[this.q.white] = -this.cup[1];
    } else if (!config.steps.some((s) => s.cup === "white")) {
      this.hidden.add("white");
      d.mocap_pos[this.mocap.white] = 3;
    }
    for (const b of ["orange", "red"]) {
      const [dx, dy] = config.offset?.[b] ?? [0, 0];
      const p = [GEOMETRY[b][0] + dx, GEOMETRY[b][1] + dy];
      if (!config.steps.some((s) => s.ball === b)) {
        this.hidden.add(b);
        this.hidden.add(b + "Stand");
        p[0] = 4;
      }
      d.mocap_pos.set(p, this.mocap[b + "Stand"]);
      d.qpos.set(p, this.q[b]);
    }
    mj.mj_forward(m, d);
  }
  position(name) {
    return vec(this.d.xpos, this.ids[name] * 3);
  }
  ball(b) {
    return vec(this.d.qpos, this.q[b]);
  }
  velocity(b) {
    return vec(this.d.qvel, this.v[b]);
  }
  get pinch() {
    return vec(this.d.site_xpos, 0);
  }
  get gap() {
    return this.d.qpos[7] + this.d.qpos[8];
  }
  get barrier() {
    return this.d.qpos[this.q.barrier];
  }
  get blue() {
    const q = this.q.blue;
    return [this.d.qpos[q], this.d.qpos[q + 1]];
  }
  get white() {
    return this.world.twin ? [GEOMETRY.white[0], this.d.qpos[this.q.white]] : GEOMETRY.white;
  }
  /** One force pulse at the ball's center of mass per world reset.
   * Sideways nudges point toward the middle of the table. */
  disturb(b, kind) {
    if (this.push) return false;
    const pull = kind === "pull";
    const axis = 6 * this.ids[b] + (pull ? 2 : 1);
    this.push = { axis, remaining: Math.round((pull ? 0.05 : 0.02) / dt) };
    this.d.xfrc_applied[axis] = pull ? -5 : b === "orange" ? 0.8 : -0.8;
    return true;
  }
  /** Bit 1 = left pad, 2 = right pad, 4 = barrier against payload or tool. */
  contacts(b) {
    const { d, m, ids } = this;
    if (!d.ncon) return 0;
    const contacts = d.contact, bodies = m.geom_bodyid;
    let bits = 0;
    for (let i = 0; i < d.ncon; i++) {
      const c = contacts.get(i);
      const a = bodies[c.geom1], z = bodies[c.geom2];
      c.delete();
      const other = a === ids[b] ? z : z === ids[b] ? a : -1;
      if (other === ids.left_finger) bits |= 1;
      if (other === ids.right_finger) bits |= 2;
      if (a === ids.barrier || z === ids.barrier) bits |= 4;
    }
    contacts.delete();
    return bits;
  }
  tick(p, closed, cup, raise, sample) {
    const { d, m, mj } = this;
    const target = invoke("joints", () => joints(p));
    const dq = target.map((u, i) => (u - this.previous[i]) / 0.01);
    const dx = (cup[0] - this.cup[0]) / 0.01, dy = (cup[1] - this.cup[1]) / 0.01;
    const qp = this.q.blue, vp = this.v.blue;
    const { ctrl, qpos, qvel, qfrc_bias } = d;
    for (let j = 0; j < substeps; j++) {
      const t = j * dt;
      for (let i = 0; i < 7; i++) {
        ctrl[i] = this.previous[i] + (t + 0.1) * dq[i] + qfrc_bias[i] / gains[i];
      }
      ctrl[7] = closed ? 0 : 255;
      qvel[vp] = dx;
      qvel[vp + 1] = dy;
      if (this.world.twin) qvel[this.v.white] = -dy;
      this.slideTarget = clamp(this.slideTarget + (raise ? 0.9 : -0.9) * dt, 0, GEOMETRY.barrierSize[2]);
      ctrl[8] = this.slideTarget;
      invoke("mj_step", () => mj.mj_step(m, d));
      if (this.push?.remaining && --this.push.remaining === 0) this.d.xfrc_applied[this.push.axis] = 0;
      qpos[qp] = j === substeps - 1 ? cup[0] : this.cup[0] + (t + dt) * dx;
      qpos[qp + 1] = j === substeps - 1 ? cup[1] : this.cup[1] + (t + dt) * dy;
      if (this.world.twin) qpos[this.q.white] = -qpos[qp + 1];
      if (sample) invoke("sample", () => sample(t + dt));
    }
    this.previous = target;
    this.cup = [...cup];
  }
  bodies() {
    this.mj.mj_kinematics(this.m, this.d);
    const bodies = {};
    const x = this.d.xquat;
    for (const name of names) {
      if (this.hidden.has(name)) continue;
      const i = 4 * this.ids[name];
      bodies[name] = { p: this.position(name), q: [x[i], x[i + 1], x[i + 2], x[i + 3]] };
    }
    return bodies;
  }
};

// src/sim/swing.ts
function swingArc(line) {
  const ticks = 38, seconds = ticks / 100;
  const y = Number.isFinite(line) ? Math.min(0.28, Math.max(0.16, line)) : 0.2;
  const dx = 0.84 * seconds / 3.75, dz = 1.12 * seconds / 3.75;
  const from = [0.551 + dx, y, 0.36 - dz];
  const to = [0.551 - dx, y, 0.36 + dz];
  return { from, to, ticks };
}

// src/sim/index.ts
var initialSeparationDelay = 3e-3;
function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
function trajectory(s, k) {
  const u = Math.min(k / s.ticks, 1);
  const a = u * u * u * (10 + u * (6 * u - 15));
  return s.from.map((f, i) => f + (s.to[i] - f) * a);
}
function obstructed(p) {
  const dx = Math.abs(p[0] - GEOMETRY.barrier[0]) - GEOMETRY.barrierSize[0] / 2;
  const dy = Math.abs(p[1] - GEOMETRY.barrier[1]) - GEOMETRY.barrierSize[1] / 2;
  const z = p[2] - GEOMETRY.barrierSize[2];
  return z < 0.037 && dx < 0.036 && dy < 0.054 || z < -0.016 && dx < 0.043 && dy < 0.118;
}
var Episode = class {
  constructor(plant) {
    this.plant = plant;
  }
  config;
  controller;
  ticks = 0;
  index = 0;
  attempt = 0;
  started = 0;
  since = 0;
  phase = "idle";
  events = [];
  result;
  observation;
  decision;
  setpoint;
  route = [];
  closed = false;
  lost = 0;
  recovering = false;
  releaseAt = 0;
  detachment = initialSeparationDelay;
  entryError;
  stable = 0;
  blocked = false;
  previousBall;
  previousCup;
  get task() {
    return this.config.steps[this.index];
  }
  get t() {
    return this.ticks / 100;
  }
  get age() {
    return this.ticks - this.since;
  }
  get ball() {
    return this.plant.ball(this.task.ball);
  }
  get white() {
    return this.task.cup === "white";
  }
  get cup() {
    return this.plant[this.task.cup];
  }
  get anchor() {
    if (!this.white) return this.config.anchor;
    return this.config.twin ? [GEOMETRY.white[0], -this.config.anchor[1]] : GEOMETRY.white;
  }
  get height() {
    return clamp(this.config.height, 0.21, 0.44);
  }
  get toss() {
    return this.task.motion === "toss";
  }
  get arc() {
    return swingArc(this.decision?.aim[1] ?? this.anchor[1]);
  }
  reset(config, controller) {
    this.config = config;
    this.controller = controller;
    this.events = [];
    this.ticks = this.index = 0;
    this.result = this.observation = this.decision = void 0;
    const b = this.task.ball;
    const [x, y] = config.offset?.[b] ?? [0, 0];
    this.setpoint = [GEOMETRY[b][0] + x, GEOMETRY[b][1] + y, 0.18];
    this.plant.reset(config, this.setpoint);
    this.detachment = initialSeparationDelay;
    this.begin();
    return this.frame();
  }
  begin() {
    this.attempt = 0;
    this.started = this.ticks;
    this.closed = this.blocked = this.recovering = false;
    this.entryError = void 0;
    this.stable = this.lost = 0;
    this.observation = this.decision = void 0;
    this.pick();
  }
  pick() {
    this.phaseTo("approach");
    const [x, y, z] = this.ball;
    this.route = [];
    if (this.index > 0 || this.attempt > 0) {
      if (this.setpoint[2] < 0.16) this.move([this.setpoint[0], this.setpoint[1], 0.18], 48);
      this.move([x, y, 0.3]);
    }
    this.move([x, y, z], 46, 0.62);
    this.move([x, y, z], 9);
  }
  move(to, min = 24, meanSpeed = 0.405) {
    const from = this.route.at(-1)?.to ?? this.setpoint;
    const ticks = Math.max(min, Math.ceil(100 * distance(from, to) / meanSpeed));
    this.route.push({ from, to, ticks, k: 0 });
  }
  phaseTo(phase) {
    this.phase = phase;
    this.since = this.ticks;
  }
  event(type, detail, value, t = this.t) {
    this.events.push({ type, detail, value, step: this.index, t: +t.toFixed(6) });
  }
  frame() {
    return {
      t: this.t,
      phase: this.phase,
      step: this.index,
      events: this.events,
      bodies: this.plant.bodies(),
      observation: this.observation,
      decision: this.decision,
      result: this.result
    };
  }
  fail(reason) {
    this.phaseTo("failure");
    this.event("miss", reason, this.entryError);
    this.result = { success: false, reason, error: this.entryError };
  }
  get aim() {
    if (this.toss) return this.arc.from;
    const anchor = this.anchor;
    const [x, y] = this.decision?.aim ?? anchor;
    if (!Number.isFinite(x + y)) return [...anchor, this.height];
    return this.white ? [clamp(x, anchor[0] - 0.04, anchor[0] + 0.04), clamp(y, anchor[1] - 0.04, anchor[1] + 0.04), this.height] : [clamp(x, GEOMETRY.xMin, GEOMETRY.xMax), clamp(y, GEOMETRY.yMin, GEOMETRY.yMax), this.height];
  }
  carry() {
    this.phaseTo("carry");
    const [x, y] = this.setpoint;
    const goal = this.aim;
    if (y < GEOMETRY.barrier[1] && goal[1] > GEOMETRY.barrier[1]) this.move([x, GEOMETRY.barrier[1], 0.198], 40);
    this.move(goal, this.toss ? 45 : 52);
  }
  watchObstacle(input) {
    if (this.phase !== "carry") return;
    if (!input.barrier && this.plant.barrier < 0.13) return;
    const s = this.route[0];
    if (!s) return;
    const nearby = [0, 5, 10, 15, 20].some((k) => obstructed(trajectory(s, s.k + k)));
    if (!nearby) return;
    this.blocked = true;
    this.phaseTo("avoid");
    this.event("blocked", this.config.onBlocked);
    this.route = [];
    const [x, y] = this.setpoint;
    const overRail = obstructed(this.setpoint) || obstructed(this.ball);
    if (overRail || this.config.onBlocked === "reroute") this.move([x, y, 0.325], 42);
    if (this.config.onBlocked === "retreat") {
      this.move([x, y < GEOMETRY.barrier[1] ? -0.247 : 0.13, overRail ? 0.325 : 0.205], 35);
    } else if (this.config.onBlocked === "reroute") {
      this.move(this.aim, 50);
    }
  }
  *observe(input) {
    const [ballX, ballY, ballZ] = this.ball;
    const [ballVx, ballVy, ballVz] = this.plant.velocity(this.task.ball);
    const [anchorX, anchorY] = this.anchor;
    const [cupX, cupY] = this.cup;
    const [vx, vy] = this.white ? [0, this.config.twin ? -input.velocity[1] : 0] : input.velocity;
    const [ax, ay] = this.white ? [0, this.config.twin ? -input.acceleration[1] : 0] : input.acceleration;
    const ready = this.phase === "hover" && this.age >= 10 && this.lost === 0 && (this.toss ? distance(this.ball, this.aim) < 8e-3 : Math.abs(ballZ - this.height) < 8e-3);
    this.observation = {
      cupX,
      cupY,
      vx,
      vy,
      ax,
      ay,
      ballX,
      ballY,
      ballZ,
      ballVx,
      ballVy,
      ballVz,
      anchorX,
      anchorY,
      rim: GEOMETRY.rim,
      clearance: GEOMETRY.clearance,
      g: 9.81,
      delay: this.detachment,
      ready,
      blocked: this.blocked,
      elapsed: (this.ticks - this.started) / 100,
      step: this.index,
      attempt: this.attempt,
      ...this.toss ? { swing: this.arc.ticks / 200 } : {}
    };
    yield ["observe", this.observation, this.phase];
    if (this.phase === "flight" || this.phase === "release" || this.phase === "settle") return;
    if (this.phase === "swing") {
      if (this.age === this.arc.ticks / 2) {
        invoke("release", () => this.release());
        yield ["release", this.t];
      }
      return;
    }
    this.decision = yield* nested("controller", this.controller.lines(this.observation));
    if (ready && this.decision.release) {
      if (!this.toss) {
        invoke("release", () => this.release());
        yield ["release", this.t];
        return;
      }
      const { to, ticks } = this.arc;
      this.route.push({ from: this.setpoint, to, ticks, k: 0 });
      this.phaseTo("swing");
      this.event("swing", this.task.ball);
      yield ["swing", this.t, ticks];
    }
  }
  release() {
    this.phaseTo("release");
    this.closed = false;
    this.releaseAt = this.t;
    this.previousBall = this.ball;
    this.previousCup = this.cup;
    this.event("release", this.task.ball);
  }
  goodGrip() {
    const bits = this.plant.contacts(this.task.ball);
    return (bits & 3) === 3 && this.plant.gap > 0.04 && this.plant.gap < 0.055 && distance(this.plant.pinch, this.ball) < 0.012;
  }
  disturb(kind) {
    const b = this.task.ball;
    if (kind === "nudge") {
      if (this.phase !== "approach" && this.phase !== "grasp") return;
      if (this.plant.disturb(b, "nudge")) this.event("nudge", b);
    } else if (kind === "slip" && this.phase === "lift" && this.goodGrip()) {
      const [x, y, z] = this.ball;
      const [sx, sy] = this.plant.position(b + "Stand");
      if (z < 0.05 || z > 0.1 || Math.hypot(x - sx, y - sy) > 0.012) return;
      if (this.plant.disturb(b, "pull")) this.event("pull", b);
    }
  }
  inspectGrip() {
    const good = this.goodGrip();
    if (this.phase === "grasp") {
      if (this.age < 19) return;
      if (good) {
        this.event("grasp", this.task.ball, this.plant.gap);
        this.phaseTo("lift");
        this.move([this.setpoint[0], this.setpoint[1], 0.19], 49);
      } else if (this.age > 45) this.lostGrip("Empty grasp");
    } else if (this.closed) {
      this.lost = good ? 0 : this.lost + 1;
      if (this.lost >= 6) this.lostGrip("Ball slipped");
    }
  }
  lostGrip(reason) {
    const [x, y, z] = this.ball;
    this.event("slip", reason);
    if (this.attempt >= this.config.retries || z > 0.055 || x < 0.6 || x > 0.65 || Math.abs(y) > 0.3) {
      this.fail(reason);
      return;
    }
    this.attempt++;
    this.event("retry", this.task.ball, this.attempt);
    this.closed = this.blocked = false;
    this.lost = 0;
    this.recovering = true;
    this.phaseTo("approach");
    this.route = [];
    this.move([this.setpoint[0], this.setpoint[1], 0.205], 50);
  }
  reacquire() {
    const [x, y, z] = this.ball;
    if (this.age > 230 || x < 0.587 || x > 0.674 || Math.abs(y) > 0.33) {
      this.fail("Ball outside pickup area");
      return;
    }
    if (Math.hypot(...this.plant.velocity(this.task.ball)) > 3e-3 || z > 0.044) return;
    if (this.plant.barrier > 0.05 && obstructed([x, y, z])) return;
    this.recovering = false;
    this.pick();
  }
  earlierBallEscaped() {
    for (let i = 0; i < this.index; i++) {
      const { ball, cup } = this.config.steps[i];
      const [x, y] = this.plant[cup];
      const p = this.plant.ball(ball);
      if (Math.hypot(p[0] - x, p[1] - y) > GEOMETRY.cupRadius + GEOMETRY.ballRadius) return true;
    }
    return false;
  }
  /** Called at physics frequency while releasing. Detect the first empty
   * hand and interpolate the plane crossing without editing either body. */
  sample = (elapsed) => {
    const t = this.t + elapsed;
    if (this.phase === "release" && !(this.plant.contacts(this.task.ball) & 3)) {
      this.detachment = +(t - dt - this.releaseAt).toFixed(6);
      this.event("detach", this.task.ball, this.detachment, t - dt);
      this.phaseTo("flight");
    }
    const b = this.ball, c = this.cup, p = this.previousBall, q = this.previousCup;
    if (this.entryError === void 0 && b[2] <= GEOMETRY.rim && p[2] > GEOMETRY.rim) {
      const u = (p[2] - GEOMETRY.rim) / (p[2] - b[2]);
      const err = (i) => (1 - u) * (p[i] - q[i]) + u * (b[i] - c[i]);
      this.entryError = Math.hypot(err(0), err(1));
      this.event("rim", this.task.cup, this.entryError, t - (1 - u) * dt);
      this.phaseTo("settle");
    }
    this.previousBall = b;
    this.previousCup = c;
  };
  retained({ ball, cup }) {
    const [x, y, z] = this.plant.ball(ball);
    const [cx, cy] = this.plant[cup];
    return Math.hypot(x - cx, y - cy) <= GEOMETRY.clearance + 2e-3 && z >= GEOMETRY.ballRadius && z < GEOMETRY.rim - GEOMETRY.ballRadius && Math.abs(this.plant.velocity(ball)[2]) < 0.18;
  }
  settle() {
    let inCup = this.retained(this.task);
    if (this.config.twin) {
      for (let i = 0; i < this.index; i++) inCup = inCup && this.retained(this.config.steps[i]);
    }
    this.stable = inCup ? this.stable + 1 : 0;
    if (this.stable >= 51 && this.entryError < GEOMETRY.clearance + GEOMETRY.ballRadius) {
      this.event("caught", this.task.cup, this.entryError);
      if (this.index + 1 === this.config.steps.length) {
        this.phaseTo("success");
        this.result = { success: true, reason: "Ball retained for 0.5 s", error: this.entryError };
      } else {
        this.index++;
        this.begin();
      }
    } else if (this.age >= 40) {
      const [x, y] = this.ball;
      const [cx, cy] = this.cup;
      if (this.age > 145 || Math.hypot(x - cx, y - cy) > 0.11) this.fail("Missed cup");
    }
  }
  step(input) {
    return drain(this.advance(input));
  }
  *advance(input) {
    this.events = [];
    if (this.result) return this.frame();
    if (input.disturbance) this.disturb(input.disturbance);
    this.watchObstacle(input);
    if (this.route.length) {
      const s = this.route[0];
      this.setpoint = trajectory(s, ++s.k);
      if (s.k === s.ticks) this.route.shift();
    } else if (this.phase === "hover") {
      const to = this.aim, from = this.setpoint;
      const u = Math.min(1, 28e-4 / Math.max(1e-9, distance(from, to)));
      this.setpoint = from.map((f, i) => f + (to[i] - f) * u);
    }
    const dropping = this.phase === "release" || this.phase === "flight";
    invoke("Plant.tick", () => this.plant.tick(this.setpoint, this.closed, input.cup, input.barrier, dropping ? this.sample : void 0));
    this.ticks++;
    yield ["solve", this.t, this.phase, this.closed];
    if (this.earlierBallEscaped()) {
      this.fail("Earlier ball escaped");
      return this.frame();
    }
    if (this.closed) this.inspectGrip();
    if (!this.route.length) {
      if (this.phase === "approach" && this.recovering) this.reacquire();
      else if (this.phase === "approach") {
        this.phaseTo("grasp");
        this.closed = true;
      } else if (this.phase === "lift") {
        this.event("lift", this.task.ball);
        this.carry();
      } else if (this.phase === "avoid" && this.blocked) {
        if (this.config.onBlocked === "reroute" || !input.barrier && this.plant.barrier < 0.12) {
          this.blocked = false;
          this.event("clear", this.config.onBlocked);
          if (this.config.onBlocked === "reroute") this.phaseTo("hover");
          else this.carry();
        } else if (this.age > 400) this.fail("Blocked path");
      } else if (this.phase === "carry") this.phaseTo("hover");
    }
    if (this.phase === "settle") {
      invoke("settle", () => this.settle());
      yield ["settle", this.stable, this.result];
    } else if (this.phase === "hover" && this.age > 700) this.fail("No release window");
    else if (dropping && this.t - this.releaseAt > 1.5) this.fail("Ball did not cross the rim");
    if (!this.result) yield* nested("observe", this.observe(input));
    return this.frame();
  }
  dispose() {
    this.plant.dispose();
  }
};

// src/policy/expression.ts
var PolicyError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "PolicyError";
  }
};
var functions = /* @__PURE__ */ new Map([
  ["abs", [1, Math.abs]],
  ["sqrt", [1, Math.sqrt]],
  ["sign", [1, Math.sign]],
  ["min", [2, (a, b) => Math.min(a, b)]],
  ["max", [2, (a, b) => Math.max(a, b)]],
  ["hypot", [2, (a, b) => Math.hypot(a, b)]],
  ["clamp", [3, (x, lower, upper) => Math.max(lower, Math.min(x, upper))]]
]);
var operators = /* @__PURE__ */ new Map([
  ["||", [1, (a, b) => +(a !== 0 || b !== 0)]],
  ["&&", [2, (a, b) => +(a !== 0 && b !== 0)]],
  ["==", [3, (a, b) => +(a === b)]],
  ["!=", [3, (a, b) => +(a !== b)]],
  ["<", [4, (a, b) => +(a < b)]],
  ["<=", [4, (a, b) => +(a <= b)]],
  [">", [4, (a, b) => +(a > b)]],
  [">=", [4, (a, b) => +(a >= b)]],
  ["+", [5, (a, b) => a + b]],
  ["-", [5, (a, b) => a - b]],
  ["*", [6, (a, b) => a * b]],
  ["/", [6, (a, b) => a / b]],
  ["%", [6, (a, b) => a % b]]
]);
var reserved = /* @__PURE__ */ new Set(["true", "false", "constructor", "prototype", "fault", ...functions.keys()]);
function validName(name) {
  return /^[A-Za-z][A-Za-z0-9_]{0,23}$/.test(name) && !reserved.has(name);
}
function checked(n) {
  if (!Number.isFinite(n) || Math.abs(n) > 1e8) throw new PolicyError("Arithmetic out of range");
  return n;
}
function compileExpression(source, slots, budget, field) {
  if (typeof source !== "string" || !source.length || source.length > 240) {
    throw new PolicyError(`${field} needs a formula of 1–240 characters`);
  }
  const tokens = [];
  const pattern = / +|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z][A-Za-z0-9_]*|&&|\|\||[!<>=]=|[()+*/%<>,!?:-]/y;
  while (pattern.lastIndex < source.length) {
    const match = pattern.exec(source);
    if (!match) throw new PolicyError(`${field} contains an invalid symbol`);
    if (match[0][0] !== " ") tokens.push(match[0]);
  }
  budget.tokens += tokens.length;
  if (tokens.length > 96 || budget.tokens > 512) throw new PolicyError("Formula budget exceeded");
  let cursor = 0;
  const take = (expected) => {
    if (tokens[cursor++] !== expected) throw new PolicyError(`${field} expected ${expected}`);
  };
  function atom(depth2) {
    const term = tokens[cursor++];
    if (!term) throw new PolicyError(`${field} is missing an operand`);
    if (term === "(") {
      const inner = parse(0, depth2 + 1);
      take(")");
      return inner;
    }
    if (term === "-" || term === "+" || term === "!") {
      const rhs = parse(7, depth2 + 1);
      if (term === "-") return (r) => -rhs(r);
      if (term === "!") return (r) => +(rhs(r) === 0);
      return rhs;
    }
    if (term === "true" || term === "false") return () => +(term === "true");
    if (/^[.0-9]/.test(term)) {
      const value = checked(Number(term));
      return () => value;
    }
    const slot = slots.get(term);
    if (slot !== void 0) return (r) => checked(r[slot]);
    const fn = functions.get(term);
    if (!fn) throw new PolicyError(`${field} has unknown name or operand '${term.slice(0, 24)}'`);
    take("(");
    const [arity, call2] = fn;
    const a = parse(0, depth2 + 1);
    if (arity === 1) {
      take(")");
      return (r) => checked(call2(a(r), 0, 0));
    }
    take(",");
    const b = parse(0, depth2 + 1);
    if (arity === 2) {
      take(")");
      return (r) => checked(call2(a(r), b(r), 0));
    }
    take(",");
    const c = parse(0, depth2 + 1);
    take(")");
    return (r) => checked(call2(a(r), b(r), c(r)));
  }
  function parse(precedence, depth2) {
    if (depth2 > 20) throw new PolicyError("Formula nesting exceeds 20 levels");
    let lhs = atom(depth2);
    for (; ; ) {
      const symbol = tokens[cursor];
      const entry = operators.get(symbol);
      if (!entry || entry[0] < precedence) break;
      ++cursor;
      const [level, op] = entry;
      const left = lhs;
      const right = parse(level + 1, depth2 + 1);
      if (symbol === "&&") lhs = (r) => +(left(r) !== 0 && right(r) !== 0);
      else if (symbol === "||") lhs = (r) => +(left(r) !== 0 || right(r) !== 0);
      else lhs = (r) => checked(op(left(r), right(r)));
    }
    if (!precedence && tokens[cursor] === "?") {
      cursor++;
      const yes = parse(0, depth2 + 1);
      take(":");
      const no = parse(0, depth2 + 1);
      return (r) => lhs(r) !== 0 ? yes(r) : no(r);
    }
    return lhs;
  }
  const result = parse(0, 0);
  if (cursor !== tokens.length) throw new PolicyError(`${field} has extra tokens`);
  return result;
}

// src/policy/program.ts
var sensors = [
  "cupX",
  "cupY",
  "vx",
  "vy",
  "ax",
  "ay",
  "ballX",
  "ballY",
  "ballZ",
  "ballVx",
  "ballVy",
  "ballVz",
  "anchorX",
  "anchorY",
  "rim",
  "g",
  "delay",
  "clearance",
  "ready",
  "blocked",
  "elapsed",
  "attempt",
  "step",
  "swing"
];
function check(condition, message) {
  if (!condition) throw new PolicyError(message);
}
function record(input, label, allowed) {
  check(input && typeof input === "object" && !Array.isArray(input), `${label} must be an object`);
  const proto = Object.getPrototypeOf(input);
  check(proto === Object.prototype || proto === null, `Invalid ${label}`);
  if (allowed) {
    check(Object.keys(input).every((k) => allowed.includes(k)), `Unexpected key in ${label}`);
  }
  return input;
}
function decode(input) {
  if (typeof input === "string") {
    check(input.length <= 6144, "Program exceeds size limit");
    const wrapped = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(input.trim());
    try {
      input = JSON.parse(wrapped?.[1] ?? input);
    } catch {
      throw new PolicyError("Expected one JSON object");
    }
  }
  const doc = record(input, "program");
  check(doc.unsupported !== true, "Unsupported task");
  return record(doc, "program", ["steps", "let", "state", "aim", "release", "onBlocked", "retries", "height"]);
}
function formula(source) {
  check(typeof source === "string" && source.length > 0 && source.length <= 240, "Formulas must be short strings");
  return source.trim();
}
function bindings(input, label, limit) {
  const entries = Object.entries(record(input, label));
  check(entries.length <= limit, `Too many ${label} names (max ${limit})`);
  return Object.fromEntries(entries.map(([name, source]) => {
    check(validName(name), `Invalid ${label} name`);
    return [name, formula(source)];
  }));
}
function normalize(input) {
  const doc = decode(input);
  check(Array.isArray(doc.steps) && [1, 2].includes(doc.steps.length), "Use one or two transfers");
  const steps = doc.steps.map((value) => {
    const { ball, cup, motion } = record(value, "step", ["ball", "cup", "motion"]);
    check(ball === "orange" || ball === "red", "Unknown ball");
    check(cup === "blue" || cup === "white", "Unknown cup");
    if (motion !== void 0) {
      check(motion === "toss" && ball === "red" && cup === "white", "A toss requires the red ball and white cup.");
      return { ball, cup, motion };
    }
    return { ball, cup };
  });
  check(new Set(steps.map((s) => s.ball)).size === steps.length, "Each ball can be used only once");
  const { height = 0.4, onBlocked = "reroute", retries = 1 } = doc;
  check(typeof height === "number" && height >= 0.305 && height <= 0.415, "height must be 0.305–0.415 m");
  check(onBlocked === "wait" || onBlocked === "retreat" || onBlocked === "reroute", "Unknown onBlocked action");
  check(typeof retries === "number" && Number.isInteger(retries) && retries >= 0 && retries <= 2, "Use 0–2 retries");
  check(Array.isArray(doc.aim) && doc.aim.length === 2, "aim needs two expressions");
  const state = doc.state === void 0 ? {} : bindings(doc.state, "state", 4);
  return {
    steps,
    height,
    retries,
    onBlocked,
    let: bindings(doc.let, "let", 12),
    ...Object.keys(state).length ? { state } : {},
    aim: [formula(doc.aim[0]), formula(doc.aim[1])],
    release: formula(doc.release)
  };
}
function compile(program) {
  const budget = { tokens: 0 };
  const slots = /* @__PURE__ */ new Map();
  function reserve(name) {
    check(!slots.has(name), `Cannot redefine ${name}`);
    const index = slots.size;
    slots.set(name, index);
    return index;
  }
  for (const name of sensors) reserve(name);
  const states = Object.entries(program.state ?? {}).map(([name, expr]) => ({ name, expr, index: reserve(name) }));
  const locals = Object.entries(program.let).map(([name, expr]) => {
    const read = compileExpression(expr, slots, budget, name);
    return { name, read, index: reserve(name) };
  });
  const updates = states.map((s) => compileExpression(s.expr, slots, budget, s.name));
  const x = compileExpression(program.aim[0], slots, budget, "aim[0]");
  const y = compileExpression(program.aim[1], slots, budget, "aim[1]");
  const release = compileExpression(program.release, slots, budget, "release");
  const registers = new Float64Array(slots.size);
  const pending = new Float64Array(states.length);
  let step = -1;
  let attempt = -1;
  let elapsed = -1;
  function* lines(obs) {
    if (step !== obs.step || attempt !== obs.attempt || obs.elapsed < elapsed) {
      registers.fill(0);
      step = obs.step;
      attempt = obs.attempt;
    }
    elapsed = obs.elapsed;
    const vars = {};
    try {
      for (let i = 0; i < sensors.length; i++) registers[i] = +(obs[sensors[i]] ?? 0);
      for (const s of states) vars[s.name] = registers[s.index];
      for (const local of locals) {
        vars[local.name] = registers[local.index] = invoke(local.name, () => local.read(registers));
        yield [local.name, vars[local.name]];
      }
      const aimX = invoke("aim[0]", () => x(registers)), aimY = invoke("aim[1]", () => y(registers));
      yield ["aim", [aimX, aimY]];
      const open = obs.ready && !obs.blocked && invoke("release", () => release(registers)) !== 0;
      yield ["open", open, obs.ready, obs.blocked];
      for (let i = 0; i < updates.length; i++) pending[i] = invoke("update", () => updates[i](registers));
      for (let i = 0; i < states.length; i++) registers[states[i].index] = pending[i];
      if (states.length) yield ["waitTicks", pending[0]];
      return { aim: [aimX, aimY], release: open, vars };
    } catch (e) {
      if (!(e instanceof PolicyError)) throw e;
      return { aim: [obs.anchorX, obs.anchorY], release: false, vars: { fault: true } };
    }
  }
  return Object.assign((obs) => drain(lines(obs)), { lines });
}
function parsePolicy(input, previous) {
  const program = normalize(input);
  compile(program);
  if (previous) {
    const old = normalize(previous);
    check(JSON.stringify(old.steps) === JSON.stringify(program.steps), "Repair changed the mission");
    check(old.height === program.height, "Repair changed height");
    check(JSON.stringify(old).replaceAll(" ", "") !== JSON.stringify(program).replaceAll(" ", ""), "Unchanged repair");
  }
  return program;
}
function compilePolicy(program) {
  return compile(normalize(program));
}

// src/policy/examples.ts
var classicPolicy = {
  steps: [{ ball: "orange", cup: "blue" }],
  height: 0.4,
  retries: 1,
  onBlocked: "reroute",
  let: {
    x: "cupX",
    y: "cupY",
    miss: "hypot(ballX - x, ballY - y)"
  },
  aim: ["anchorX", "anchorY"],
  release: "miss <= 0.01"
};
var predictivePolicy = {
  ...classicPolicy,
  steps: [{ ball: "orange", cup: "blue" }],
  aim: ["anchorX", "anchorY"],
  let: {
    flight: "sqrt(2 * max(0, ballZ - rim) / g)",
    t: "delay + flight",
    x: "cupX + vx * t",
    y: "cupY + vy * t",
    miss: "hypot(ballX - x, ballY - y)"
  },
  release: "miss <= 0.01"
};

// experiments/learning.json
var learning_default = {
  time: "2026-12-30T12:20:15.918Z",
  scenario: {
    seed: 23897,
    track: "line",
    speed: 0.5,
    phase: 0.78,
    direction: 1,
    center: [
      0.46,
      0
    ],
    stands: [
      [
        0,
        0
      ],
      [
        0,
        0
      ]
    ],
    events: []
  },
  request: {
    task: "Drop the orange ball into the moving blue cup.",
    previous: {
      steps: [
        {
          ball: "orange",
          cup: "blue"
        }
      ],
      height: 0.4,
      retries: 1,
      onBlocked: "reroute",
      let: {
        x: "cupX",
        y: "cupY",
        miss: "hypot(ballX - x, ballY - y)"
      },
      aim: [
        "anchorX",
        "anchorY"
      ],
      release: "miss <= 0.01"
    },
    failure: {
      reason: "Missed cup",
      failedStep: 0,
      distanceAtRim: 0.10861,
      events: [
        [
          "grasp",
          0.74,
          0.04969
        ],
        [
          "lift",
          1.23,
          "orange"
        ],
        [
          "release",
          3.23,
          "orange"
        ],
        [
          "detach",
          3.233,
          3e-3
        ],
        [
          "rim",
          3.46934,
          0.10861
        ],
        [
          "miss",
          3.86,
          0.10861
        ]
      ],
      nearestWhileHolding: {
        at: 3.23,
        cup: [
          0.46,
          -844e-5
        ],
        v: [
          0,
          0.49965
        ],
        a: [
          0,
          0.03859
        ],
        ball: [
          0.46014,
          0,
          0.40054
        ],
        velocity: [
          0,
          0,
          -3e-5
        ],
        openingDelay: 3e-3,
        rim: 0.12,
        clearance: 0.045,
        anchor: [
          0.46,
          0
        ]
      },
      release: {
        at: 3.23,
        cup: [
          0.46,
          -844e-5
        ],
        v: [
          0,
          0.49965
        ],
        a: [
          0,
          0.03859
        ],
        ball: [
          0.46014,
          0,
          0.40054
        ],
        velocity: [
          0,
          0,
          -3e-5
        ],
        openingDelay: 3e-3,
        rim: 0.12,
        clearance: 0.045,
        anchor: [
          0.46,
          0
        ]
      },
      rimCrossing: {
        at: 3.47,
        cup: [
          0.46,
          0.10892
        ],
        v: [
          0,
          0.46621
        ],
        a: [
          0,
          -0.2995
        ],
        ball: [
          0.45991,
          0,
          0.11845
        ],
        velocity: [
          -95e-5,
          0,
          -2.34766
        ],
        openingDelay: 3e-3,
        rim: 0.12,
        clearance: 0.045,
        anchor: [
          0.46,
          0
        ]
      }
    }
  },
  repair: {
    source: "model",
    model: "@cf/qwen/qwen3.8-27b",
    attempts: 1,
    elapsedMs: 5608,
    policy: {
      steps: [
        {
          ball: "orange",
          cup: "blue"
        }
      ],
      height: 0.4,
      retries: 1,
      onBlocked: "reroute",
      let: {
        h: "max(0.0, ballZ - rim)",
        t: "delay + sqrt(2.0 * h / g)",
        x: "cupX + vx * t + 0.5 * ax * t * t",
        y: "cupY + vy * t + 0.5 * ay * t * t",
        miss: "hypot(ballX - x, ballY - y)"
      },
      aim: [
        "anchorX",
        "anchorY"
      ],
      release: "miss <= 0.01"
    }
  },
  wallMs: 6544,
  validationMs: 1857,
  tests: {
    pairs: [
      {
        name: "Same input",
        before: {
          success: false,
          reason: "Missed cup",
          error: 0.10861203314531252
        },
        after: {
          success: true,
          reason: "Ball retained for 0.5 s",
          error: 0.013763582034383163
        }
      },
      {
        name: "Stationary",
        before: {
          success: true,
          reason: "Ball retained for 0.5 s",
          error: 20947727226042833e-20
        },
        after: {
          success: true,
          reason: "Ball retained for 0.5 s",
          error: 20947727226042833e-20
        }
      },
      {
        name: "New starting point",
        before: {
          success: false,
          reason: "Missed cup",
          error: 0.12441020583589821
        },
        after: {
          success: true,
          reason: "Ball retained for 0.5 s",
          error: 0.011317007237165317
        }
      },
      {
        name: "Opposite direction",
        before: {
          success: false,
          reason: "Missed cup",
          error: 0.12321532328591984
        },
        after: {
          success: true,
          reason: "Ball retained for 0.5 s",
          error: 0.01184870674085601
        }
      },
      {
        name: "Curved path",
        before: {
          success: false,
          reason: "Missed cup",
          error: 0.10382504783809456
        },
        after: {
          success: true,
          reason: "Ball retained for 0.5 s",
          error: 0.010967419878427082
        }
      },
      {
        name: "Raised barrier",
        before: {
          success: false,
          reason: "Missed cup",
          error: 0.10486095683866276
        },
        after: {
          success: true,
          reason: "Ball retained for 0.5 s",
          error: 0.008936758140388934
        }
      }
    ],
    accepted: true
  }
};

// src/policy/toss.ts
function tossPolicy(steps, options = {}) {
  const drop = learning_default.repair.policy;
  return parsePolicy({
    ...drop,
    ...options,
    steps,
    let: {
      h: drop.let.h,
      line: "swing ? max(0.20,anchorY) : anchorY",
      vz0: "1.21",
      flight: "(vz0 + sqrt(vz0 * vz0 + 2 * g * (0.353 - rim))) / g",
      t: "swing ? swing + delay + flight : " + drop.let.t,
      w2: "(vy * vy - ay * (cupY - anchorY)) / (0.295 * 0.295)",
      drift: "w2 * t * t * t * (vy / 6 + ay * t / 24)",
      x: drop.let.x,
      y: drop.let.y + " - (swing ? drift : 0)",
      miss: "swing ? abs(line - y) : " + drop.let.miss
    },
    aim: ["anchorX", "line"],
    release: "miss <= 0.01 && (!swing || abs(ay) < 1.7)"
  });
}

// src/policy/local.ts
var moving = learning_default.repair.policy;
var stationary = {
  ...moving,
  let: { t: "delay + sqrt(2 * max(0, ballZ - rim) / g)", x: "cupX", y: "cupY", miss: "hypot(ballX - x, ballY - y)" }
};

// src/lab/track.ts
var isDisturbance = (e) => e.kind === "nudge" || e.kind === "slip";
var initialScenario = () => ({
  seed: 23897,
  track: "line",
  speed: 0.5,
  phase: 0.78,
  direction: 1,
  center: [0.46, 0],
  stands: [[0, 0], [0, 0]],
  events: []
});
var clamp2 = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
var A = 0.295;
function spline(sketch, u) {
  const v = (u + 1) * 0.5 * (sketch.length - 1);
  const i = Math.floor(v), q = v - i;
  const k = (j) => sketch[clamp2(i + j, 0, sketch.length - 1)];
  return ((1 - q) ** 3 * k(-1) + (4 - 6 * q * q + 3 * q ** 3) * k(0) + (1 + 3 * q + 3 * q * q - 3 * q ** 3) * k(1) + q ** 3 * k(2)) / 6;
}
function at(s, u) {
  let x = s.center[0];
  if (s.track === "wave") x += 0.036 * Math.sin(Math.PI * u);
  if (s.track === "bend") x += 0.043 * (1 - Math.cos(Math.PI * u)) * 0.5;
  if (s.track === "draw" && s.sketch?.length) x += spline(s.sketch, u) / 1e3;
  return [clamp2(x, GEOMETRY.xMin, GEOMETRY.xMax), s.center[1] + A * u];
}
function pathPoints(s) {
  return s.track === "still" ? [] : Array.from({ length: 91 }, (_, i) => at(s, 1 - i / 45));
}
var Drive = class {
  constructor(scene) {
    this.scene = scene;
    this.phase = scene.phase;
    this.sign = scene.direction;
    this.rate = this.speed = scene.speed;
    this.previous = this.start();
  }
  phase;
  speed;
  rate;
  sign;
  previous;
  velocity = [0, 0];
  barrier = false;
  tick = 0;
  index = 0;
  start() {
    return at(this.scene, this.scene.track === "still" ? 0 : Math.sin(this.phase));
  }
  next() {
    const s = this.scene;
    this.tick++;
    let disturbance;
    while (s.events[this.index] && s.events[this.index].tick <= this.tick) {
      const e = s.events[this.index++];
      if (e.kind === "barrier") this.barrier = e.up;
      if (isDisturbance(e)) disturbance = e.kind;
      if (e.kind === "speed") this.speed = e.speed;
      if (e.kind === "reverse") this.sign = this.sign === 1 ? -1 : 1;
    }
    if (this.tick === 1) this.rate *= s.direction;
    this.rate += clamp2(this.sign * this.speed - this.rate, -0.034, 0.034);
    this.phase += this.rate / (100 * A);
    const cup = this.start();
    const velocity = [(cup[0] - this.previous[0]) * 100, (cup[1] - this.previous[1]) * 100];
    const acceleration = this.tick === 1 ? [0, 0] : [
      (velocity[0] - this.velocity[0]) * 100,
      (velocity[1] - this.velocity[1]) * 100
    ];
    this.previous = cup;
    this.velocity = velocity;
    const input = { cup, velocity, acceleration, barrier: this.barrier };
    if (disturbance) input.disturbance = disturbance;
    return input;
  }
};
function rng(seed) {
  return () => {
    let x = seed += 1831565813;
    x = Math.imul(x ^ x >>> 15, x | 1);
    x ^= x + Math.imul(x ^ x >>> 7, x | 61);
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}
function challenge(seed, track) {
  const r = rng(seed);
  const d = (n) => Math.round(n * 1e4) / 1e4;
  const jitter = (limit) => d((2 * r() - 1) * limit);
  const ring2 = () => [d(4e-3 + jitter(5e-3)), jitter(9e-3)];
  const s = initialScenario();
  s.seed = seed;
  s.track = track ?? ["line", "bend", "wave"][Math.floor(3 * r())];
  s.direction = r() < 0.5 ? 1 : -1;
  s.speed = d(0.28 + 0.35 * r());
  s.phase = d(r() * 2 * Math.PI);
  s.center = [d(0.46 + jitter(8e-3)), jitter(0.023)];
  s.stands = [ring2(), ring2()];
  return s;
}

// src/lab/experiment.ts
var Run = class {
  constructor(sim, spec, override) {
    this.sim = sim;
    this.spec = spec;
    const { scenario: s, policy: p } = spec;
    this.drive = new Drive(s);
    const config = {
      anchor: at(s, 0),
      start: this.drive.start(),
      steps: p.steps,
      height: p.height ?? 0.4,
      twin: s.twin,
      seed: s.seed,
      onBlocked: p.onBlocked ?? "reroute",
      retries: p.retries ?? 1,
      offset: { orange: s.stands[0], red: s.stands[1] }
    };
    this.frame = sim.reset(config, override ?? compilePolicy(p));
  }
  drive;
  frame;
  next() {
    return drain(this.advance());
  }
  *advance() {
    if (this.frame.result) return this.frame;
    const input = invoke("Drive.next", () => this.drive.next());
    yield ["drive", input];
    this.frame = yield* nested("Episode.step", this.sim.advance(input));
    if (this.frame.t >= 32 && !this.frame.result) {
      this.frame = { ...this.frame, phase: "failure", result: { success: false, reason: "Trial timed out" } };
    }
    return this.frame;
  }
  finish(record2) {
    record2?.push(this.frame);
    while (!this.frame.result) {
      const frame2 = this.next();
      record2?.push(frame2);
    }
    return this.frame.result;
  }
};
function validateScenes(s, policy) {
  const straight = challenge((s.seed ^ 43405) >>> 0, "line");
  const bend = challenge((s.seed ^ 49723) >>> 0, "bend");
  const blocked = challenge((s.seed ^ 30570) >>> 0, "line");
  const toss = policy?.steps.some((step) => step.motion === "toss");
  const whiteOnly = toss && policy?.steps.length === 1;
  if (s.twin || toss) straight.twin = bend.twin = blocked.twin = true;
  const parked = { ...straight, track: "still", speed: 0, twin: toss ? false : straight.twin };
  if (whiteOnly) bend.events = [{ tick: 143, kind: "reverse" }];
  blocked.events = whiteOnly ? [{ tick: 116, kind: "speed", speed: 0.59 }] : [{ tick: 99, kind: "barrier", up: true }, { tick: 198, kind: "barrier", up: false }];
  return [
    ["Same input", s],
    ["Stationary", parked],
    ["New starting point", straight],
    ["Opposite direction", { ...straight, direction: straight.direction === 1 ? -1 : 1 }],
    [whiteOnly ? "Direction change" : "Curved path", bend],
    [whiteOnly ? "Speed change" : "Raised barrier", blocked]
  ];
}
function* evaluateRepair(sim, spec, candidate, onPair, record2) {
  const original = parsePolicy(spec.policy);
  const proposed = parsePolicy(candidate);
  if (JSON.stringify(original.steps) !== JSON.stringify(proposed.steps)) throw new PolicyError("Repair changed the mission");
  if (original.height !== proposed.height) throw new PolicyError("Repair changed height");
  const pairs = [];
  for (const [index, [name, scenario]] of validateScenes(spec.scenario, original).entries()) {
    const before = invoke("Run.finish · before", () => new Run(sim, { scenario, policy: original }).finish());
    const after = invoke("Run.finish · after", () => new Run(sim, { scenario, policy: proposed }).finish(index === 0 ? record2 : void 0));
    const pair = { name, before, after };
    onPair?.(pair);
    pairs.push(pair);
    yield ["pair", pair, index];
  }
  const accepted = !pairs[0].before.success && pairs[0].after.success && pairs.every((p) => !p.before.success || p.after.success);
  return { pairs, accepted };
}

// src/policy/practice.ts
function practicePolicy(steps = [{ ball: "red", cup: "white", motion: "toss" }]) {
  const drop = learning_default.repair.policy;
  return parsePolicy({
    ...drop,
    steps,
    let: {
      h: drop.let.h,
      line: "swing ? max(0.20,anchorY) : anchorY",
      vz0: "1.12",
      flight: "(vz0 + sqrt(vz0 * vz0 + 2 * g * (0.36 - rim))) / g",
      t: "swing ? swing + delay + flight : " + drop.let.t,
      x: drop.let.x,
      y: drop.let.y,
      miss: "swing ? abs(line - y) : " + drop.let.miss
    },
    aim: ["anchorX", "line"],
    release: "miss <= 0.01 && (!swing || abs(ay) < 1.7)"
  });
}
function isPractice(p) {
  return JSON.stringify(parsePolicy(p)) === JSON.stringify(practicePolicy(p.steps));
}

// src/sim/learn.ts
var median = (xs) => {
  const a = xs.slice().sort((l, r) => l - r);
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) * 0.5;
};
var round = (x, places) => Number(x.toFixed(places));
function* learnThrow(before, log) {
  const last = log.at(-1);
  if (last?.result?.reason !== "Missed cup" || before.steps[last.step]?.motion !== "toss") return null;
  if (last.result.success || !isPractice(before)) return null;
  const events = log.flatMap((f) => f.events).filter((e) => e.step === last.step);
  const start = events.find((e) => e.type === "swing");
  const out = events.find((e) => e.type === "detach");
  if (!start || !out || out.t <= start.t) return null;
  const flight = log.filter((f) => f.step === last.step && f.observation && f.phase === "flight" && f.t >= out.t && f.t <= out.t + 0.08);
  if (flight.length < 5) return null;
  const launchVz = round(median(flight.map((f) => {
    const o = f.observation;
    return o.ballVz + o.g * (f.t - out.t);
  })), 3);
  const launchZ = round(median(flight.map((f) => {
    const o = f.observation, dt2 = f.t - out.t;
    return o.ballZ - launchVz * dt2 + 0.5 * o.g * dt2 * dt2;
  })), 4);
  yield ["launch", launchVz, launchZ, flight.length];
  const trace = log.filter((f) => f.step === last.step && f.t < start.t && f.observation);
  const cut = Math.floor(trace.length / 2);
  const estimates = [];
  for (let i = 1; i < cut; i++) {
    const dt2 = trace[i].t - trace[i - 1].t;
    const { cupY, anchorY, vy, ay } = trace[i].observation;
    const z = cupY - anchorY;
    if (dt2 <= 0 || Math.abs(z - vy * dt2) < 0.015 || Math.abs(ay) < 0.01) continue;
    const w2 = -ay / (z - vy * dt2);
    if (w2 <= 0 || w2 * dt2 * dt2 >= 1) continue;
    estimates.push(Math.sqrt(vy * vy / w2 + (z - 0.5 * dt2 * vy) ** 2 / (1 - 0.25 * dt2 * dt2 * w2)));
  }
  if (estimates.length < 32) return null;
  const amplitude = round(median(estimates), 4);
  const noise = median(estimates.map((a) => Math.abs(a - amplitude)));
  if (!Number.isFinite(amplitude) || amplitude < 0.01 || noise > amplitude * 0.05) return null;
  yield ["amplitude", amplitude, estimates.length];
  const candidates = [parsePolicy(before)];
  for (const order of [2, 3, 4, 5, 6]) {
    const { h, line, t, x, y, miss } = before.let;
    const terms = ["vy / 6", "ay * t / 24", "-w2 * vy * t * t / 120", "-w2 * ay * t * t * t / 720"];
    const correction = terms.slice(0, order - 2).join(" + ").replaceAll("+ -", "- ");
    const dynamics = order < 3 ? {} : {
      w2: `(vy * vy - ay * (cupY - anchorY)) / (${amplitude} * ${amplitude})`,
      drift: `w2 * t * t * t * (${correction})`
    };
    candidates.push(parsePolicy({
      ...before,
      let: {
        h,
        line,
        vz0: String(launchVz),
        flight: `(vz0 + sqrt(vz0 * vz0 + 2 * g * (${launchZ} - rim))) / g`,
        t,
        ...dynamics,
        x,
        y: y + (order < 3 ? "" : " - (swing ? drift : 0)"),
        miss
      }
    }));
  }
  const reference = compilePolicy(candidates[1])(trace[0].observation).vars?.t;
  if (typeof reference !== "number" || !Number.isFinite(reference)) return null;
  const checks = [];
  for (const frame2 of trace.slice(cut)) {
    const future = frame2.t + reference;
    const j = trace.findIndex((f) => f.t >= future);
    if (j < 1) break;
    const a = trace[j - 1], b = trace[j];
    const u = (future - a.t) / (b.t - a.t);
    checks.push({ o: frame2.observation, y: (1 - u) * a.observation.cupY + u * b.observation.cupY });
  }
  if (checks.length < 20) return null;
  const forecasts = [];
  for (const [i, policy] of candidates.entries()) {
    const act = invoke("compilePolicy", () => compilePolicy(policy));
    const squares = checks.map(({ o, y }) => (Number(act(o).vars?.y) - y) ** 2);
    const rmseMm = round(1e3 * Math.sqrt(squares.reduce((a, b) => a + b) / checks.length), 3);
    forecasts.push({ order: i === 0 ? 2 : i + 1, rmseMm });
    yield ["forecast", i, rmseMm, checks.length];
  }
  if (forecasts.some((f) => !Number.isFinite(f.rmseMm))) return null;
  let chosen = 0;
  for (let i = 1; i < candidates.length; i++) {
    if (forecasts[i].rmseMm + 1 < forecasts[chosen].rmseMm) chosen = i;
  }
  if (!chosen || forecasts[chosen].rmseMm > 0.8 * forecasts[0].rmseMm) return null;
  return {
    policy: invoke("parsePolicy", () => parsePolicy(candidates[chosen], before)),
    fit: { chosen, observations: estimates.length, windows: checks.length, amplitude, launchZ, launchVz, forecasts: forecasts.slice() }
  };
}

// src/lab/fixedWait.ts
function waitAfterTrigger(policy, ticks = 14) {
  if (!Number.isSafeInteger(ticks) || ticks < 0) throw new RangeError("Expected a nonnegative integer tick count");
  const p = parsePolicy(policy);
  if (!ticks || !p.steps.some((step) => step.motion === "toss")) return p;
  if (Object.hasOwn(p.state ?? {}, "waitTicks") || Object.hasOwn(p.let, "waitTicks")) {
    throw new Error("waitTicks is already in use");
  }
  return parsePolicy({
    ...p,
    state: {
      ...p.state,
      waitTicks: `waitTicks ? min(${ticks}, waitTicks + 1) : (swing && ready && !blocked && (${p.release}) ? 1 : 0)`
    },
    release: `swing ? waitTicks >= ${ticks} : (${p.release})`
  });
}
export {
  Episode,
  Plant,
  Run,
  drain,
  evaluateRepair,
  learnThrow,
  parsePolicy,
  pathPoints,
  practicePolicy,
  tossPolicy,
  waitAfterTrigger
};
