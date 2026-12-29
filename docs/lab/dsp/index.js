// CartPole in Landajuela et al. (ICML 2021), table 1. The controller and
// environment are kept separate. The stepper follows the continuous-action
// environment in dso-org/deep-symbolic-optimization, revision 8348d5b.
const source = 'https://proceedings.mlr.press/v139/landajuela21a/landajuela21a.pdf#page=6';
const duration = 1000, dt = .02, angleLimit = Math.PI / 15, rail = 2.4;
const degrees = a => a * 180 / Math.PI;
const policies = [
  {label:'DSP', kp:10, kd:1, raw:'a₁ = 10s₃ + s₄'},
  {label:'DSPo', kp:10.03, kd:.45, raw:'a₁ = 10.03s₃ + 0.45s₄'}
];
const lines = ({kp, kd}) => [
  'x, v, theta, omega = state',
  'tilt = ' + kp + ' * theta',
  'damping = ' + kd + ' * omega',
  'a = tilt + damping',
  'force = 30 * clip(float32(a), -1, 1)',
  'state = cartpole_step(state, force, 0.02)',
  'steps += 1',
  'done = outside_limits(state) or steps >= 1000'
];

export function initialize() {
  // One repeatable point within the published uniform reset bounds.
  return {state: [0, .018, .049, .027], steps:0, force:0, kick:0, history: [.049]};
}

function step([x, v, theta, omega], force) {
  const s = Math.sin(theta), c = Math.cos(theta);
  const accel = (force + .05 * s * omega * omega) / 1.1;
  const angular = (9.8 * s - accel * c) / (.5 * (4 / 3 - .1 * c * c / 1.1));
  return [x + dt * v, v + dt * (accel - .05 * angular * c / 1.1),
          theta + dt * omega, omega + dt * angular];
}

function outside([x, , theta]) {
  return Math.abs(x) > rail || Math.abs(theta) > angleLimit;
}

const fmt = v => Math.abs(v) < 1e-4 ? '0.0000' : v.toFixed(4);

export function* update(s, variant = 0) {
  if (s.done) return true;
  if (s.kick) {
    s.state[3] += s.kick;
    s.disturbed = true;
    s.kick = 0;
  }
  const [, , theta, omega] = s.state;
  yield {line: 0, value: fmt(theta) + ', ' + fmt(omega)};
  const tilt = policies[variant].kp * theta;
  yield {line: 1, value: fmt(tilt)};
  const damping = policies[variant].kd * omega;
  yield {line: 2, value: fmt(damping)};
  const a = tilt + damping;
  yield {line: 3, value: fmt(a)};
  s.force = 30 * Math.max(-1, Math.min(1, Math.fround(a)));
  yield {line: 4, value: fmt(s.force) + ' N'};
  s.state = step(s.state, s.force);
  s.history.push(s.state[2]);
  yield {line: 5, value: 'x = ' + fmt(s.state[0]) + ' m'};
  s.steps++;
  yield {line: 6, value: String(s.steps)};
  s.failed = outside(s.state);
  s.done = s.failed || s.steps === duration;
  yield {line: 7, value: s.done ? 'True' : 'False'};
  return s.done;
}

function unpowered(s) {
  if (s.done) return;
  s.state = step(s.state, 0);
  s.history.push(s.state[2]);
  s.steps++;
  s.done = outside(s.state) || s.steps >= duration;
}

const accent = '#ff6635', white = '#f0f3ed', dim = '#b2bbb2';
function plot(canvas, s, ref, tr) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (w < 50 || h < 50) return;
  const ratio = Math.max(2, devicePixelRatio);
  canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext('2d'); ctx.scale(ratio, ratio);
  const narrow = w < 430, font = narrow ? 11 : 13;
  function text(value, x, y, color = dim, align = 'left') {
    ctx.font = '500 ' + font + 'px ui-monospace, "SFMono-Regular", Consolas, monospace';
    ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }
  function box(x, y, width, height, color, r = 0) {
    ctx.beginPath(); ctx.roundRect(x, y, width, height, r); ctx.fillStyle = color; ctx.fill();
  }
  function dot(x, y, r, color) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fillStyle = color; ctx.fill();
  }
  const floor = h * .59, dimX = Math.min(w / 5.35, (floor - 34) / 1.28);
  const X = v => w / 2 + dimX * v;
  const left = X(-rail), right = X(rail);
  const railY = floor + 4;
  for (let i = -12; i <= 12; i++) {
    const x = X(i / 5), major = !(i % 4);
    if (major) box(x, 24, 1, floor - 24, '#252b27');
    box(x, railY, 1, major ? 8 : 4, '#707870');
  }
  box(left, floor, right - left, 2, '#97a198');
  for (const x of [left, right]) box(x - 1, floor - 8, 2, 16, accent);
  text('−2.4 m', left - 6, floor + 23);
  text('0', w / 2, floor + 23, dim, 'center');
  text('+2.4 m', right + 6, floor + 23, dim, 'right');

  function cart([position, , theta], ghost) {
    const x = X(position), scale = dimX, width = Math.max(31, scale * .5);
    const r = width * .135, axle = floor - r * 2.7;
    const tipX = x + scale * Math.sin(theta), tipY = axle - scale * Math.cos(theta);
    ctx.save(); ctx.globalAlpha = ghost ? .35 : 1;
    if (!ghost) {
      ctx.strokeStyle = '#8d958b'; ctx.setLineDash([3, 4]); ctx.lineWidth = .8;
      for (const a of [angleLimit, -angleLimit]) {
        ctx.beginPath(); ctx.moveTo(x, axle);
        ctx.lineTo(x + scale * Math.sin(a), axle - scale * Math.cos(a)); ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    for (const direction of [-1, 1]) {
      const wheelX = x + .29 * width * direction, wheelY = floor - r;
      dot(wheelX, wheelY, r, '#c3cac3'); dot(wheelX, wheelY, .71 * r, '#333b36');
      const turn = position * scale / r;
      dot(wheelX + r * .42 * Math.cos(turn), wheelY + r * .42 * Math.sin(turn), .18 * r, white);
    }
    box(x - width / 2, axle - width * .15, width, width * .3, white, 3);
    box(x - .4 * width, axle - width * .1, width * .8, width * .1, '#b1bdb3', 1);
    ctx.strokeStyle = ghost ? dim : accent; ctx.lineWidth = Math.max(5, scale * .075); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, axle); ctx.lineTo(tipX, tipY); ctx.stroke();
    dot(tipX, tipY, Math.max(4, scale * .065), ghost ? dim : '#ffa87e');
    dot(x, axle, r * .95, '#263129'); dot(x, axle, r * .43, white);
    ctx.restore();
  }
  cart(ref.state, true); cart(s.state, false);
  const message = s.failed ? tr('Outside limits', '越界') : s.done ? tr('Balanced', '保持平衡') :
    s.disturbed ? tr('Perturbed', '受扰动') : tr('CartPole', '倒立摆');
  text(message + ' · ' + s.steps + '/1000', 0, 10, s.failed ? accent : white);
  text((Math.abs(s.force) < .005 ? 0 : s.force).toFixed(2) + ' N', w, 10, accent, 'right');

  const yTop = floor + 37, yBottom = h - 8;
  const baseline = (yTop + yBottom) / 2, height = (yBottom - yTop) / 2;
  const start = narrow ? 38 : 44;
  for (const j of [-1, 0, 1]) {
    const y = baseline - height * j;
    box(start, y, w - start, 1, j ? '#343b35' : '#535c55');
    text((j > 0 ? '+' : '') + j * 12 + '°', start - 6, y, dim, 'right');
  }
  const max = Math.max(90, s.history.length - 1);
  function trace(values, color) {
    ctx.beginPath();
    let x, y;
    values.forEach((v, i) => {
      x = start + (w - start - 5) * i / max;
      y = baseline - v * height / angleLimit;
      if (!i) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.stroke();
    dot(x, y, 3, color);
  }
  trace(ref.history, '#9da7a0'); trace(s.history, accent);
  if (ref.done) text(tr('Unpowered', '无控制') + ' · ' + (dt * ref.steps).toFixed(2) + ' s', w - 2, yTop + font * .65, dim, 'right');
}

export async function load({view, zh, restart}) {
  const tr = (a, b) => zh ? b : a;
  const root = document.createElement('div');
  root.className = 'hp-dsp';
  root.innerHTML = '<style>' +
    '.hp-dsp{width:100%;height:100%;padding:16px;display:flex;box-sizing:border-box;flex-direction:column;gap:12px;background:#171917}' +
    '.hp-dsp canvas{width:100%;flex:1 1 0;min-height:0;display:block}' +
    '.hp-dsp .dsp-toolbar{display:flex;gap:5px;flex-wrap:wrap}' +
    '.hp-dsp button{font:500 13px/1 Geist,system-ui,sans-serif;cursor:pointer;border:1px solid #545b54;padding:9px 10px;border-radius:6px;background:#232823;color:#eff3ed;white-space:nowrap}' +
    '.hp-dsp button:nth-child(2){margin-right:auto}.hp-dsp button:hover{background:#3a423a}' +
    '.hp-dsp button[aria-pressed=true]{color:#171917;background:#f1f3ee;border-color:#f1f3ee}' +
    '</style><div class="dsp-toolbar"><button>DSP</button><button>DSPo</button>' +
    '<button>' + tr('Tilt left', '左倾') + '</button><button>' + tr('Tilt right', '右倾') + '</button></div>' +
    '<canvas></canvas>';
  view.replaceChildren(root);
  const canvas = root.querySelector('canvas');
  const buttons = [...root.querySelectorAll('button')];
  let s, ref, variant = 0, dirty = true;
  function reset() {
    s = initialize(); ref = initialize(); dirty = true;
    buttons.slice(0, 2).forEach((b, i) => b.setAttribute('aria-pressed', i === variant));
  }
  function draw() {
    if (!dirty) return;
    dirty = false;
    plot(canvas, s, ref, tr);
    canvas.setAttribute('aria-label', policies[variant].label + ' · ' + s.steps + '/1000 · ' + degrees(s.state[2]).toFixed(2) + '°');
  }
  const obs = new ResizeObserver(() => {dirty = true; draw();});
  obs.observe(canvas);
  buttons.slice(0, 2).forEach((button, i) => button.onclick = () => {
    variant = i; reset();
    api.lines = lines(policies[i]); api.raw = policies[i].raw;
    restart();
  });
  buttons.slice(2).forEach((button, i) => {
    const delta = i ? .60 : -.60;
    button.title = tr('Change angular velocity by ', '角速度变化 ') + delta + ' rad/s';
    button.onclick = () => {
      // If the viewer stopped just after integration, account for that
      // completed step before restarting the iterator with an impulse.
      s.steps = s.history.length - 1;
      if (s.steps >= duration || outside(s.state)) reset();
      s.kick += delta;
      restart();
    };
  });
  reset(); draw();
  const api = {
    dt, source, raw: policies[variant].raw, lines: lines(policies[variant]), draw, reset,
    *tick() {
      for (const event of update(s, variant)) {
        if (event.line === 5) unpowered(ref);
        dirty = true; yield event;
      }
      return s.done;
    },
    readout: () => [
      [tr('Cart', '小车'), s.state[0].toFixed(3) + ' m'],
      [tr('Angle', '杆角'), (Math.abs(s.state[2]) < 1e-5 ? 0 : degrees(s.state[2])).toFixed(2) + '°']
    ],
    time: () => (dt * s.steps).toFixed(2) + ' s',
    destroy() { obs.disconnect(); root.remove(); }
  };
  return api;
}
