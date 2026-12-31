// Pass 1 gives the worker only seeds. Pass 2 creates a clean worker for the
// fixed-input test and gives it the four native observations, never the answers.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {launch,site,ask,fresh} from './context.mjs';

const [src,out]=process.argv.slice(2);
if(!src||!out)throw Error('compare.mjs native-directory output-directory');
await mkdir(out,{recursive:true});
const {episodes,columns,board,...native}=JSON.parse(await readFile(join(src,'native.json'),'utf8'));
assert.equal(columns.length,20);
assert.deepEqual([native.gymnasium,native.numpy,native.mujoco],['1.4.0','1.26.4','3.3.0']);
assert(episodes.length>0&&episodes.length<=500);
const first=851027616;
const order=['read','gains','raw','action','motor','tick1','tick2','sensor','health','limit','reward'];
const file=(seed)=>readFile(join(src,seed+'.bin'));
const arr=b=>new Float64Array(b.buffer,b.byteOffset,b.byteLength/8);
const unpack=s=>arr(Buffer.from(s,'base64'));
const {browser,page,errors}=await launch(),start=performance.now(),rows=[];
const time=()=>Math.round((performance.now()-start)/1000);
const diff=(x,y)=>Math.abs(x-y);
function checkProfiles(frames,files){
  assert.deepEqual(frames.reset.map(x=>x[0]),['reset','setup']);
  assert.deepEqual(frames.last.map(x=>x[0]),['judge']);
  for(const key of ['1','2'])assert.deepEqual(frames[key].map(x=>x[0]),order);
  for(const seq of Object.values(frames))for(const [key,name,line,path] of seq){
    assert(files[name].split('\n')[line-1]?.trim());
    assert.equal(path[0],'episode');
    if(['read','raw','gains'].includes(key))assert.deepEqual(path,['episode','play']);
    if(key==='tick1'||key==='tick2')assert(files[name].split('\n')[line-1].includes('physical.tick('));
    if(key==='tick1'||key==='tick2')assert.deepEqual(path.slice(-4),
      ['InvertedPendulumEnv.step','MujocoEnv.do_simulation','MujocoEnv._step_mujoco_simulation','mj_step']);
    if(key==='limit')assert.equal(path.at(-1),'TimeLimit.step');
  }
  assert(frames[1][5][3].includes('env_step_passive_checker'));
  assert(!frames[2][5][3].includes('env_step_passive_checker'));
}
function track(r,k,x,step){
  if(x>r[k+'_max'])r[k+'_max']=x;
  if(x){r[k+'_different']++;r[k+'_first']||=step}
}
function paired(a,b,k,n){
  let max=0;
  for(let i=k;i<k+n;i++)max=Math.max(max,diff(a[i],b[i]));
  return max;
}

async function closed(){
  await fresh(page);
  const {files,versions}=await ask(page,{kind:'sources'});
  assert.deepEqual(versions,['3.12.1','1.26.4','1.4.0']);
  assert.equal(files['tantansir.py'],'play=lambda o:o@[0,3,1,1]');
  let profiles;
  for(const e of episodes){
    const {seed}=e;
    assert.equal(seed,first+rows.length);
    const m=await ask(page,{kind:'measure',seed});
    assert.equal(m.seed,seed);
    assert.equal(m.visits,3+order.length*m.steps);
    if(!profiles){checkProfiles(m.profiles,files);profiles=m.profiles}
    else assert.deepEqual(m.profiles,profiles);
    const x=arr(await file(seed)),y=unpack(m.rows);
    assert.equal(x.length,e.steps*20);
    assert.equal(y.length,m.steps*20);
    const r={seed,native_ok:+e.success,chrome_ok:+m.success,native_steps:e.steps,chrome_steps:m.steps,
      native_return:e.ret,chrome_return:m.ret,visits:m.visits,shared:Math.min(e.steps,m.steps),
      reset_max:paired(x,y,0,4),first_half_max:paired(x,y,6,4),first_step_max:paired(x,y,10,4),
      native_peak_angle:0,chrome_peak_angle:0,native_end_x:x.at(-10),chrome_end_x:y.at(-10),
      native_peak_action:0,chrome_peak_action:0,status_changed:0};
    for(const k of ['raw','action','half','obs','angle','force','fixed_raw','fixed_action']){
      r[k+'_first']=0;r[k+'_different']=0;r[k+'_max']=0;
    }
    for(let i=0;i<r.shared;i++){
      const j=i*20;
      for(const a of [x,y]){
        const prefix=a===x?'native':'chrome';
        assert.equal(a[j+14],a[j+5]);
        assert.equal(a[j+15],a[j+5]*100);
        assert(Math.abs(a[j+19]-.04*(i+1))<1e-10);
        assert.equal(a[j+16],+(Math.abs(a[j+11])<=.2));
        assert.equal(a[j+17],1-a[j+16]);
        assert.equal(a[j+18],+(i===999));
        if(i)for(let h=0;h<4;h++)assert.equal(a[j+h],a[j+h-10]);
        r[prefix+'_peak_angle']=Math.max(r[prefix+'_peak_angle'],Math.abs(a[j+11]));
        r[prefix+'_peak_action']=Math.max(r[prefix+'_peak_action'],Math.abs(a[j+5]));
      }
      track(r,'raw',diff(x[j+4],y[j+4]),i+1);
      track(r,'action',diff(x[j+5],y[j+5]),i+1);
      track(r,'half',paired(x,y,j+6,4),i+1);
      track(r,'obs',paired(x,y,j+10,4),i+1);
      track(r,'angle',diff(x[j+11],y[j+11]),i+1);
      track(r,'force',diff(x[j+15],y[j+15]),i+1);
      if(paired(x,y,j+16,3))r.status_changed++;
    }
    assert(Object.values(r).every(Number.isFinite));
    rows.push(r);
    if(rows.length%50===0||rows.length===1)console.log(time(),'s · closed',rows.length,'/',episodes.length,seed,r.chrome_return);
  }
  await writeFile(join(out,'profiles.json'),JSON.stringify(profiles,null,2)+'\n');
  return versions;
}

async function fixed(versions){
  await fresh(page);
  assert.deepEqual((await ask(page,{kind:'sources'})).versions,versions);
  let n=0;
  for(const r of rows){
    const x=arr(await file(r.seed)),obs=new Float64Array(r.native_steps*4);
    for(let i=0;i<r.native_steps;i++)obs.set(x.subarray(i*20,i*20+4),i*4);
    const y=unpack(await ask(page,{kind:'fixed',input:Buffer.from(obs.buffer).toString('base64')}));
    assert.equal(y.length,2*r.native_steps);
    for(let i=0;i<r.native_steps;i++){
      track(r,'fixed_raw',diff(x[i*20+4],y[i*2]),i+1);
      track(r,'fixed_action',diff(x[i*20+5],y[i*2+1]),i+1);
    }
    assert(Object.values(r).every(Number.isFinite));
    if(++n%100===0)console.log(time(),'s · fixed',n,'/',rows.length);
  }
}
function aggregate(){
  const sum=k=>rows.reduce((s,r)=>s+r[k],0),max=k=>Math.max(...rows.map(r=>r[k]));
  const match=(a,b)=>rows.filter(r=>r[a]===r[b]).length;
  const result={starts:rows.length,first:rows[0].seed,last:rows.at(-1).seed,
    outcomes_same:match('native_ok','chrome_ok'),stops_same:match('native_steps','chrome_steps'),
    returns_same:match('native_return','chrome_return')};
  for(const k of Object.keys(rows[0])){
    if(k.endsWith('_max')||k.includes('_peak_'))result[k]=max(k);
    else if(k.endsWith('_different')||['shared','visits','status_changed','native_ok','chrome_ok',
      'native_steps','chrome_steps','native_return','chrome_return'].includes(k))result[k]=sum(k);
  }
  return result;
}
try{
  await page.goto(new URL('lab/ip-golf/release.json',site).href);
  const versions=await closed();
  await fixed(versions);
  assert.deepEqual(errors,[]);
  const checks={native,board,browser:{chrome:browser.version(),python:versions[0],numpy:versions[1],
    gymnasium:versions[2],mujoco:'3.3.0'},comparison:aggregate()};
  console.log(time(),'s',JSON.stringify(checks.comparison));
  await writeFile(join(out,'checks.json'),JSON.stringify(checks,null,2)+'\n');
  const fields=Object.keys(rows[0]);
  await writeFile(join(out,'results.csv'),[fields.join(','),...rows.map(x=>fields.map(k=>x[k]).join(','))].join('\n')+'\n');
}finally{await browser.close()}
