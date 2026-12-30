// Copyright (c) 2026 Alex.Zhang for the original programs and parity test.
// SPDX-License-Identifier: LicenseRef-MITNC-1.0 — see LICENSE.txt.
// Optional local check. This worker returns only comparison statistics.
// Nothing computed here drives the live hand.
import {P,js,py,jsHash,pyHash} from './original.js';
import {digest,CUT} from './samples.js';
import {fresh,tick} from './engine.js';
import {runtime} from '../jepa2265/source.js';

async function compare({X,p}){
  const hash=s=>digest(new TextEncoder().encode(s));
  if(await hash(py)!==pyHash||await hash(js)!==jsHash||'P='+P.toString()!==js)
    throw Error('Unexpected program');
  const out=P(X,p),other=P(X.map((row,i)=>i<CUT?row:row.map(n=>n+9999)),p);
  let first=null,init=0,delta=0,exact=true;
  const state=fresh({X,p});
  for(let i=0;i<293;i++)for(const _ of tick(state)){}
  for(let i=0;i<10000;i++){
    for(let j=0;j<20;j++){
      const a=out[i][j];
      if(!Number.isFinite(a))throw Error('Non-finite output');
      if(!Object.is(a,state.O[i][j]))exact=false;
      if(!i)init=Math.max(init,Math.abs(a-p[j]));
      if(i<4040)delta=Math.max(delta,Math.abs(a-other[i][j]));
      if(first===null&&a!==other[i][j])first=i;
    }
  }
  postMessage({phase:'js',init,exact,delta,first});
  const python=await runtime();
  const put=(name,floats)=>python.FS.writeFile(name,new Uint8Array(new Float64Array(floats).buffer));
  put('signals.bin',X.flat());
  put('pose.bin',p);
  put('js.bin',out.flat());
  python.runPython(py);
  const result=python.runPython(`
X = fromfile('signals.bin', '<f8').reshape(11790,16)
p = fromfile('pose.bin', '<f8')
Y = fromfile('js.bin', '<f8').reshape(10000,20)
Y64 = P(X, p)
Y32 = P(X.astype('f'), p.astype('f')).astype('f')
X[5790:] += 9999
d = abs(Y64[:4040]-P(X,p)[:4040]).max()
import json
json.dumps([float(abs(Y64-Y).max()), float(abs(Y32-Y).max()), float(d)], allow_nan=False)
`);
  const [diff64,diff32,causal]=JSON.parse(result);
  postMessage({phase:'py',diff64,diff32,causal});
}
self.onmessage=e=>compare(e.data).catch(()=>postMessage({phase:'unavailable'}));
