import {solver} from '../vendor/mj330/index.js?v=e1890acd';
import {actor} from './actor.js';
import {clip,norm,sub} from './math.js';

export async function request(name){
  const response=await fetch(new URL(name,import.meta.url));
  if(!response.ok)throw Error(name+' · '+response.status);
  return response;
}
async function binary(name){
  const stream=(await request(name+'.bin')).body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}
async function assets(fs){
  const bytes=await binary('assets');
  const n=new DataView(bytes).getUint32(0,true);
  const list=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,n)));
  let offset=n+4;
  const dirs=new Set();
  for(const [name,size] of list){
    let dir='/kori';
    const path=name.split('/');
    if(path.some(p=>!p||p==='..'))throw Error('Bad scene path');
    for(let i=0;i<path.length;i++){
      if(!dirs.has(dir)){fs.mkdir(dir);dirs.add(dir)}
      dir+='/'+path[i];
    }
    fs.writeFile(dir,new Uint8Array(bytes,offset,size));
    offset+=size;
  }
  if(offset!==bytes.byteLength)throw Error('Incomplete scene');
}
export async function load(){
  const [engine,tasks]=await Promise.all([solver(),request('tasks.json').then(x=>x.json())]);
  await assets(engine.FS);
  let mj,key;
  const resets={};
  return {tasks,async open(task){
    const cfg=tasks[task];
    if(!cfg)throw Error('Unknown Meta-World task');
    resets[task]??=new Float64Array(await binary(task));
    if(key!==cfg.xml){
      mj?.close();
      mj=engine.load('/kori/'+cfg.xml);
      key=cfg.xml;
    }
    return environment(task,cfg,mj,resets[task]);
  }};
}
const triple=(a,i)=>Array.from(a.subarray(3*i,3*i+3));
const quat=(d,i)=>Array.from(d.xquat.subarray(4*i,4*i+4));
function xyzw(m,n){
  const r=(i,j)=>m[n*9+i*3+j],t=r(0,0)+r(1,1)+r(2,2);
  const options=[r(0,0),r(1,1),r(2,2),t],i=options.indexOf(Math.max(...options));
  const j=(i+1)%3,k=(i+2)%3;
  const q=[0,0,0,0];
  if(i===3)q.splice(0,4,r(2,1)-r(1,2),r(0,2)-r(2,0),r(1,0)-r(0,1),1+t);
  else{
    q[i]=1-t+2*r(i,i);q[j]=r(j,i)+r(i,j);q[k]=r(k,i)+r(i,k);q[3]=r(k,j)-r(j,k);
  }
  const s=norm(q);return q.map(v=>v/s);
}
// Read the two finger loads from the shared mj330 runtime. The wasm32
// offsets come from tools/kori-metaworld/abi.c compiled with the same headers.
// Match the live mjData only. Its sibling display data has different arrays.
function loads(mj,obj,pads){
  const d=mj.data,words=new Int32Array(d.qpos.buffer);
  let base=-1;
  for(let i=words.indexOf(d.qpos.byteOffset);i>=0;i=words.indexOf(d.qpos.byteOffset,i+1)){
    if(words[i+1]===d.qvel.byteOffset&&words[i+3]===d.qacc_warmstart.byteOffset&&words[i+5]===d.ctrl.byteOffset){
      base=i*4-161104;break;
    }
  }
  if(base<0)throw Error('MuJoCo finger force reader unavailable');
  const field=i=>words[(base+i)/4];
  const doubles=new Float64Array(d.qpos.buffer);
  return ()=>{
    const start=field(161508),force=field(161656),nefc=field(161056);
    const pairs=mj.contacts(),totals=[0,0];
    if(field(161040)!==pairs.length)throw Error('Wrong MuJoCo contact layout');
    for(const [i,[a,b]] of pairs.entries()){
      const pad=pads.indexOf(a===obj?b:b===obj?a:-1);
      if(pad<0)continue;
      const at=start+i*576;
      if(words[(at+532)/4]!==a||words[(at+536)/4]!==b)throw Error('Wrong MuJoCo contact pair');
      const index=words[(at+568)/4];
      if(index<0||index>=nefc)throw Error('Missing constraint');
      totals[pad]+=doubles[force/8+index];
    }
    return totals;
  };
}
function environment(task,cfg,mj,rows){
  const {model:m,data:d,renderState:draw}=mj;
  const push=task==='stick-push',pull=task==='stick-pull',stick=push||pull,peg=task.startsWith('peg-');
  const nut=task==='assembly'||task==='disassemble',box=task==='box-close';
  const hand=m.bodyID('hand'),left=m.bodyID('leftclaw'),right=m.bodyID('rightclaw');
  const geom=name=>Array.from({length:m.ngeom},(_,i)=>m.geomName(i)).indexOf(name);
  const obj=m.bodyID(stick?'stick':nut?'RoundNut':peg?'peg':box?'top_link':'obj'),piece=geom('objGeom');
  const anchor=m.siteID(peg?'pegGrasp':nut?'RoundNut-8':'insertion');
  const point=m.siteID(peg?'pegHead':nut?'RoundNut':'stick_end');
  const force=push?loads(mj,piece,[geom('leftpad_geom'),geom('rightpad_geom')]):null;
  if(cfg.dt!==m.opt.timestep||cfg.shape.join()!==[m.nq,m.nv,m.ngeom,m.nbody,m.nsite].join()||
      rows.length!==cfg.seeds.length*cfg.width||obj<0)throw Error('Meta-World scene mismatch');
  let o,previous,goal,startZ,policy,turn,first,streak;
  function reset(seed,version){
    if(!cfg.seeds.includes(seed)||!cfg.versions.includes(version))throw Error('Missing Meta-World reset');
    mj.mj_resetData();
    let i=cfg.seeds.indexOf(seed)*cfg.width;
    function get(n){i+=n;return rows.subarray(i-n,i)}
    o=Array.from(get(39));goal=o.slice(-3);previous=o.slice(0,18);
    d.time=get(1)[0];startZ=get(1)[0];
    for(const x of [d.qpos,d.qvel,d.qacc_warmstart,d.ctrl,d.mocap_pos,d.mocap_quat,m.body_pos,m.body_quat,m.site_pos,m.eq_data])x.set(get(x.length));
    if(i%cfg.width)throw Error('Incomplete initial state');
    const warm=d.qacc_warmstart.slice();mj.mj_forward();d.qacc_warmstart.set(warm);
    policy=actor(task,version);turn=first=streak=0;
    return o;
  }
  function observe(){
    const h=triple(d.xpos,hand),gap=clip(norm(sub(triple(d.xpos,left),triple(d.xpos,right)))/.1,0,1);
    const pos=nut||peg?triple(d.site_xpos,anchor):task==='pick-place-wall'?triple(d.geom_xpos,piece):triple(d.xpos,obj);
    let q;
    if(nut||box)q=quat(d,obj);
    else if(peg)q=xyzw(d.site_xmat,anchor);
    else if(stick)q=xyzw(d.xmat,obj);
    else{
      draw.time=d.time;draw.qpos.set(d.qpos);mj.mj_fwdPosition();q=xyzw(draw.geom_xmat,piece);
    }
    const cur=[...h,gap,...pos,...q,0,0,0,0,0,0,0];
    if(stick){
      cur.splice(11,3,...triple(d.site_xpos,anchor));
      if(push)cur[12]+=.09;
    }
    o=[...cur,...previous,...goal].map((v,i)=>clip(v,cfg.box[0][i],cfg.box[1][i]));
    previous=cur;
  }
  function grade(){
    const p=stick?o.slice(11,14):peg||task==='assembly'?triple(d.site_xpos,point):o.slice(4,7);
    const v=sub(p,goal);
    let error=norm(v),pass,extra;
    if(push){
      extra=force();
      pass=error<=.12&&o[3]>0&&o[6]-.01>startZ&&extra.every(x=>x>0);
    }else if(pull){
      extra=sub(triple(d.site_xpos,point),p);
      pass=error<=.12&&extra[0]>=0&&Math.abs(extra[1])<=.04&&Math.abs(extra[2])<=.06;
    }else if(peg){
      error=norm([v[0],2*v[1],2*v[2]]);pass=error<=.07;
    }else if(task==='assembly'){
      error=norm(v.slice(0,2));pass=error<.02&&v[2]<0;
    }else if(task==='disassemble'){
      error=v[2];pass=error>0;
    }else pass=box?error<.08:error<=.07;
    if(pass&&!first)first=turn;
    streak=pass?streak+1:0;
    return {pass,error,p,extra,first,streak};
  }
  function tick(trace=null){
    const observation=o;
    trace?.step('read',observation);
    const action=policy.act(observation,trace);
    trace?.step('command',action);
    for(let i=0;i<3;i++){
      const x=clip(action[i],-1,1);
      const shift=action instanceof Float32Array?Math.fround(x*Math.fround(.01)):x*.01;
      d.mocap_pos[i]=clip(d.mocap_pos[i]+shift,cfg.lo[i],cfg.hi[i]);
    }
    trace?.step('target',Array.from(d.mocap_pos));
    d.mocap_quat.set([1,0,1,0]);
    d.ctrl.set([action[3],-action[3]]);
    trace?.step('jaws',Array.from(d.ctrl));
    for(let i=0;i<5;i++)mj.mj_step();
    trace?.step('physics',(turn+1)*5*m.opt.timestep);
    mj.mj_forward();
    if(mj.warning())throw Error('MuJoCo warning');
    observe();
    trace?.step('observe',o);
    turn++;
    const result=grade();
    trace?.step('grade',result);
    return {turn,action,phase:policy.phase(),...result};
  }
  return {reset,tick,mj,get obs(){return o},get goal(){return goal}};
}
