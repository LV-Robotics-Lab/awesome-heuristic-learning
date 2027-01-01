import {browserRun} from './serve.mjs';
import {writeFileSync} from 'node:fs';

await browserRun(async(page,base,chrome)=>{
  const result=await page.evaluate(async()=>{
    const [reference,source,{simulation,names,duration,palm}]=await Promise.all([
      import('/inhand/motion.js'),import('/lab/card-inhand/source.js'),import('/lab/card-inhand/sim.js')]);
    const [{mj,assets},files]=await Promise.all([reference.load(),source.resources(new AbortController().signal)]);
    const sim=simulation(files);
    const fields=['q','v','clock','ctrl','pos','rot','torque','force','com'];
    const runs=[],opCount={};
    let steps=0,exactValues=0;
    for(let i=0;i<12;i++)for(const push of ['none','wrist','finger']){
      const original=new reference.Hand(mj,assets,i);
      const start=sim.reset(i);
      let sum=0,square=0,frames=0,peak=0;
      function check(frame,step){
        const fail=k=>{throw Error([names[i],push,step,k].join(' '))};
        if(step!==frame.tick||original.index!==frame.after.index)fail('tick');
        for(const k of fields){
          const a=original[k],b=sim.hand[k];
          if(a.length!==b.length)fail(k+'.length');
          for(let j=0;j<a.length;j++)if(a[j]!==b[j])fail(k+'['+j+']');
          exactValues+=a.length;
        }
        const seen={};
        let n=0,previous=frame.before.omega;
        for(const {op,args} of frame.events){
          opCount[op]=(opCount[op]||0)+1;
          seen[op]=(seen[op]||0)+1;
          if(op==='sense'&&args[2]!==previous)fail('sensed spin');
          if(op==='grip'&&step&&args[4]!==original.ctrl[5+args[0]*4])fail('drive');
          if(op==='pulse'&&args[0]!==step-1200)fail('pulse');
          if(op==='issue'){
            for(let j=0;j<19;j++)if(args[j]!==original.ctrl[j])fail('command '+j);
            n=args.length;
          }
          if(op==='advance'&&(args[0]!==original.clock[0]||args[1]!==original.v.at(-2)))fail('step');
        }
        if(seen.span!==original.parts.length||seen.nearest!==seen.span||seen.grip!==2||seen.curl!==3)fail('geometry or finger loop');
        if(step?(n!==19||!seen.advance||seen.forward):(!seen.forward||!seen.init||seen.advance))fail('call path');
        if(!!seen.pulse!==(push!=='none'&&step>1200&&step<=1340))fail('pulse window');
        if(step>1000){
          const speed=original.v.at(-2);
          sum+=speed;square+=(speed-3.8)**2;frames++;peak=Math.max(peak,Math.abs(speed));
        }
      }
      check(start,0);
      for(let step=1;step<=duration;step++){
        let hit;
        if(step===1201&&push!=='none'){
          hit=push==='wrist'?palm(original):{
            body:8,side:-1,direction:[-.2,.8,-Math.sqrt(.32)],
            point:Array.from(original.com.slice(24,27),(v,k)=>1000*v+[8,-3,6][k])};
          original.push(hit);
        }
        original.advance(1);
        check(hit?sim.push(hit):sim.seek(step),step);
        steps++;
      }
      const end=sim.hand.v.at(-2);
      sim.seek(1064);
      const replay=sim.seek(duration);
      if(replay.after.omega!==end||original.q.some((v,k)=>v!==sim.hand.q[k]))throw Error('rewind '+i+' '+push);
      runs.push({index:i,name:names[i],id:assets.items[i].id,parts:original.parts.length,push,steps:duration,spinAfter1s:{
        mean:sum/frames,rmseTo3_8:Math.sqrt(square/frames),maxAbs:peak,last:end},finalZ:original.pos[62]});
      original.dispose();
    }
    sim.close();
    return {sha:source.sha,engine:mj._version(),digests:source.digests,fields,steps,exactValues,opCount,runs};
  });
  console.log(JSON.stringify({chrome,runs:result.runs.length,steps:result.steps,
    exactValues:result.exactValues,opCount:result.opCount,first:result.runs[0]},null,2));
  if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify({chrome,...result},null,2)+'\n');
});
