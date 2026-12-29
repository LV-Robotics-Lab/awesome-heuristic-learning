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
  const packed = atob(encoded);
  if (packed.length !== 80) throw new Error('Expected 40 float16 weights');
  const P = Array.from({length: 40}, (_, i) => half(packed.charCodeAt(i * 2) | packed.charCodeAt(i * 2 + 1) << 8));
  return {raw, P};
}

function dot(v, p, start, stride = 1) {
  let result = 0;
  for (let i = 0; i < v.length; i++) result += v[i] * p[start + i * stride];
  return result;
}

function pair(v, p, start) {
  return [dot(v, p, start, 2), dot(v, p, start + 1, 2)];
}

function add(x, dx, factor = 1) {
  return [x[0] + factor * dx[0], x[1] + factor * dx[1]];
}

export function start(P) {
  // Samples 34 and 49 are within the initial observation window.
  const init = [uVal[49], yVal[49], uVal[34], yVal[34], 1];
  return {P, x: pair(init, P, 0), k: 50, predicted: [], inputs: [], sum2: 0};
}

function rate(x, u, P) {
  const v = [...x, u, 1];
  const linear = pair(v, P, 14);
  const relu = [22, 26, 30].map(offset => Math.max(0, dot(v, P, offset)));
  return add(linear, pair(relu, P, 34));
}

export const lines = [
  'u = U[k]',
  'y = x @ P[5] + P[6, 0]',
  'a = F(x, u)',
  'b = F(x + a/2, u)',
  'c = F(x + b/2, u)',
  'd = F(x + c, u)',
  'x += (a + 2*b + 2*c + d) / 6',
  'k += 1'
];
const fmt = x => x.map(v => v.toFixed(4)).join(', ');

// The notebook treats one sample (4 physical seconds) as one RK4 step.
// The output is read before advancing. Measured y after 49 is only for scoring.
export function* step(s, input = uVal[s.k]) {
  const {x, P, k} = s;
  if (k >= uVal.length) return true;
  s.inputs[k] = input;
  yield {line: 0, value: input.toFixed(4) + ' V'};
  const y = dot(x, P, 10) + P[12];
  s.predicted[k] = y;
  s.sum2 += (y - yVal[k]) ** 2;
  yield {line: 1, value: y.toFixed(4) + ' V'};
  const a = rate(x, input, P);
  yield {line: 2, value: fmt(a)};
  const b = rate(add(x, a, 0.5), input, P);
  yield {line: 3, value: fmt(b)};
  const c = rate(add(x, b, 0.5), input, P);
  yield {line: 4, value: fmt(c)};
  const d = rate(add(x, c), input, P);
  yield {line: 5, value: fmt(d)};
  s.x = add(x, add(add(a, d), add(b, c), 2), 1/6);
  yield {line: 6, value: fmt(s.x)};
  s.k++;
  yield {line: 7, value: String(s.k)};
  return s.k === uVal.length;
}

export function rmse(s) {
  const n = s.predicted.length - 50;
  return n > 0 ? Math.sqrt(s.sum2 / n) : NaN;
}
