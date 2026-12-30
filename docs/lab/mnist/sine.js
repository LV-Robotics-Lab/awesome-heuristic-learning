import {invoke} from '../calls.js';
// Frozen Jelly programs from the pinned MNIST bench. The string uses the Jelly code page.
export const hexKey=key=>Array.from(key,n=>n.toString(16).padStart(2,'0')).join('');
// Show the exact bytes without reinterpreting the Jelly string as UTF-8.
export function sineLines(key,hex=hexKey(key)) {
  return [
    'X = image.reshape(28, 28)',
    ...(key.length === 54 ? [
      'dx, dy = two_pixel_edges(X)',
      'down, along = dy.T, dx.T',
      'A = jelly_products(down, along)',
      'B = sine_basis(divisor=11)',
      'responses = project(A, B)',
      'f = responses[:54]'
    ] : [
    'r = (arange(28) - 14) / 3',
    'shift = floor((r @ X @ r) * r / X.sum())',
    'Y = rotate_rows_left(X, shift)',
    'dx, dy = two_pixel_edges(Y)',
    'A = jelly_products(dx, dy)',
    'f = sine_projection(A, divisor=10)[:64]']),
    'key = bytes.fromhex("' + hex + '")',
    'W = sin(integer_powers(key, 1, 10))',
    'scores = W @ f',
    'p = argmax(scores)'
  ];
}

function shiftRows(X, shifts) {
  const Y = new Uint8Array(784);
  for (let row = 0; row < 28; row++) {
    const start = row * 28;
    const dist = (shifts[row] % 28 + 28) % 28;
    for (let col = 0; col < 28; col++) Y[start + col] = X[start + (col + dist) % 28];
  }
  return Y;
}

function edges(Y) {
  const dx = new Int16Array(784), dy = new Int16Array(784);
  for (let y = 0; y < 27; y++) {
    for (let x = 0; x < 27; x++) {
      const pos = y * 28 + x;
      if (x < 26) dx[pos] = Y[pos + 30] - Y[pos + 28];
      if (y < 26) dy[pos] = Y[pos + 57] - Y[pos + 1];
    }
  }
  return [dx, dy];
}

function products([dx, dy]) {
  const xy = new Int32Array(784);
  // The x and y differences have shapes 27 × 26 and 26 × 27. Jelly's
  // multiplication leaves unmatched tails as-is instead of padding them.
  for (let y = 0; y < 27; y++) for (let x = 0; x < 27; x++) {
    const i = y * 28 + x;
    xy[i] = y === 26 ? dx[i] : x === 26 ? dy[i] : dx[i] * dy[i];
  }
  return [Int32Array.from(dx, v => v * v), xy, Int32Array.from(dy, v => v * v)];
}

function basis(divisor) {
  const mode = Array.from({length: 5}, (_, i) =>
    Array.from({length: 27}, (_, j) => Math.sin((i + 1) * (j + 1) / divisor)));
  return mode;
}

function project(fields, mode, limit) {
  const features = new Float64Array(limit);
  for (let x = 0; x < 5; x++) for (const [i, field] of fields.entries()) {
    for (let row = 0; row < 27; row++) {
      let value = 0;
      for (let col = 0; col < 27; col++) value += mode[x][col] * field[row * 28 + col];
      for (let y = 0; y < 5; y++) {
        const k = y * 15 + x * 3 + i;
        if (k < limit) features[k] += value * mode[y][row];
      }
    }
  }
  return features;
}

export function* sineInference(s, key, pixels, packed=hexKey(key)) {
  s.input = invoke('Uint8Array.from',()=>Uint8Array.from(pixels));
  yield {line: 0, value: '28 × 28 · uint8'};
  if (key.length === 54) {
    const [dx, dy] = invoke('edges',()=>edges(s.input));
    s.magnitude = Float64Array.from(dx, (v, i) => Math.hypot(v, dy[i]));
    yield {line: 1, value: '27×26 · 26×27'};
    const transpose = field => Int16Array.from(field, (_, i) => field[i % 28 * 28 + Math.floor(i / 28)]);
    const down = invoke('transpose',()=>transpose(dy)), along = invoke('transpose',()=>transpose(dx));
    s.down = down;
    yield {line: 2, value: '27×26 · 26×27'};
    const fields = s.fields = invoke('products',()=>products([down, along]));
    yield {line: 3, value: 'down² · down·along · along²'};
    const mode = s.mode = invoke('basis',()=>basis(11));
    yield {line: 4, value: '5 × 27'};
    const responses = s.responses = invoke('project',()=>project(fields, mode, 75));
    yield {line: 5, value: '5 × 5 × 3'};
    s.features = invoke('responses.slice',()=>responses.slice(0, 54));
  } else {
    const r = s.r = Array.from({length: 28}, (_, i) => (i - 14) / 3);
    yield {line: 1, value: '28 · float64'};
    let moment = 0, total = 0;
    for (let y = 0; y < 28; y++) {
      let row = 0;
      for (let x = 0; x < 28; x++) {
        const v = s.input[y * 28 + x];
        row += v * r[x]; total += v;
      }
      moment += row * r[y];
    }
    const shifts = s.shifts = invoke('r.map',()=>r.map(v => total ? Math.floor(moment * v / total) : 0));
    yield {line: 2, value: Math.min(...shifts) + ' … ' + Math.max(...shifts) + ' px'};
    s.aligned = invoke('shiftRows',()=>shiftRows(s.input, shifts));
    yield {line: 3, value: '28 × 28'};
    const pair = invoke('edges',()=>edges(s.aligned));
    s.magnitude = Float64Array.from(pair[0], (v, i) => Math.hypot(v, pair[1][i]));
    yield {line: 4, value: '27×26 · 26×27'};
    const fields = s.fields = invoke('products',()=>products(pair));
    yield {line: 5, value: 'dx² · dx·dy · dy²'};
    const mode = s.mode = invoke('basis',()=>basis(10));
    s.features = invoke('project',()=>project(fields, mode, 64));
  }
  yield {line: 6, value: 'f[0] ' + s.features[0].toFixed(1)};
  s.key=invoke('decodeKey',()=>Uint8Array.from(packed.match(/../g),b=>parseInt(b,16)));
  yield {line: 7, value: s.key.length + ' B · key[0] = ' + s.key[0]};
  const W = s.w = Array.from({length: 10}, (_, i) =>
    invoke('Float64Array.from',()=>Float64Array.from(s.key, byte => Math.sin(Number(BigInt(byte) ** BigInt(i + 1))))));
  yield {line: 8, value: '10 × ' + key.length};
  s.scores = W.map(row => invoke('row.reduce',()=>row.reduce((sum, v, i) => sum + v * s.features[i], 0)));
  yield {line: 9, value: 'max ' + Math.max(...s.scores).toExponential(3)};
  const best=invoke('Math.max',()=>Math.max(...s.scores));
  s.prediction = invoke('scores.indexOf',()=>s.scores.indexOf(best));
  yield {line: 10, value: 'p = ' + s.prediction};
}
