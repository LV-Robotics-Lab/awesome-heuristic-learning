import init from './engine.mjs';

export async function solver() {
  const mod=await init();
  let n=0;
  function result(count) {
    if(!count)throw new Error('Invalid schedule');
    const offset=mod._shopData()>>>2;
    return mod.HEAP32.slice(offset,offset+count);
  }
  function solve(input,mode,seed) {
    const [jobs,machines]=input;
    if(!Number.isInteger(jobs)||!Number.isInteger(machines)||jobs<1||machines<1||jobs>50||machines>20||
        ![1,2,3,6].includes(mode)||![8191,16381,32771].includes(seed))throw new Error('Unknown schedule');
    n=jobs*machines;
    if(input.length!==2+2*n)throw new Error('Incomplete route');
    for(let j=0;j<jobs;j++) {
      const machinesUsed=new Set();
      for(let i=0;i<machines;i++){
        const x=j*machines+i,m=input[2*x+2],p=input[2*x+3];
        if(!Number.isInteger(m)||m<0||m>=machines||!Number.isInteger(p)||p<0||p>10000||machinesUsed.has(m))
          throw new Error('Invalid operation');
        machinesUsed.add(m);
      }
    }
    mod.HEAP32.set(input,mod._shopInput()>>>2);
    const raw=result(mod._shopRun(mode,seed));
    const saves=[];
    for(let i=10+n;i<raw.length;i+=6)saves.push(Array.from(raw.subarray(i,i+6)));
    return {summary:Array.from(raw.subarray(0,8)),split:raw[8],best:raw[9],
      starts:Array.from(raw.subarray(10,10+n)),saves};
  }
  function stage(id) {
    if(!Number.isInteger(id)||id<1||id>16384)throw new Error('Unknown evaluation');
    const raw=result(mod._shopStage(id));
    const [i,cost,parent,a,b,step,restart,until,trial,rule,allowed,chosen,best,front,kick,before,nPath,nBuild]=raw;
    let position=18;
    const take=k=>raw.subarray(position,(position+=k));
    return {i,cost,parent,a,b,step,restart,until,trial,rule,allowed,chosen,best,front,kick,before,
      end:take(n),prev:take(n),next:take(n),order:take(n),info:take(3*n),path:take(nPath),dispatch:take(nBuild),visits:raw.subarray(position)};
  }
  return {solve,stage};
}
