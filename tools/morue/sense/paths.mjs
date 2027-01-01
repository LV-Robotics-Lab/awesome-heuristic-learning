// SPDX-License-Identifier: GPL-3.0-only
// Capture each distinct first-evaluation path observed for each root position, using local bytes.
import {createRequire} from 'node:module';
import {appendFileSync,readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';

const [fixture, output] = process.argv.slice(2);
if (!fixture || !output) throw Error('paths.mjs NATIVE.json TEST.gz');
const reference = JSON.parse(readFileSync(fixture,'utf8'));
const {chromium} = createRequire(import.meta.url)('playwright-core');
const browser = await chromium.launch({headless:true, channel:process.env.HP_BROWSER||'chrome',
  args:['--disable-background-networking','--disable-gpu','--js-flags=--wasm-num-compilation-tasks=1']});
const page = await browser.newPage();
const asset = file => readFileSync(new URL('../../../docs/lab/morue/sense/'+file,import.meta.url));
const files = new Map([
  ['/', ['text/html','<!doctype html><title>ChessSense path verification</title>']],
  ['/engine.js',['text/javascript',asset('engine.js')]],
  ['/weights.mjs',['text/javascript',readFileSync(new URL('./weights.mjs',import.meta.url))]],
  ['/engine.wasm',['application/wasm',asset('engine.wasm')]],
  ['/table.bin',['application/octet-stream',asset('table.bin')]],
  ['/native.json',['application/json',JSON.stringify(reference)]],
]);
try {
  await page.route('**/*', route => {
    const url = new URL(route.request().url()), row = files.get(url.pathname);
    if (url.host !== 'chess-sense.test' || !row) return route.abort();
    return route.fulfill({status:200,contentType:row[0],body:row[1]});
  });
  await page.goto('https://chess-sense.test/');
  await page.evaluate(async () => {
    const {prepare} = await import('./engine.js');
    const {tableProbe} = await import('./weights.mjs');
    window.search = await prepare();
    window.probe = tableProbe(new Uint8Array(await (await fetch('./table.bin')).arrayBuffer()));
    window.ref = await (await fetch('./native.json')).json();
  });
  writeFileSync(output, '');
  for (let start=0;start<reference.rows.length;start+=25) {
    const block = await page.evaluate((offset) => {
      const rows = [];
      for (const [fen,root,...expected] of window.ref.rows.slice(offset,offset+25)) {
        const moves = new Set(), seen = new Map(), wins = new Set();
        let events = 0, inspected = 0;
        for (const [index,limit] of window.ref.limits.entries()) {
          const r = window.search(fen,limit);
          if ([r.best,r.depth,r.nodes,r.kind,r.score].some((v,k)=>v!==expected[index][k]))
            throw Error('Reference mismatch ' + fen);
          wins.add(r.best);
          if ((r.root?.raw ?? null)!==root) throw Error('Static mismatch ' + fen);
          if (r.interrupted) r.calls.push(r.interrupted);
          for (const {move,leaf} of r.calls) {
            ++events;
            moves.add(move);
            if (!leaf) continue;
            if (leaf.path[0]!==move) throw Error('Root mismatch ' + fen);
            ++inspected;
            const key = leaf.path.join(' ');
            const string = leaf.fen + '|' + leaf.raw;
            const previous = seen.get(key);
            if (previous) {
              if (previous[0]!==string) throw Error('Repeated path changed ' + key);
              ++previous[1];
            } else {
              const p = window.probe(leaf.fen);
              if (p.base!==leaf.base || p.phase!==leaf.phase || p.square.some((v,i)=>v!==leaf.square[i]))
                throw Error('Weight mismatch ' + key);
              seen.set(key,[string,1]);
            }
          }
        }
        rows.push(JSON.stringify({fen,events,inspected,moves:[...moves],wins:[...wins],seen:[...seen]}));
      }
      return rows.join('\n')+'\n';
    },start);
    appendFileSync(output, gzipSync(block,{level:1}));
    if ((start+25)%250===0 || start+25>=reference.rows.length)
      console.log(browser.version(),Math.min(start+25,reference.rows.length));
  }
} finally {
  const closed = browser.close();
  let timer;
  try { await Promise.race([closed,new Promise(resolve => { timer = setTimeout(resolve,7000); })]); }
  finally { clearTimeout(timer); }
}
