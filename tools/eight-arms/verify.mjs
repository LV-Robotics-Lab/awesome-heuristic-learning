// Compare the browser to fresh local Python checkpoints. /private exists only
// on the loopback test server. The public viewer never loads those files.
import {local} from '../dyno/local.mjs'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
const audit=resolve(process.argv[2]||'audit')
const {page,close,errors,version}=await local([audit])
const checks=[]
try{
  const menu=await page.evaluate(async()=>{
    const get=path=>fetch('/private/'+path+'.json').then(r=>r.json())
    const lib=path=>import('/lab/eight-arms/'+path+'.mjs')
    const [model,cell,ik,gpu,native,targets,reference,menu]=await Promise.all([
      lib('load'),lib('cell'),lib('proposal'),lib('reference'),get('native'),get('ik'),get('reference'),get('menu')])
    window.tools={get,loader:model.loader(),cell,ik,gpu,native,targets,reference}
    return menu
  })
  for(const {key,group,seed} of menu){
    const r=await page.evaluate(async({key,group,seed})=>{
      const {get,loader,cell,ik,gpu,native,targets,reference}=window.tools
      const w=await loader.world(key)
      const result={key,run:[]}
      const fail=msg=>{throw Error(key+' '+msg)}
      const check=(a,b)=>{if(a.length!==b.length)fail('shape mismatch');return a.reduce((m,v,j)=>Math.max(m,Math.abs(v-b[j])),0)}
      const probe=targets[key],candidates=ik.candidates(w)
      const pairs=candidates.dist.flatMap((row,t)=>row.flatMap((d,a)=>d<.902?[[t,a]]:[]))
      if(pairs.length!==probe.pairs.length)fail('wrong pair count')
      const trial=result.IK={count:pairs.length,iterations:0,solved:0,routes:0,maxDist:check(candidates.dist.flat(),probe.dist.flat()),maxIter:0,maxPath:0}
      for(const pair of probe.pairs){
        const {t,a,solved,path,iterations}=pair
        const now=ik.sample(w,candidates,t,a)
        if(solved!==now.solved||Boolean(path)!==Boolean(now.path)||now.margin!==probe.margin)fail('IK pair '+[t,a])
        trial.iterations+=iterations.length
        trial.solved+=Number(solved);trial.routes+=Number(!!path)
        trial.maxIter=Math.max(trial.maxIter,check(now.iterations.flatMap(i=>i.q),iterations.flat()))
        trial.maxPath=Math.max(trial.maxPath,check((now.path||[]).flat(),(path||[]).flat()))
      }
      if(!(trial.maxIter<2e-5&&trial.maxPath<2e-5&&trial.maxDist<1e-12))fail('IK error')
      for(const policy of ['planner','planner_short']){
        const s=cell.restart(w,policy)
        const {record,checkpoints}=await get(key+'_'+policy)
        if(await cell.hashes(s.tape)!==record.sha256)fail('velocity checksum')
        let maxQ=0,maxV=0
        for(let k=0;k<checkpoints.length;k++){
          if(k)cell.advance(s)
          const r=checkpoints[k]
          maxQ=Math.max(maxQ,check(r.q,s.q));maxV=Math.max(maxV,check(r.v.flat(),s.v))
          if(check(r.wait,s.wait)||check(r.owner,s.owner))fail(policy+' target mismatch at '+k)
        }
        if(!s.stopping||maxQ!==0||maxV!==0)fail(policy+' drift')
        while(!s.done&&s.settles<=100)cell.advance(s)
        if(!s.done||record.differences.length||Object.keys(s.report).some(k=>JSON.stringify(record[k])!==JSON.stringify(s.report[k])))fail(policy+' score')
        result.run.push({policy,report:s.report,maxQ,maxV,checks:checkpoints.length,samples:s.samples,ticks:s.tick})
      }
      if(group==='cuarms'){
        const r=reference[seed],name='gpu'+seed+'.bin'
        const [wire,baseline]=await Promise.all([loader.read(name),fetch('/private/'+name).then(r=>r.arrayBuffer())])
        const s=gpu.restartReference(w,await gpu.decode(wire,r)),ref=new Float64Array(baseline)
        let maxQ=0,maxDepth=0
        for(let k=0;!s.done;k++){
          if(s.accepted!==ref[k*58+57])fail('baseline hold '+k)
          gpu.millisecond(s)
          maxQ=Math.max(maxQ,check(s.q,ref.subarray(k*58,k*58+56)))
          const depth=ref[k*58+56]
          maxDepth=Math.max(maxDepth,Math.abs(depth-s.dist))
          if((s.dist<=0)!==(depth<=0))fail('baseline contact at '+k)
        }
        if(s.at+1!==r.samples||maxQ!==0||!(maxDepth<1e-12)||JSON.stringify(s.report)!==JSON.stringify(r.native))fail('baseline drift')
        result.comparator={report:s.report,maxQ,maxDepth,samples:s.at+1,contactMS:s.contacts,peak:s.peak?.at??null}
      }
      w.api.finish()
      return result
    },{key,group,seed})
    checks.push(r)
    console.log(key,r.run.map(s=>s.report.solved),r.IK.solved,r.IK.routes,r.IK.maxIter,r.comparator?.maxDepth??'-')
  }
  if(errors.length)throw Error(errors.join('\n'))
  writeFileSync(audit+'/browser.json',JSON.stringify({version,checks},null,2)+'\n')
}finally{await close()}
