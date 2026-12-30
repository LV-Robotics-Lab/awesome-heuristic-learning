import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {decode,ladder,scores} from '../../docs/lab/codefield/decode.js';
const dir='docs/lab/codefield/original/';
const psnr=scores(fs.readFileSync(dir+'psnr.csv','utf8'));
for(const {id,tiny} of ladder){
  const t=performance.now();
  const m=decode(fs.readFileSync(dir+id+'.py','ascii'),id);
  const hash=createHash('sha256').update(m.b).digest('hex');
  const ref=JSON.parse(fs.readFileSync('render-qa/'+id+'.json'));
  console.log(id,m.b.length,Math.round(performance.now()-t)+' ms',psnr[id].mean.toFixed(6),hash);
  if(!tiny)assert.equal(hash,ref.coeffInt8);
}
