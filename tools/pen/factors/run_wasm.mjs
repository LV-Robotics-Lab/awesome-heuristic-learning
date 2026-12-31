// node run_wasm.mjs /path/to/awesome-heuristic-learning /path/to/work [--smoke]
// Same Node/WASM modules as tools/pen/grips.mjs. All inputs are local.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'

const [repo,work,...args]=process.argv.slice(2)
assert(repo&&work&&args.every(s=>/^(?:--smoke|--batch=[1-9][0-9]*|--limit=[1-9][0-9]*)$/.test(s)))
const local=f=>pathToFileURL(resolve(repo,f)).href
const {loadLocal}=await import(local('tools/pen/load.mjs'))
const {observe}=await import(local('docs/lab/pen/index.js'))
const {drops,validationHash}=await import(local('docs/lab/pen/inputs.js'))
const sha=x=>createHash('sha256').update(x).digest('hex')
const raw=readFileSync(join(work,'plan.json'))
const {center,hashes,plans,jobs,samples}=JSON.parse(raw)
const packed=gunzipSync(readFileSync(join(repo,'docs/lab/pen/releases.bin')))
assert.equal(sha(packed),validationHash)
function release(s){
  if(s>=845230&&s<845358)return drops[s-845230]
  assert(s>=1845230&&s<1846254)
  const row=Array.from({length:19},(_,i)=>packed.readDoubleLE(8*((s-1845230)*19+i)))
  return {q:row.slice(0,7),offset:row.slice(7,10),rotation:row.slice(10)}
}
const {sim,mj}=await loadLocal(null)
const smoke=args.includes('--smoke')
const list=smoke?samples:jobs
assert.equal(list.length,smoke?8:2599)
const out=join(work,smoke?'sample-wasm':'wasm')
mkdirSync(out,{recursive:true})
const option=name=>Number(args.find(x=>x.startsWith('--'+name+'='))?.split('=')[1]||0)
const batch=option('batch')||16,limit=option('limit')
const identity={plan:sha(raw),sample:smoke,batch,node:process.version,arch:process.arch,
  platform:process.platform,mujoco:'3.15.0',fused:mj.accelerated}
const phase=([,,h,x,y])=>-15278875*(Math.hypot(x,y)**1e-6*Math.sin(1e-6*Math.atan2(y,x)))-139.94*h+18.299
const tick=a=>((Math.floor(a)%48)+48)%48
const centerEye=data=>{
  const p=data.xpos,r=data.xmat
  const h=(-.1-p[3])*r[11]+(0-p[4])*r[14]+(.5-p[5])*r[17]
  return .25*Math.tanh(4*h)
}
let maxEyeError=0
function reset(seed){
  const drop=release(seed)
  sim.reset(seed)
  assert(drop.q.every((x,i)=>x===sim.data.qpos[i+22]))
  const e=observe(sim.data,drop)
  const [ref,ticks]=plans[seed]
  assert.equal(e.length,6)
  maxEyeError=Math.max(maxEyeError,...e.map((v,i)=>Math.abs(v-ref[i])))
  assert(maxEyeError<1e-12)
  const h=centerEye(sim.data)
  assert(Math.abs(h-center)<1e-14)
  const masked={blind:[0,0,0,1,0,0],height:[0,0,e[2],1,0,0],
    direction_zero:[0,0,0,...e.slice(3)],original:e,
    center_blind:[0,0,h,1,0,0],direction_center:[0,0,h,...e.slice(3)]}
  const derived={}
  for(const [name,view] of Object.entries(masked)){
    const k=tick(phase(view))
    assert.equal(k,ticks[name],name+' at '+seed)
    derived[name]=k
  }
  return derived
}
const bytes=Array.from({length:48},(_,k)=>{
  const data=Buffer.alloc(48*22)
  for(let i=0;i<48;i++)for(let j=0;j<22;j++){
    const pose=Math.floor(((k+i)%48)/6)
    data[i*22+j]=sim.weights[j*8+pose]+127
  }
  assert.equal(sha(data),hashes[k])
  return data
})
// The preflight uses reset + mj_forward only. It never substitutes for a rollout.
for(const id of Object.keys(plans))reset(Number(id))
console.log('WASM preflight',Object.keys(plans).length,'releases, 48 full command hashes, max eye difference',maxEyeError,'fused',mj.accelerated)
function integrate([s,announced,modes,...expected]){
  const computed=reset(s)
  const k=computed[modes[0]]
  assert.equal(k,announced)
  assert(modes.every(name=>computed[name]===k))
  // Freeze only after calculating the starting phase from this release.
  sim.fixPhase(k)
  let i=0,done=false
  const seq=bytes[k],ctrl=sim.data.ctrl
  while(i<3000&&!done){
    const it=sim.tick()
    let v
    do {v=it.next()} while(!v.done)
    done=v.value
    assert.equal(sim.startTick(),k)
    assert.equal(sim.poseIndex(),Math.floor(((k+i)%48)/6))
    for(let j=0;j<22;j++){
      const code=seq[(i%48)*22+j]
      if(ctrl[2*j]!==.014*(code-127)||ctrl[2*j+1]!==0)throw Error('target mismatch at '+s+','+k+','+i+','+j)
    }
    i++
  }
  assert(done)
  const [[,turns],[,verdict]]=sim.readout()
  const t=sim.data.time.toFixed(3)
  const steps=Math.round(sim.data.time/.005)
  assert.equal(i,Math.ceil(steps/4))
  assert(['Pass','Dropped','Fail'].includes(verdict))
  if(verdict!=='Dropped')assert.equal(steps,12000)
  if(expected.length)assert.deepEqual([t,turns,verdict],expected.slice(2))
  return [s,k,t,turns,verdict,steps,i]
}
let start=performance.now(),count=0
try{
  for(let i=0;i<list.length;i+=batch){
    const chunk=list.slice(i,i+batch)
    const file=join(out,String(i).padStart(5,'0')+'.json')
    if(existsSync(file)){
      const old=JSON.parse(readFileSync(file))
      assert.deepEqual(old.identity,identity)
      assert.deepEqual(old.rows.map(r=>r.slice(0,2)),chunk.map(j=>j.slice(0,2)))
      continue
    }
    const rows=chunk.map(integrate)
    writeFileSync(file+'.part',JSON.stringify({identity,rows})+'\n')
    renameSync(file+'.part',file)
    count+=rows.length
    const done=i+rows.length,seconds=(performance.now()-start)/1000
    console.log('WASM',done,'/',list.length,'wall s',seconds.toFixed(1),'remaining s',Math.round(seconds*(list.length-done)/count))
    if(limit&&count>=limit)break
  }
}finally{sim.model.delete()}
