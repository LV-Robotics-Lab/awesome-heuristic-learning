import {invoke,nested} from '../calls.js';
import {code} from './dot.js';
import {uVal, yVal} from './measurements.js';

const version = '747cfe1dd04c9c17ab8b3fc1e3379c224911162d';
export const revision = 'xchraf/small_ctsubnet/' + version + '/small_ctsubnet.ipynb';
export const source = 'https://github.com/' + revision.replace(version, 'blob/' + version);

// Float16 decoding also works in browsers without DataView.getFloat16.
function half(bits) {
  const sign = bits >>> 15 ? -1 : 1;
  const exp = (bits >>> 10) & 31, frac = bits & 1023;
  if (exp === 31) throw new Error('Non-finite weight');
  return exp ? sign * (1024 + frac) * 2 ** (exp - 25) : sign * frac * 2 ** -24;
}

// Source text is only used for display and extracting the pinned parameter block.
export async function parseNotebook(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const id = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
  if (id !== '000081ffd91158ff71d74a1a510e1fb40bfdbe425425202d7c0618f3cdf70a55')
    throw new Error('Unexpected tank notebook');
  const raw = JSON.parse(text).cells[1].source.join('');
  const encoded = raw.match(/weights = b64decode\(([^)]+)\)/)[1].replace(/["\s]/g, '');
  // This copy is for the static coefficient table. The live model also
  // unpacks its own weights when a new rollout starts.
  return {raw, encoded, P: unpack(atob(encoded))};
}

function unpack(packed) {
  if (packed.length !== 80) throw new Error('Expected 40 float16 weights');
  const P = Array.from({length: 40}, (_, i) => invoke('half',()=>half(packed.charCodeAt(i * 2) | packed.charCodeAt(i * 2 + 1) << 8)));
  return P;
}

// Mirror the accumulation order in NumPy 2.2.6 on arm64. A row times
// a two-column matrix uses fused products. The four-column matrix times
// a vector reduces the even and odd lanes separately.
const bytes = Uint8Array.from(atob(code), c=>c.charCodeAt(0));
const ops = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
ops._initialize();
const madd = ops.madd;
function pair(v, p, start) {
  let l = 0, r = 0;
  for (let i = 0; i < v.length; i++) {
    l = invoke('madd',()=>madd(v[i], p[start+2*i], l));
    r = invoke('madd',()=>madd(v[i], p[start+2*i+1], r));
  }
  return [l,r];
}

function activation(v, p, k) {
  const even = v[0]*p[k] + v[2]*p[k+2];
  const odd = v[1]*p[k+1] + v[3]*p[k+3];
  return Math.max(0, even+odd);
}

function add(x, dx, factor = 1) {
  return [x[0] + factor * dx[0], x[1] + factor * dx[1]];
}

export function start(P) {
  return {P, x: initial(P), k: 50, predicted: [], inputs: [], squared: []};
}

export function fromProgram(encoded) {
  return {encoded, k: 50, predicted: [], inputs: [], squared: []};
}

function initial(P) {
  // Samples 34 and 49 are within the initial observation window.
  const init = [uVal[49], yVal[49], uVal[34], yVal[34], 1];
  return invoke('pair',()=>pair(init, P, 0));
}

function* rate(z, u, P, stage) {
  const v = [...z, u, 1];
  yield {line: 4, value: stage+' · '+fmt(v)};
  const relu = [22, 26, 30].map(offset => invoke('activation',()=>activation(v, P, offset)));
  yield {line: 5, value: stage+' · '+fmt(relu)};
  const linear = invoke('pair',()=>pair(v, P, 14)), hidden = invoke('pair',()=>pair(relu, P, 34));
  const change = invoke('add',()=>add(linear,hidden));
  yield {line: 6, value: stage+' · '+fmt(change)};
  return change;
}

export function linesFor({encoded}) {
  return [
    'weights = b64decode("' + encoded + '")',
    "P = frombuffer(weights, '<f2').reshape(20, 2).astype(float)",
    'x = [U[49], Y[49], U[34], Y[34], 1] @ P[:5]',
    'def F(z, u):',
    '    v = [*z, u, 1]',
    '    h = maximum(0, P[11:17].reshape(3, 4) @ v)',
    '    return v @ P[7:11] + h @ P[17:]',
    'for u in U[50:]:',
    '    y = x @ P[5] + P[6, 0]',
    '    a = F(x, u)',
    '    b = F(x + a/2, u)',
    '    c = F(x + b/2, u)',
    '    d = F(x + c, u)',
    '    x += (a + 2*(b+c) + d) / 6'
  ];
}
const fmt = x => x.map(v => v.toFixed(4)).join(', ');

// The notebook treats one sample (4 physical seconds) as one RK4 step.
// The output is read before advancing. Measured y after 49 is only for scoring.
export function* step(s, input = uVal[s.k]) {
  const {k} = s;
  if (k >= uVal.length) return true;
  if (k === 50 && s.encoded) {
    const packed = invoke('atob',()=>atob(s.encoded));
    yield {line: 0, value: packed.length+' B'};
    s.P = invoke('unpack',()=>unpack(packed));
    yield {line: 1, value: (s.P.length / 2)+' × 2 · float16 → float'};
    s.x = invoke('initial',()=>initial(s.P));
    yield {line: 2, value: fmt(s.x)};
    s.F = rate;
    yield {line: 3, value: 'F(z, u) → Δx'};
  }
  const {x, P, F=rate} = s;
  s.inputs[k] = input;
  yield {line: 7, value: input.toFixed(4) + ' V'};
  const y = x[0]*P[10] + x[1]*P[11] + P[12];
  s.readoutX = x;
  s.predicted[k] = y;
  s.squared.push((y - yVal[k]) ** 2);
  yield {line: 8, value: y.toFixed(4) + ' V'};
  const a = yield* nested('rate(a)',F(x, input, P, 'a'));
  yield {line: 9, value: fmt(a), slope: a};
  const b = yield* nested('rate(b)',F(invoke('add',()=>add(x, a, 0.5)), input, P, 'b'));
  yield {line: 10, value: fmt(b), slope: b};
  const c = yield* nested('rate(c)',F(invoke('add',()=>add(x, b, 0.5)), input, P, 'c'));
  yield {line: 11, value: fmt(c), slope: c};
  const d = yield* nested('rate(d)',F(invoke('add',()=>add(x, c)), input, P, 'd'));
  yield {line: 12, value: fmt(d), slope: d};
  s.x = x.map((xi, j) => xi + (a[j]+2*(b[j]+c[j])+d[j])/6);
  s.k++;
  yield {line: 13, value: fmt(s.x)};
  return s.k === uVal.length;
}

// Use NumPy's pairwise reduction order for the displayed validation error.
function total(e, lo, n) {
  if (n > 128) {
    const split = 8*Math.floor(n/16);
    return total(e,lo,split) + total(e,lo+split,n-split);
  }
  let sum = 0, i = lo;
  if (n >= 8) {
    const lane = e.slice(lo,lo+8);
    i += 8;
    for (; i+8 <= lo+n; i+=8) for(let j=0;j<8;j++) lane[j] += e[i+j];
    sum = ((lane[0]+lane[1])+(lane[2]+lane[3])) + ((lane[4]+lane[5])+(lane[6]+lane[7]));
  }
  for(;i<lo+n;i++) sum += e[i];
  return sum;
}
export function rmse(s) {
  const n = s.predicted.length - 50;
  return n > 0 ? Math.sqrt(total(s.squared,0,n) / n) : NaN;
}
