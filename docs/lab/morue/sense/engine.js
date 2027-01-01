// SPDX-License-Identifier: GPL-3.0-only
// 2027-01-01. Worker adapter for ChessSense research at eecf819d4433eabb52beb4c183c8f017dcf58e60.
// Each invocation starts an isolated Stockfish 12 game. Supply a legal standard-chess FEN.
const tableSHA = 'b6d2832cc875a2a64f62dcf8bf142c3a9682148ac219b0f358db998a01eaf741';
const wasmSHA = 'c477f89fc85c91eccd39e62003c46685e21e9fdfabbb38c7f298ec19cbb0df93';

async function load(bytes, file, sha) {
  if (!bytes) {
    const response = await fetch(new URL('./' + file + '?v=' + sha.slice(0, 12), import.meta.url));
    if (!response.ok) throw Error('ChessSense ' + file + ' · ' + response.status);
    bytes = await response.arrayBuffer();
  }
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hex = [...digest].map(x => x.toString(16).padStart(2, '0')).join('');
    if (hex !== sha) throw Error('ChessSense checksum · ' + file);
  }
  return new Uint8Array(bytes);
}

// Stockfish src/uci.cpp 292–303. An endgame pawn has value 208.
function kind(raw) {
  if (raw == null || Math.abs(raw) >= 32001) return null;
  return Math.abs(raw) >= 32000 - 246 ? 'mate' : 'cp';
}
function score(raw) {
  const type = kind(raw);
  if (!type) return null;
  if (type === 'mate') return Math.trunc((raw > 0 ? 32001 - raw : -32000 - raw) / 2) || 0;
  return Math.trunc(raw * 100 / 208) || 0;
}

function evaluation(data) {
  if (!data) return null;
  const [fen, line, path, n, i, raw, scaled, base, phase, square, material, pawn, fast, mg, eg, v, lazy] = data;
  const fields = fen.split(' ');
  const piece = [mg, eg].map((x, j) => x - square[j] - material[j] - pawn[j]);
  return {fen, line, path, n, i, stm:fields[1], cp:score(scaled), raw, scaled,
    base, phase, square, material, pawn, piece, fast, mg, eg, v, lazy:Boolean(lazy),
    tempo:28, rule50:Number(fields[4])};
}

function trace(rows, stopped) {
  let highRaw = null, best = null;
  function moveRow(row) {
    const [d, depth, order, move, alphaRaw, betaRaw, raw, accepted, nodes, n, evals, leaf, steps] = row;
    if (order === 1) { highRaw = null; best = null; }
    if (accepted) { highRaw = raw; best = move; }
    const bound = raw == null ? 'interrupted' : raw <= alphaRaw ? 'upper' : raw >= betaRaw ? 'lower' : 'exact';
    const tests = steps.map(([line, childDepth, value, count, totalEvals]) => ({
      line, depth:childDepth, raw:value, score:score(value), kind:kind(value), n:count, evals:totalEvals
    }));
    return {d, depth, order, move, alphaRaw, alpha:score(alphaRaw), alphaKind:kind(alphaRaw),
      betaRaw, beta:score(betaRaw), betaKind:kind(betaRaw), raw, score:score(raw), kind:kind(raw),
      bound, better:Boolean(accepted), best, highRaw, high:score(highRaw), highKind:kind(highRaw),
      nodes, n, evals, leaf:evaluation(leaf), tests};
  }
  return {calls:rows.map(moveRow), interrupted:stopped && moveRow(stopped)};
}

function validate(fen, limit) {
  if (![1,2,3,4,20000].includes(limit)) throw RangeError('ChessSense depth or node budget');
  if (typeof fen !== 'string' || fen.length >= 128 ||
      !/^[pnbrqkPNBRQK1-8/]+ [wb] (?:-|K?Q?k?q?) (?:-|[a-h][36]) \d{1,4} [1-9]\d{0,6}$/.test(fen))
    throw TypeError('ChessSense needs a legal FEN');
  const board = fen.split(' ')[0], ranks = board.split('/');
  if (ranks.length !== 8 || ranks.some(rank => [...rank].reduce((n,x) => n + (Number(x) || 1),0) !== 8) ||
      board.split('K').length !== 2 || board.split('k').length !== 2 || /[pP]/.test(ranks[0]+ranks[7]) ||
      (board.match(/[a-z]/g)?.length || 0) > 16 || (board.match(/[A-Z]/g)?.length || 0) > 16)
    throw TypeError('ChessSense invalid board');
}

export async function prepare({wasm, table} = {}) {
  const [moduleBytes, weights] = await Promise.all([
    load(wasm, 'engine.wasm', wasmSHA), load(table, 'table.bin', tableSHA),
  ]);
  if (weights.length !== 668152) throw Error('ChessSense table size');
  let x;
  const wasi = {
    // UCI progress output is discarded. Numeric results come from search.cpp hooks.
    fd_write(fd, iov, count, written) {
      const view = new DataView(x.memory.buffer);
      let n = 0;
      for (let i=0; i<count; ++i) n += view.getUint32(iov+8*i+4,true);
      view.setUint32(written,n,true);
      return 0;
    },
    clock_time_get(id, precision, ptr) {
      const ns = BigInt(Math.trunc((globalThis.performance?.now() ?? Date.now()) * 1e6));
      new DataView(x.memory.buffer).setBigUint64(ptr,ns,true);
      return 0;
    },
    proc_exit(code) { throw Error('ChessSense exited · ' + code); },
    // No filesystem, preopened directory, input stream or environment is exposed.
    environ_sizes_get(count, bytes) {
      const view = new DataView(x.memory.buffer);
      view.setUint32(count,0,true);
      view.setUint32(bytes,0,true);
      return 0;
    },
    environ_get() { return 0; },
    fd_read() { return 8; }, fd_close() { return 8; }, fd_seek() { return 70; },
    fd_fdstat_get() { return 8; }, fd_fdstat_set_flags() { return 8; },
    fd_prestat_get() { return 8; }, fd_prestat_dir_name() { return 8; },
    path_open() { return 76; }, poll_oneoff() { return 52; },
  };
  const {instance} = await WebAssembly.instantiate(moduleBytes, {wasi_snapshot_preview1:wasi});
  x = instance.exports;
  x._initialize();
  new Uint8Array(x.memory.buffer, x.weights(), weights.length).set(weights);
  if (!x.setup()) throw Error('ChessSense initialization failed');
  const encoder = new TextEncoder(), decoder = new TextDecoder();
  return (fen, limit = 3, collect = true) => {
    validate(fen, limit);
    const input = encoder.encode(fen + '\0');
    new Uint8Array(x.memory.buffer, x.board(), input.length).set(input);
    const length = x.play(limit, collect ? 1 : 0);
    if (!length) throw Error('ChessSense search failed');
    const packet = decoder.decode(new Uint8Array(x.memory.buffer, x.result(), length));
    const [best, depth, raw, completedDepth, selectedRaw, nodes, evals, root, rows, stopped] = JSON.parse(packet);
    return {best, depth, raw, score:score(raw), kind:kind(raw), nodes, limit, completedDepth,
      selectedRaw, evals:collect ? evals : null, root:evaluation(root), ...trace(rows, stopped)};
  };
}
