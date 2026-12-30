// Run the same operations used by the viewer. Expected results are checked
// only after all operations finish. No fetched source is executed.
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {binaryPrograms, readBinary, layout} from '../../docs/lab/mnist/binary.js';
import * as digits from '../../docs/lab/mnist/engine.js';
import * as tanks from '../../docs/lab/tanks/engine.js';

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
for(const spec of binaryPrograms){
  const {repo,sha,path,digest}=spec;
  programs.push(await readBinary(spec,null,await get(raw+repo+'/'+sha+'/'+path,path.split('/').pop(),digest)));
}
assert.deepEqual(programs.map(p => p.size), [154, 147, 130, 128, 96, 78, 79, 80, 85, 86]);
// Verify that the readable trace exposes exactly the payload used at runtime.
for (const program of programs) {
  const lines = digits.linesFor(program);
  const index = lines.findIndex(l => l.startsWith('key = '));
  assert.equal(index, program.size <= 130 ? 7 : 6);
  const literal = lines[index].split('"')[1];
  const decoded = Buffer.from(literal, program.size <= 130 ? 'hex' : 'ascii');
  assert.deepEqual([...decoded], [...program.key]);
  const events = Array.from(digits.infer({},program,X.subarray(0,784)));
  assert.deepEqual(events.map(e=>e.line),lines.flatMap((_,i)=>program.size<=86&&i===1?Array(layout(program.size).rounds).fill(i):[i]));
  assert.ok(events.find(e=>e.line===index).value.startsWith(program.key.length+' B'));
}
const counts = programs.map(() => 0);
const outputs = programs.map(() => Buffer.alloc(labels.length));
const twoPass={first:0,changed:0,fixed:0,spoiled:0};
let disagreements = 0;
const samples = JSON.parse(await readFile(new URL('../../data/samples.json', import.meta.url)));
const gallery = new Map(samples.map(s => [s.index, s]));
for (let i = 0; i < labels.length; ++i) {
  const pixels = X.subarray(784 * i, 784 * (i + 1));
  const results = programs.map((program, j) => {
    const state = {};
    for (const _ of digits.infer(state, program, pixels)) { /* advance */ }
    if(program.size===86){
      // The same 310 bits are reused. Cross-check the folded linear form.
      const before=state.firstWinner===labels[i],after=state.prediction===labels[i];
      twoPass.first+=Number(before);
      twoPass.changed+=Number(state.firstWinner!==state.prediction);
      twoPass.fixed+=Number(!before&&after);
      twoPass.spoiled+=Number(before&&!after);
      for(const [k,w] of state.w.entries()){
        const folded=state.first[k]+state.first.reduce((v,z,t)=>v+w[t]*z/16,0);
        assert.ok(Math.abs(folded-state.scores[k])<1e-6);
      }
      if(i===2118)assert.deepEqual([state.firstWinner,state.prediction,labels[i]],[0,6,6]);
      if(i===245)assert.deepEqual([state.firstWinner,state.prediction,labels[i]],[3,7,3]);
    }
    outputs[j][i] = state.prediction;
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
// Byte streams produced independently by tools/compact/check_jelly.py.
const jellyHashes = [
  'f7fce0a89262c631682b6e077a3e41d82da720bb2a2917f3d667fd4f996f0cb2',
  'f7fce0a89262c631682b6e077a3e41d82da720bb2a2917f3d667fd4f996f0cb2',
  '71ccd8002ca662d5b562b632a01dcf12500a43db0ca46672d09c6115b3bdd6dc',
  '2de85112b128b076c23ff8fc7ed6eb9f642eb4d7198b86f0c0cb017f1e1b9f4f',
  'c2942cde99fc1c43105ae96cfecd39845171dde047b04f29e93e2c491c5d110e',
  'eb3d74a83d993dd3a580a69772e20f4cfe46c9320e3daad7eaa2a119da74a506',
  'cccaace524deaab59467ca6db5bb3339225f8bd3653cb1dcb7ef4a221947d0f5',
  '50508d5748e9b58f756e13cb08e17fdb43a084bb316433c9ee7a0f015182cb0f'
];
console.log('JS counts', counts);
assert.deepEqual(outputs.slice(2).map(o=>createHash('sha256').update(o).digest('hex')),jellyHashes);
assert.deepEqual(counts, [9511, 9526, 9666, 9666, 9513, 9508, 9522, 9526, 9570, 9494]);
assert.equal(disagreements, 453);
assert.deepEqual(twoPass,{first:9486,changed:159,fixed:66,spoiled:58});
console.log('86 B · fixed W',twoPass);
console.log('MNIST', labels.length, counts, '154 B vs 147 B model disagreements', disagreements);

const model = await tanks.parseNotebook(nb.toString());
const {P} = model;
const sourceLines = tanks.linesFor(model);
const literal = sourceLines[0].split('"')[1];
assert.equal(literal, model.raw.match(/weights = b64decode\(([^)]+)\)/)[1].replace(/["\s]/g, ''));
assert.equal(Buffer.from(literal, 'base64').length, 80);
assert.equal(P.length, 40);
assert.deepEqual(P.slice(10, 13), [-0.0183258056640625, 2.162109375, 5.5859375]);
// Use the same packed entry point as the viewer. The lower-level start(P)
// skips the first four lines by accepting coefficients already unpacked.
const run = tanks.fromProgram(model.encoded);
const initialized = tanks.start(P);
const loop = [7, 8, 4, 5, 6, 9, 4, 5, 6, 10, 4, 5, 6, 11, 4, 5, 6, 12, 13];
assert.equal(sourceLines.length, Math.max(...loop) + 1);
while (run.k < 1024) {
  const k = run.k;
  const x = run.x ?? initialized.x;
  const trace = Array.from(tanks.step(run));
  assert.deepEqual(trace.map(e=>e.line), k === 50 ? [0, 1, 2, 3, ...loop] : loop);
  if (k === 50) {
    assert.deepEqual(run.P, P);
    assert.deepEqual(run.readoutX, initialized.x);
  } else assert.equal(run.readoutX, x);
  const y = x[0]*P[10] + x[1]*P[11] + P[12];
  assert.equal(run.predicted[k], y);
  assert.equal(trace.find(e=>e.line===8).value, y.toFixed(4)+' V');
  if (k === 411) assert.equal(y.toFixed(4), '9.5182');
  if (k === 759) assert.equal(y.toFixed(4), '9.1797');
}
assert.equal(run.predicted.length - 50, 974);
assert.equal(tanks.rmse(run), .2189231551134843);
console.log('Cascaded tanks RMSE', tanks.rmse(run), 'V');
