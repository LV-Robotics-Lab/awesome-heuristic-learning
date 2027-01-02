import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const [path='ready/docs/lab/eight-arms',audit='audit',subset='']=process.argv.slice(2)
const lib=name=>import(pathToFileURL(resolve(path+'/'+name+'.mjs')))
const {assets,cell}=await lib('cell')
const {candidates,sample}=await lib('proposal')
const module=await WebAssembly.compile(fs.readFileSync(path+'/engine.bin'))
const read=name=>new Uint8Array(gunzipSync(fs.readFileSync(path+'/data/'+name)))
const json=file=>JSON.parse(fs.readFileSync(audit+'/'+file+'.json'))
const results=[]
const worst=(a,b)=>a.length===b.length?Math.max(0,...a.map((x,i)=>Math.abs(x-b[i]))):Infinity
const refs=json('ik')
for(const {key} of json('menu').filter(r=>r.key.includes(subset))){
  const world=cell(module,await assets(key,read)),ref=refs[key],sieve=candidates(world)
  const maxD=worst(sieve.dist.flat(),ref.dist.flat())
  const expected=ref.pairs.map(({t,a})=>[t,a])
  const actual=sieve.dist.flatMap((row,t)=>row.flatMap((d,a)=>d<.902?[[t,a]]:[]))
  if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Filter mismatch')
  const diffs=[]
  let count=0,maxQ=0,maxP=0,made=0,valid=0,steps=0,first
  for(const r of ref.pairs){
    const s=sample(world,sieve,r.t,r.a)
    if(s.margin!==ref.margin)throw Error('Margin mismatch')
    const qdiff=worst(s.iterations.map(i=>i.q).flat(),r.iterations.flat())
    const pdiff=worst((s.path||[]).flat(),(r.path||[]).flat())
    maxQ=Math.max(maxQ,qdiff);maxP=Math.max(maxP,pdiff)
    count++;made+=s.solved;valid+=!!s.path;steps+=s.iterations.length
    if(!first&&s.path)first=[s.t,s.a]
    if(r.solved!==s.solved||qdiff>2e-5||pdiff>2e-5){
      diffs.push([r.t,r.a,r.solved,s.solved,qdiff,pdiff])
      if(diffs.length<2)console.error(r.t,r.a,r.solved,s.solved,qdiff,pdiff,s.iterations.map((z,i)=>worst(z.q,r.iterations[i]||[])).slice(-8))
    }
  }
  console.log(key,count,made,valid,maxD,maxQ,maxP,diffs.length,first)
  results.push({key,count,made,valid,maxD,maxQ,maxP,diffs,first,steps})
  if(diffs.length)process.exitCode=1
  world.api.finish()
}
if(!subset)fs.writeFileSync(audit+'/ik-compared.json',JSON.stringify(results))
