// Use the original local optimizer unmodified. Its time budget is wall clock.
import * as original from './upstream.mjs';
import * as swing from './upstream.mjs?swing';
import {strict as assert} from 'node:assert';
function params(code){
  const body=/const P = \{([^}]+)/.exec(code)?.[1];
  return Object.fromEntries([...body.matchAll(/(\w+):\s*([\d.-]+)/g)].map(m=>[m[1],Number(m[2])]));
}
for(const [name,frozenKey,{codeOf,evaluate}] of [['A','lab-final',original],['B','lab-swing',swing]])
for(const key of ['gen0','lab-start']){
  const initial=evaluate(key);
  const result=evaluate(key,{tune:true});
  console.log(name,key,initial.passCount,'→',result.passCount,'of',result.totalSeeds,result.avgScore,'points',
    result.localEvals,'local evaluations',result.evalMs,'ms');
  if(key==='gen0'){assert.equal(result.localEvals,1);continue}
  const actual=params(result.tunedCode||codeOf(key)),frozen=params(codeOf(frozenKey));
  console.table(Object.keys(frozen).map(name=>({name,start:params(codeOf(key))[name],frozen:frozen[name],actual:actual[name]})));
  console.log(result.tunedCode===codeOf(frozenKey)?
    'Frozen source reproduced.':'This timed search differs from the frozen source. Verify the checked-in settings separately.');
}
