import {foldedLines,foldedInference} from './fold.js';
import {invoke,nested} from '../calls.js';
import {binaryLines, binaryInference} from './binary.js?v=readout';
import {hexKey, sineInference, sineLines} from './sine.js?v=paths';

// NumPy semantics for the 154 and 147 byte programs. The remote file is data,
// never a script. Only the packed weights are used for inference.
const version = 'c3ba9f390b811a86a77c479929c320d5ca96d34e';
export const revision = 'paperpaper886/mnist-byte-golf-bench/' + version + '/data.js';
export const source = 'https://github.com/' + revision.replace(version, 'blob/' + version);

export async function parsePrograms(text) {
  const line = text.split('\n').find(row => row.startsWith('window.sweet = '));
  const {records} = JSON.parse(line.slice(line.indexOf('{'), line.lastIndexOf('}') + 1));
  const hashes = [
    'fc5c9c26a0b8a3070219a59473ef96804cbcdb145dfe48d835455f2bad2e5b39',
    '22345f8d748d5aeabf18893c5cd561295b8d480273e78e7b5d595b988540937a',
    'c0b0c5049d388a7072de38d568b82fc8e2d2e2e610571c61ae37aa0608d61a55',
    '619e278345910894f23027f1efe8d1ae3ab550c4775b87d9bdc3e83dd85d6cb6',
    'e1d593c3e7e9435b7e9160105327a113d70994bfa45dfc28966bbe83bdd53f52'
  ];
  return Promise.all(hashes.map(async (expected, i) => {
    const entries = records[[0, 1, 3, 4, 5][i]];
    const bytes = Uint8Array.from(entries, record => record[1]);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const id = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
    if (id !== expected) throw new Error('Unexpected MNIST program');
    if (bytes.length <= 130) {
      const raw = entries.map(row => row[0]).join('');
      const key = Uint8Array.from(entries.filter(row => row[2]), row => row[1]);
      if (key.length !== (bytes.length === 96 ? 54 : 64)) throw new Error('Unexpected Jelly payload');
      return {raw, key, packed: hexKey(key), size: bytes.length};
    }
    const raw = new TextDecoder().decode(bytes);
    const key = new TextEncoder().encode(raw.match(/b"([^"]+)"/)[1]);
    return {raw, key, size: bytes.length};
  }));
}

// Each call computes a finite difference along one axis. As in gradient(),
// use central differences inside the image and one-sided ones at the edges.
function derivative(x, stride) {
  const out = new Float64Array(784);
  for (let k = 0; k < out.length; k++) {
    const pos = Math.floor(k / stride) % 28;
    const a = pos === 0 ? k : k - stride;
    const b = pos === 27 ? k : k + stride;
    out[k] = (x[b] - x[a]) * (stride / (b - a));
  }
  return out;
}

function secondOrder(first) {
  const [row, col] = first;
  const across = Float64Array.from(row, (value, i) => col[i] - value);
  return [across, across, invoke('derivative',()=>derivative(row, 28)), invoke('derivative',()=>derivative(col, 28)),
    invoke('derivative',()=>derivative(row, 1)), invoke('derivative',()=>derivative(col, 1))];
}

// Only four columns and three rows of the inverse transform can contribute.
// Factor the DFT by axis and evaluate just those coordinates. The packed real
// spectrum has length 28, giving an output width of 54. Double the interior
// frequencies to account for their conjugates, leaving DC and Nyquist alone.
function basis(n, outputs, real = false) {
  return Array.from({length: outputs}, (_, t) => {
    const count = real ? n / 2 + 1 : n;
    const c = new Float64Array(count), s = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      const phase = 2 * Math.PI * i * t / n;
      const scale = real && i !== 0 && i !== n / 2 ? 2 : 1;
      c[i] = Math.cos(phase) * scale;
      s[i] = Math.sin(phase) * scale;
    }
    return {c, s};
  });
}
const horizontal = basis(54, 4, true), vertical = basis(28, 3), channels = basis(3, 3);

function inversePatch(fields) {
  const out = new Float64Array(72);
  const re = new Float64Array(28), im = new Float64Array(28);
  for (let ch = 0; ch < 6; ch++) {
    const field = fields[ch];
    for (let y = 0; y < 3; y++) {
      const row = vertical[y];
      re.fill(0); im.fill(0);
      for (let i = 0; i < 28; i++) {
        for (let j = 0; j < 28; j++) {
          const v = field[28 * i + j];
          re[j] += v * row.c[i];
          im[j] += v * row.s[i];
        }
      }
      for (let x = 0; x < 4; x++) {
        const col = horizontal[x];
        let a = 0, b = 0;
        for (let i = 0; i < 28; i++) {
          a += re[i] * col.c[i] - im[i] * col.s[i];
          b += re[i] * col.s[i] + im[i] * col.c[i];
        }
        const start = x * 18 + y * 6;
        for (let k = 0; k < 3; k++) {
          const j = ch >> 1;
          const v = (a * channels[k].c[j] - b * channels[k].s[j]) / (54 * 28 * 6);
          out[start + k] += v;
          out[start + k + 3] += ch % 2 ? -v : v;
        }
      }
    }
  }
  return out;
}

function powers(key) {
  return Array.from({length: 10}, (_, label) =>
    Float64Array.from(key, byte => Number(BigInt.asIntN(64, BigInt(byte) ** BigInt(11 + label)))));
}

export function linesFor(program) {
  if (program.size === 154 && program.folded) return foldedLines(program);
  if (program.size <= 86) return binaryLines(program);
  if (program.size <= 130) return sineLines(program.key, program.packed);
  return [
    'X = image.reshape(28, 28)',
    'd1 = gradient(X)',
    'd2 = gradient(d1)',
    'Z = X * d2',
    'A = fft.irfftn(Z).T',
    program.size === 154 ? 'f = A[:, :3].flat[:57]' : 'f = A[:3, :3].flat[:]',
    'key = b"' + String.fromCharCode(...program.key) + '"',
    'W = [*key] ** c_[11:21]',
    'scores = W @ f',
    'p = argmin(scores)'
  ];
}

// Yield at operation boundaries. Components exposed to the view are the
// intermediate arrays of this invocation and are never read from a prediction table.
export function* infer(state, program, pixels) {
  if (program.size === 154 && program.folded) return yield* nested('foldedInference',
    foldedInference(state,program,pixels,{powers,derivative,secondOrder}));
  if (program.size <= 86) return yield* nested('binaryInference',binaryInference(state,program,pixels));
  if (program.size <= 130) return yield* nested('sineInference',sineInference(state, program.key, pixels, program.packed));
  state.input = invoke('Uint8Array.from',()=>Uint8Array.from(pixels));
  yield {line: 0, value: '28 × 28 · uint8'};
  state.d1 = [invoke('derivative',()=>derivative(state.input, 28)), invoke('derivative',()=>derivative(state.input, 1))];
  yield {line: 1, value: '2 × 28 × 28'};
  state.d2 = invoke('secondOrder',()=>secondOrder(state.d1));
  yield {line: 2, value: '3 × 2 × 28 × 28'};
  state.z = state.d2.map(d => invoke('field.map',()=>d.map((v, i) => v * state.input[i])));
  yield {line: 3, value: 'max ' + Math.max(...state.z.map(field => Math.max(...field))).toFixed(1)};
  const patch = invoke('inversePatch',()=>inversePatch(state.z));
  state.patch = patch;
  yield {line: 4, value: 'A[:4, :3] · 4 × 3 × 2 × 3'};
  state.features = invoke('patch.slice',()=>patch.slice(0, program.key.length));
  yield {line: 5, value: 'f[0] ' + state.features[0].toFixed(2)};
  const key = state.key = program.key;
  yield {line: 6, value: key.length + ' B · key[0] = ' + key[0]};
  state.w = invoke('powers',()=>powers(key));
  yield {line: 7, value: '10 × ' + program.key.length + ' · int64'};
  state.scores = state.w.map(row => invoke('row.reduce',()=>row.reduce((s, v, i) => s + v * state.features[i], 0)));
  yield {line: 8, value: 'min ' + Math.min(...state.scores).toExponential(3)};
  const best = invoke('Math.min',()=>Math.min(...state.scores));
  state.prediction = invoke('scores.indexOf',()=>state.scores.indexOf(best));
  yield {line: 9, value: 'p = ' + state.prediction};
}
