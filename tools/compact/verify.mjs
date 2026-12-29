// Run the same operations used by the viewer. Expected results are checked
// only after all operations finish. No fetched source is executed.
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import * as digits from '../../docs/lab/mnist/engine.js';
import * as tanks from '../../docs/lab/tanks/engine.js';
import * as dsp from '../../docs/lab/dsp/index.js';

async function get(url, localName, hash) {
  const dir = process.argv[2];
  let bytes;
  if (dir) bytes = await readFile(join(dir, localName));
  else {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + url);
    bytes = Buffer.from(await r.arrayBuffer());
  }
  if (hash) assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, localName);
  return bytes;
}
const raw = 'https://raw.githubusercontent.com/';
const idx = 'https://storage.googleapis.com/cvdf-datasets/mnist/t10k-';
const [file, nb, imageFile, labelFile] = await Promise.all([
  get(raw + digits.revision, 'data.js'),
  get(raw + tanks.revision, 'small_ctsubnet.ipynb'),
  get(idx + 'images-idx3-ubyte.gz', 't10k-images-idx3-ubyte.gz',
      '8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6'),
  get(idx + 'labels-idx1-ubyte.gz', 't10k-labels-idx1-ubyte.gz',
      'f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6')
]);
const X = gunzipSync(imageFile).subarray(16);
const labels = gunzipSync(labelFile).subarray(8);
const programs = await digits.parsePrograms(file.toString());
assert.deepEqual(programs.map(p => p.size), [154, 147, 130]);
// Verify that the readable trace exposes exactly the payload used at runtime.
for (const program of programs) {
  const lines = digits.linesFor(program);
  const index = lines.findIndex(l => l.startsWith('key = '));
  assert.equal(index, program.size === 130 ? 7 : 6);
  const literal = lines[index].split('"')[1];
  const decoded = Buffer.from(literal, program.size === 130 ? 'hex' : 'ascii');
  assert.deepEqual([...decoded], [...program.key]);
  const events = Array.from(digits.infer({},program,X.subarray(0,784)));
  assert.deepEqual(events.map(e=>e.line),lines.map((_,i)=>i));
  assert.ok(events[index].value.startsWith(program.key.length+' B'));
}
const counts = [0, 0, 0];
let disagreements = 0;
const samples = JSON.parse(await readFile(new URL('../../data/samples.json', import.meta.url)));
const gallery = new Map(samples.map(s => [s.index, s]));
for (let i = 0; i < labels.length; ++i) {
  const pixels = X.subarray(784 * i, 784 * (i + 1));
  const results = programs.map((program, j) => {
    const state = {};
    for (const _ of digits.infer(state, program, pixels)) { /* advance */ }
    counts[j] += Number(state.prediction === labels[i]);
    return state.prediction;
  });
  if (results[0] !== results[1]) disagreements++;
  const saved = gallery.get(i);
  if (saved) {
    assert.deepEqual(saved.pixels, Array.from(pixels));
    assert.equal(saved.label, labels[i]);
    assert.deepEqual(results.slice(0, 2), [saved.p154, saved.p147]);
  }
}
assert.deepEqual(counts, [9511, 9526, 9666]);
assert.equal(disagreements, 453);
console.log('MNIST', labels.length, counts, 'NumPy disagreements', disagreements);

const model = await tanks.parseNotebook(nb.toString());
const {P} = model;
const sourceLines = tanks.linesFor(model);
const literal = sourceLines[0].split('"')[1];
assert.equal(literal, model.raw.match(/weights = b64decode\(([^)]+)\)/)[1].replace(/["\s]/g, ''));
assert.equal(Buffer.from(literal, 'base64').length, 80);
assert.equal(P.length, 40);
assert.deepEqual(P.slice(10, 13), [-0.0183258056640625, 2.162109375, 5.5859375]);
const run = tanks.start(P);
const loop = [7, 8, 4, 5, 6, 9, 4, 5, 6, 10, 4, 5, 6, 11, 4, 5, 6, 12, 13];
assert.equal(sourceLines.length, Math.max(...loop) + 1);
while (run.k < 1024) {
  const k = run.k;
  const x = run.x;
  const trace = Array.from(tanks.step(run));
  assert.deepEqual(trace.map(e=>e.line), k === 50 ? [0, 1, 2, 3, ...loop] : loop);
  assert.equal(run.readoutX, x);
  const y = x[0]*P[10] + x[1]*P[11] + P[12];
  assert.equal(run.predicted[k], y);
  assert.equal(trace.find(e=>e.line===8).value, y.toFixed(4)+' V');
  if (k === 411) assert.equal(y.toFixed(4), '9.5182');
  if (k === 759) assert.equal(y.toFixed(4), '9.1797');
}
assert.equal(run.predicted.length - 50, 974);
assert(Math.abs(tanks.rmse(run) - .21892315511348423) < 1e-12);
console.log('Cascaded tanks RMSE', tanks.rmse(run), 'V');

for (const [i, reference] of [1.7641477663062635, 1.2236185639733577].entries()) {
  const sim = dsp.initialize();
  while (!sim.done) for (const _ of dsp.update(sim, i)) { /* advance */ }
  assert.equal(sim.steps, 1000);
  assert.equal(sim.failed, false);
  assert(Math.abs(sim.state[0] - reference) < 1e-9);
  console.log(i === 0 ? 'DSP' : 'DSPo', sim.steps, 'steps, cart at', sim.state[0], 'm');
}
