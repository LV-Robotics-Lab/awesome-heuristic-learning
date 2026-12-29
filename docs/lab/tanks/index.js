import {referenceFile} from '../reference.js';
import {parseNotebook, start, step, rmse, linesFor, revision, source} from './engine.js?v=weights';
import {uVal, yVal} from './measurements.js';

const style = '.hp-tanks';
const css = [
  ['', 'display:flex;flex-direction:column;padding:16px 16px 10px;gap:8px;box-sizing:border-box;width:100%;height:100%;color:#f2f0ec;background:#171917;container-type:inline-size'],
  [' canvas', 'display:block;width:100%;flex:1 1 0;min-height:0'],
  [' .tank-tools', 'display:flex;align-items:center;gap:10px'],
  [' button', 'font:500 13px/1.1 Geist,system-ui,sans-serif;border:1px solid #515651;border-radius:6px;padding:8px 10px;cursor:pointer;color:#f2f0ec;background:#242724;white-space:nowrap'],
  [' button:hover', 'background:#343734'],
  [' input', 'flex:1 1 40px;min-width:20px;accent-color:#ff6538;cursor:pointer'],
  [' a', 'color:#b6bcb7;font:12px/1.3 Geist,system-ui,sans-serif;align-self:center;text-decoration:underline;text-underline-offset:2px;text-decoration-color:#666b65'],
  [' a:hover','color:#f2f0ec']
].map(([suffix, body]) => style + suffix + '{' + body + '}').join('\n');

const end = uVal.length - 1, begin = 50;
const orange = '#ff673a', soft = '#b5bbb4', white = '#f1f3ee', inputColor = '#a4cac6';
const phase = new Float64Array(uVal.length);
for (let i = begin; i <= end; ++i) phase[i] = phase[i - 1] + uVal[i] * .45;

// Schematic of the benchmark plumbing. Only the lower outlet has a measured
// signal. The white fill and orange mark share a voltage scale, not a depth
// scale. The input animates the pump, with no assumed physical flow rate.
function apparatus(c, text, tr, width, top, height, u, measured, predicted, phase) {
  const s = Math.min(width / 147, (height - 17) / 226);
  if (s <= 0) return;
  const cx = width * .5, cy = top + (height - 17) * .5;
  text(tr('Schematic', '装置示意图'), cx, top + height - 5, soft, s < .88 ? 10 : 12, 'center');
  c.save();
  c.translate(cx - 73 * s, cy - 113 * s); c.scale(s, s);
  c.lineJoin = 'round'; c.lineCap = 'round';
  const stroke = (d, color, size = 1.5) => {
    c.strokeStyle = color; c.lineWidth = size; c.stroke(new Path2D(d));
  };
  const fill = (d, color) => { c.fillStyle = color; c.fill(new Path2D(d)); };
  const circle = (x, y, r, fill, edge) => {
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill; c.fill();
    if (edge) { c.strokeStyle = edge; c.lineWidth = 1.8; c.stroke(); }
  };
  // Reservoir, return path, drive pipe and impeller.
  const pipe = 'M21 212V16Q21 7 30 7H63Q71 7 71 15V22';
  stroke(pipe, '#91a49f', 8);
  stroke(pipe, '#2b423f', 5);
  c.setLineDash([6, 10]); c.lineDashOffset = -phase;
  stroke(pipe, inputColor, 2.7); c.setLineDash([]);
  c.save(); c.translate(21, 112); c.rotate(phase / 16);
  circle(0, 0, 16, '#1d3230', inputColor);
  for (let j = 0; j < 4; ++j) {
    c.rotate(Math.PI / 2);
    fill('M0 -2Q-1 -13 6 -11Q9 -10 8 -6Q4 -6 2 0Z', inputColor);
  }
  circle(0, 0, 2.2, '#e1f6ee'); c.restore();
  stroke('M6 201V216Q6 221 11 221H128Q133 221 133 216V201', '#98a9a5', 2);
  fill('M8 209H131V219H8Z', '#739b9555');
  stroke('M8 209H131', inputColor, 1.3);
  // Open tanks with narrow drains. No level is drawn for the upper tank.
  for (const [x, y, bottom] of [[43, 33, 86], [53, 112, 183]]) {
    const wall = 'M' + x + ' ' + y + 'V' + (bottom - 6) + 'q0 6 6 6h19v6h8v-6h19q6 0 6 -6V' + y;
    fill(wall, '#212723');
    stroke(wall, '#c2c7c0', 2);
    stroke('M' + (x - 3) + ' ' + y + 'h7m51 0h7', '#d5dcd6', 2.5);
    stroke('M' + (x + 4) + ' ' + (y + 5) + 'v' + (bottom - y - 14), '#b6beb631', 2.5);
  }
  const volt = v => 182 - v * 6.2;
  const level = volt(measured);
  const water = c.createLinearGradient(0, level, 0, 183);
  water.addColorStop(0, '#d9efecaa'); water.addColorStop(1, '#79949244');
  c.fillStyle = water; c.fillRect(55, level, 54, 181 - level);
  stroke('M55 ' + level + 'h54', white, 2.7);
  // Flow arrows between tanks indicate direction only.
  for (const [x, y, stop] of [[72, 93, level - 4], [82, 190, 206]]) {
    stroke('M' + x + ' ' + y + 'V' + stop, '#869d97', 1.5);
    stroke('M' + (x - 3) + ' ' + (stop - 4) + 'l3 4 3 -4', '#b3cbc6', 2);
  }
  c.setLineDash([5, 6]); c.lineDashOffset = -phase;
  stroke('M71 25V77', inputColor, 1.7 + u * .7); c.setLineDash([]);
  for (let n = 0; n <= 10; ++n) {
    const y = volt(n);
    stroke('M110 ' + y + 'h' + (n % 5 ? 3 : 6), soft, 1.2);
    if (n % 5 === 0) text(n + (n === 10 ? 'V' : ''), 119, y, white, Math.min(14, Math.max(11, 10 / s)));
  }
  if (predicted != null) {
    const y = volt(predicted);
    fill('M40 ' + (y - 5) + 'l11 5 -11 5Z', orange);
    stroke('M51 ' + y + 'H105', orange, 2.6);
  }
  c.restore();
}


function plot(canvas, state, wide, tr) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (w < 40 || h < 60) return;
  const dpr = Math.max(2, devicePixelRatio);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const c = canvas.getContext('2d'); c.scale(dpr, dpr);
  const compact = w < 410;
  const small = compact ? 11 : 13;
  const text = (t, x, y, color = soft, size = small, align = 'left') => {
    c.font = '500 ' + size + 'px ui-monospace, "SFMono-Regular", Consolas, monospace';
    c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color;
    c.fillText(t, x, y);
  };
  const line = (x, y, dx, dy, color) => { c.fillStyle = color; c.fillRect(x, y, dx, dy); };
  const dot = (x, y, color, r = 3) => {
    c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  };
  const i = Math.max(begin, state.predicted.length - 1);
  const last = state.predicted[i];
  const u = state.inputs[i] ?? uVal[i];
  [
    [tr(compact?'Measured':'Measured level', '实测水位'), yVal[i], white],
    [tr(compact?'Predicted':'Predicted level', '预测水位'), last, orange],
    [tr('Pump input', '水泵输入'), u, inputColor]
  ].forEach(([name, v, color], n) => {
    const x = n * w / 3 + 2;
    dot(x + 4, 9, color); text(name, x + 14, 9, color);
    text(v == null ? '—' : v.toFixed(2) + ' V', x, 33, color, compact ? 16 : 20);
  });

  const span = wide ? end - begin : 150;
  const left = Math.max(begin, Math.min(i - Math.floor(span * .77), end - span)), right = left + span;
  const top = 53, bottom = h - 27;
  const diagram = Math.min(w * .38, (h - top) * .64);
  apparatus(c, text, tr, diagram, top, h - top, u, yVal[i], last, phase[i]);
  const x0 = diagram + (compact ? 22 : 28), x1 = w - 8;
  const mid = top + (bottom - top) * .68, lower = mid + 13;
  const X = k => x0 + (k - left) * (x1 - x0) / span;
  const Y = v => mid - (mid - top) * v / 11;
  const U = v => bottom - (bottom - lower) * v / 7;
  const cursor = X(i);
  line(x0, top, cursor - x0, bottom - top, '#1b201e');
  for (const [ticks, fn] of [[[0,5,10], Y], [[0,6], U]]) {
    for (const tick of ticks) {
      line(x0, fn(tick), x1 - x0, 1, '#353b36');
      text(tick, x0 - 7, fn(tick), soft, small, 'right');
    }
  }
  const narrow = x1 - x0 < 230;
  const interval = wide ? (narrow ? 500 : 250) : (narrow ? 75 : 50);
  for (let t = Math.ceil(left / interval) * interval; t <= right; t += interval) {
    const x = X(t);
    line(x, top, 1, bottom - top, '#303632');
    text(t * 4 + 's', Math.max(x0 + 2, Math.min(x1 - 14, x)), h - 10, soft, small, 'center');
  }
  function trace(data, until, fn, color, weight) {
    if (until < left) return;
    c.beginPath(); c.lineJoin = 'round';
    for (let k = left; k <= until; k++) {
      const x = X(k), y = fn(data[k]);
      if (k === left) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.strokeStyle = color; c.lineWidth = weight; c.stroke();
  }
  trace(uVal, right, U, '#536662', 1);
  trace(uVal, i, U, inputColor, 1.5);
  trace(yVal, right, Y, '#787e77', 1.3);
  trace(yVal, i, Y, white, 1.7);
  trace(state.predicted, state.predicted.length - 1, Y, orange, 2);
  line(cursor, top, 1, bottom - top, '#ff805699');
  dot(cursor, U(u), inputColor);
  dot(cursor, Y(yVal[i]), white, 4);
  if (last != null) {
    dot(cursor, Y(last), '#ff673a38', 9); dot(cursor, Y(last), orange, 4);
  }
}

export async function load({view, zh, signal, seekTo}) {
  const tr = (a, b) => zh ? b : a;
  const response = await referenceFile('https://raw.githubusercontent.com/' + revision, {signal, credentials:'omit'});
  if (!response.ok) throw new Error(tr('Cannot load tank weights', '水箱模型参数加载失败'));
  const model = await parseNotebook(await response.text());
  const {P, raw} = model;
  signal?.throwIfAborted();
  const root = document.createElement('div');
  root.className = 'hp-tanks';
  root.innerHTML = '<style>' + css + '</style><canvas></canvas>' +
    '<div class="tank-tools"><button class="tank-zoom"></button>' +
    '<input type="range" min="50" max="1023" value="50" step="1">' +
    '<button class="tank-finish">' + tr('Run to end', '算至末尾') + '</button></div>' +
    '<a href="https://doi.org/10.4121/12960104.v1" rel="noopener noreferrer" target="_blank">' +
    tr('Data · Schoukens et al. · CC BY-SA 4.0', '数据 · Schoukens 等 · CC BY-SA 4.0') + '</a>';
  view.replaceChildren(root);
  const q = s => root.querySelector(s);
  const canvas = q('canvas'), slider = q('input'), zoom = q('.tank-zoom');
  slider.setAttribute('aria-label', tr('Seek to sample', '跳转至样点'));
  let state = start(P), wide = false, dirty = true, last = -1;
  const position = () => Math.max(begin, state.predicted.length - 1);

  function draw() {
    if (state.predicted.length === last && !dirty) return;
    last = state.predicted.length;
    dirty = false;
    plot(canvas, state, wide, tr);
    zoom.textContent = wide ? tr('Zoom in', '放大') : tr('Zoom out', '缩小');
    slider.value = position();
    canvas.setAttribute('aria-label', tr('Tank sensor readings and predictions up to sample ', '实测与预测值至样点 ') + position());
  }
  function seek(k, finish = false) {
    if (!Number.isInteger(k) || k < begin || k > end) return;
    state = start(P); dirty = true;
    // Reintegrate from the initial samples. Stop at the requested readout,
    // retaining the setup and function values in the same execution trace.
    seekTo(() => !finish && state.predicted.length > k);
  }
  slider.oninput = () => seek(Number(slider.value));
  q('.tank-finish').onclick = () => { wide = true; seek(end, true); };
  zoom.onclick = () => { wide = !wide; dirty = true; draw(); };
  const observer = new ResizeObserver(() => { dirty = true; draw(); });
  observer.observe(canvas);
  draw();
  return {
    raw, lines: linesFor(model), source, P, dt: .04, draw, seek,
    get readoutX() { return state.readoutX; },
    *tick() { return yield* step(state); },
    reset() { state = start(P); dirty = true; wide = false; },
    time: () => (position() * 4) + ' s',
    readout: () => [
      [tr('Sample', '样点'), String(position())],
      ['RMSE', Number.isFinite(rmse(state)) ? rmse(state).toFixed(4) + ' V' : '—']
    ],
    destroy() { observer.disconnect(); root.remove(); }
  };
}
