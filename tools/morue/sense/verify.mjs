// SPDX-License-Identifier: GPL-3.0-only
import {readFileSync as read, writeFileSync as write} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {audit} from './audit.mjs';
import {prepare} from '../../../docs/lab/morue/sense/engine.js';

const [input,output,...options] = process.argv.slice(2);
if (!input || !output) throw Error('verify.mjs NATIVE.json SUMMARY.json [--chrome] [--off]');
const reference = JSON.parse(read(input,'utf8'));
const collect = !options.includes('--off');
const asset = name => read(new URL('../../../docs/lab/morue/sense/' + name,import.meta.url));
const progress = (index,errors) => console.log(index,'positions,',errors,'mismatches');
const start = performance.now();
let result;
if (options.includes('--chrome')) {
  const {chromium} = createRequire(import.meta.url)('playwright-core');
  const resources = new Map([
    ['/', ['text/html','<!doctype html><title>ChessSense conformance</title>']],
    ['/engine.js',['text/javascript',asset('engine.js')]],
    ['/weights.mjs',['text/javascript',read(new URL('./weights.mjs',import.meta.url))]],
    ['/audit.mjs',['text/javascript',read(new URL('./audit.mjs',import.meta.url))]],
    ['/engine.wasm',['application/wasm',asset('engine.wasm')]],
    ['/table.bin',['application/octet-stream',asset('table.bin')]],
    ['/ref.json',['application/json',JSON.stringify(reference)]],
    ['/worker.js',['text/javascript', [
      "import {audit} from './audit.mjs';",
      "import {prepare} from './engine.js';",
      "try {",
      "  const [search,ref]=await Promise.all([prepare(),fetch('./ref.json').then(r=>r.json())]);",
      "  const table = new Uint8Array(await (await fetch('./table.bin')).arrayBuffer());",
      "  postMessage(audit(search,ref,(i,n)=>postMessage([i,n])," + collect + ",table));",
      "} catch(e) { postMessage({error:e.stack ?? String(e)}) }",
    ].join('\n')]],
  ]);
  const server = createServer((req,res) => {
    const row = resources.get(req.url.split('?')[0]);
    if (!row) { res.writeHead(404);res.end();return; }
    res.writeHead(200,{'Content-Type':row[0],'Cache-Control':'no-store'});
    res.end(row[1]);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  let browser;
  try {
    browser = await chromium.launch({headless:true,channel:process.env.HP_BROWSER||'chrome',
      args:['--disable-background-networking','--disable-gpu','--js-flags=--wasm-num-compilation-tasks=1']});
    const page = await browser.newPage();
    page.on('console', message => { if (message.text().startsWith('Checked')) console.log(message.text()); });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    result = await page.evaluate(() => new Promise((yes,no) => {
      const worker = new Worker('./worker.js',{type:'module'});
      worker.onmessage = ({data}) => {
        if (Array.isArray(data)) console.log('Checked',...data);
        else { worker.terminate(); data.error ? no(Error(data.error)) : yes(data); }
      };
      worker.onerror = e => no(Error(e.message));
    }));
    result.host = 'Chrome ' + browser.version();
    console.log('Finished',result.host);
  } finally {
    server.close();
    server.closeAllConnections();
    if (browser) {
      const closed = browser.close();
      let timer;
      try { await Promise.race([closed,new Promise(resolve => { timer = setTimeout(resolve,7000); })]); }
      finally { clearTimeout(timer); }
    }
  }
} else {
  const search = await prepare({wasm:asset('engine.wasm'),table:asset('table.bin')});
  result = audit(search,reference,progress,collect,asset('table.bin'));
  result.host = 'Node.js ' + process.version;
}
write(output,JSON.stringify(result,null,2)+'\n');
console.log(result.host,result.count,'positions', Object.values(result.limits).map(r => r.matched),
            ((performance.now()-start)/1000).toFixed(1) + 's');
if (result.mismatches.length) { console.log(result.mismatches.slice(0,4));process.exitCode=1; }
