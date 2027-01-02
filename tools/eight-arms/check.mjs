import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const [path='ready/docs/lab/eight-arms',audit='audit',subset='']=process.argv.slice(2)
const {assets,cell,restart,advance,hashes}=await import(pathToFileURL(resolve(path+'/cell.mjs')))
const module=await WebAssembly.compile(fs.readFileSync(path+'/engine.bin'))
const read=name=>new Uint8Array(gunzipSync(fs.readFileSync(path+'/data/'+name)))
const json=file=>JSON.parse(fs.readFileSync(audit+'/'+file+'.json'))
const results=[]
for(const {key} of json('menu').filter(r=>r.key.includes(subset))){
  const world=cell(module,await assets(key,read))
  for(const policy of ['planner','planner_short']){
    const s=restart(world,policy)
    const {record,checkpoints}=json(key+'_'+policy)
    if(await hashes(s.tape)!==record.sha256)throw Error('Tape mismatch')
    let maxQ=0,maxV=0,bad=0,arms=0
    for(let k=0;k<checkpoints.length;k++){
      if(k)advance(s)
      const ref=checkpoints[k]
      for(const col of ['q','v','wait','owner']){
        const a=s[col],b=ref[col].flat()
        for(let j=0;j<b.length;j++){
          const gap=Math.abs(a[j]-b[j])
          if(col==='q')maxQ=Math.max(maxQ,gap)
          if(col==='v')maxV=Math.max(maxV,gap)
          if((gap>1e-6||!Number.isFinite(gap))&&bad++<4)console.error(key,policy,k,col,j,a[j],b[j])
        }
      }
      arms+=s.wait.length
    }
    if(!s.stopping)throw Error('Timing mismatch')
    for(let j=0;!s.done&&j<100;j++)advance(s)
    const unequal=Object.keys(s.report).filter(k=>JSON.stringify(s.report[k])!==JSON.stringify(record[k]))
    console.log(key,policy,s.report.solved,s.report.makespan_s,maxQ,maxV,bad,s.samples,unequal)
    results.push({key,policy,report:s.report,samples:s.samples,checkpoints:checkpoints.length,arms,maxQ,maxV,bad,unequal})
    if(bad||unequal.length)process.exitCode=1
  }
  world.api.finish()
}
if(!subset)fs.writeFileSync(audit+'/verified.json',JSON.stringify(results))
