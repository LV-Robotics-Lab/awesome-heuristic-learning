import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const [path='ready/docs/lab/eight-arms',audit='audit',subset='']=process.argv.slice(2)
const lib=name=>import(pathToFileURL(resolve(path+'/'+name+'.mjs')))
const {assets,cell}=await lib('cell')
const {decode,restartReference,millisecond}=await lib('reference')
const module=await WebAssembly.compile(fs.readFileSync(path+'/engine.bin'))
const read=name=>new Uint8Array(gunzipSync(fs.readFileSync(path+'/data/'+name)))
const json=file=>JSON.parse(fs.readFileSync(audit+'/'+file+'.json'))
const results=[]
for(const r of json('reference').filter(v=>!subset||String(v.episode)===subset)){
  const k=r.episode
  const world=cell(module,await assets('cuarms'+k,read))
  const ref=new Float64Array(Uint8Array.from(fs.readFileSync(audit+'/gpu'+k+'.bin')).buffer)
  const source=await decode(read('gpu'+k+'.bin'),r)
  const s=restartReference(world,source)
  let maxQ=0,maxDepth=0,missed=0,wrongHold=0,first=null
  for(let i=0;!s.done;i++){
    if(s.accepted!==ref[i*58+57])wrongHold++
    millisecond(s)
    for(let j=0;j<56;j++)maxQ=Math.max(maxQ,Math.abs(s.q[j]-ref[i*58+j]))
    const expected=ref[i*58+56]
    maxDepth=Math.max(maxDepth,Math.abs(s.dist-expected))
    if((s.dist<=0)!==(expected<=0)){
      first||={at:i,s:s.dist,expected}
      missed++
    }
  }
  const matches=JSON.stringify(s.report)===JSON.stringify(r.native)
  console.log(k,s.at+1,r.samples,maxQ,maxDepth,missed,wrongHold,matches,'peak',s.peak?.at,first)
  if(!matches||wrongHold||missed||maxQ>1e-8||s.at+1!==r.samples)process.exitCode=1
  results.push({key:'cuarms'+k,report:s.report,peak:s.peak,count:s.at+1,contactMS:s.contacts,maxQ,maxDepth,missed,wrongHold,matches,first})
  world.api.finish()
}
if(!subset)fs.writeFileSync(audit+'/gpu-verified.json',JSON.stringify(results))
