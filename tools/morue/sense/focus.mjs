// SPDX-License-Identifier: GPL-3.0-only
// Show the exact root tests referenced in the two guided positions.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {strict as assert} from 'node:assert';
import {prepare} from '../../../docs/lab/morue/sense/engine.js';

const here = file => new URL(file,import.meta.url);
const load = file => read(here('../../../docs/lab/morue/sense/'+file));
const search = await prepare({wasm:load('engine.wasm'),table:load('table.bin')});
const positions = read(here('./upstream/chesssense/referee/openings/dev.fen'),'utf8').trim().split(/\r?\n/);
const out = {};
for (const [id,choices,budget] of [[1692,[121,139,142],[261]],[696,[185,187],[]]]) {
  const fen = positions[id-1];
  const runs = [];
  for (const limit of [1,2,3,4,20000]) {
    const {calls,interrupted,root,...result} = search(fen,limit);
    const pick = limit===4 ? choices : limit===20000 ? budget : [];
    const rows = pick.map(candidate => ({candidate,...calls[candidate-1]}));
    if (interrupted) rows.push({candidate:calls.length+1,...interrupted});
    runs.push({...result,finished:calls.length,rows});
  }
  out['dev'+id] = {fen,runs};
}
const path = here('./focus.json');
if (process.argv.includes('--write')) write(path,JSON.stringify(out,null,2)+'\n');
else assert.deepEqual(out,JSON.parse(read(path,'utf8')));
for (const [name,value] of Object.entries(out)) console.log(name,value.runs.map(r => r.best));
