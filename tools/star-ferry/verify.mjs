// Usage: node verify.mjs <scratch dir> [--write]
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {decide,settings} from '../../docs/lab/star-ferry/pilot.js';

const bytes=readFileSync(join(process.argv[2],'oracle.bin'));
const routes=readFileSync(join(process.argv[2],'routes.csv'),'utf8').trim().split(/\r?\n/).slice(1);
assert.equal(routes.length,20000);
assert.equal(bytes.length,8+20000*784);
assert.deepEqual([...bytes.subarray(0,8)],settings);
const summary={routes:routes.length,decisions:0,laneValues:0,overrides:0,rulePoints:0,networkPoints:0,
  wins:0,ties:0,losses:0,oracleSHA256:createHash('sha256').update(bytes).digest('hex')};
const selected=[];
const move=d=>d<0?'a':d>0?'d':'.';
for(let index=0;index<routes.length;index++){
  const [rid,seed,rule,neural,...targets]=routes[index].split(',');
  const begin=8+784*index;
  assert.equal(+rid,index+1);
  assert.equal(+seed,bytes.readUInt32LE(begin));
  const inputs=Array.from({length:30},(_,turn)=>{
    const i=begin+4+26*turn;
    return [bytes[i+1],bytes[i+2]];
  });
  const decisions=[];
  let prev=3,other=3;
  for(let turn=0;turn<30;turn++){
    const i=begin+4+26*turn;
    const lane=bytes[i],raw=bytes[i+3],to=bytes[i+4],nn=bytes[i+6];
    assert.equal(lane,prev);
    assert.equal(move(to-lane),rule[turn]);
    assert.equal(move(nn-other),neural[turn]);
    let mask=0;
    for(const evt of decide(lane,inputs.slice(turn,turn+5))){
      if(evt.key==='extend'&&evt.j===0){
        for(let x=0;x<7;x++){
          assert.equal(evt.value[x],bytes.readInt16LE(i+8+x*2));
          summary.laneValues++;
        }
        mask|=1;
      }
      if(evt.key==='proposal'){assert.equal(evt.value,raw);mask|=2}
      if(evt.key==='choice'){assert.equal(evt.value,to);mask|=4}
    }
    assert.equal(mask,7);
    summary.decisions++;
    if(raw!==to)summary.overrides++;
    prev=to;other=nn;
    const a=bytes.readUInt16LE(i+22),b=bytes.readUInt16LE(i+24);
    decisions.push([lane,raw,to,nn,a,b]);
    if(turn===29){
      assert.deepEqual([a,b,bytes[i+5],bytes[i+7],to,nn],targets.map(Number));
      summary[a>b?'wins':a<b?'losses':'ties']++;
      summary.rulePoints+=a;summary.networkPoints+=b;
    }
  }
  if([1,2,3,4,997,1477,2352,2414].includes(+rid))selected.push({id:+rid,seed:+seed,inputs,decisions});
}
for(const [url,data] of [['../../docs/lab/star-ferry/windows.json',selected],['results.json',summary]]){
  const path=new URL(url,import.meta.url),body=JSON.stringify(data,null,Array.isArray(data)?0:2)+'\n';
  if(process.argv.includes('--write'))writeFileSync(path,body);
  else assert.equal(readFileSync(path,'utf8'),body);
}
console.log(summary);
