// The only per-trial assets are a compiled 3.3.7 world, its lights, the
// overhead camera offset and force schedule. All rollout state lives here.
import {invoke} from '../calls.js';
import {verified} from '../upstream.js';
import {hashes,seeds} from './manifest.js';

export const download=signal=>async key=>{
  const res=await fetch(new URL(key,import.meta.url),{signal});
  if(!res.ok)throw Error('Five on CPU · '+key+' · '+res.status);
  return res.arrayBuffer();
};
async function bytes(read,key,sha=hashes[key]){
  const raw=await read(key+'.bin');
  const pipe=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
  return verified(await new Response(pipe).arrayBuffer(),sha);
}
export async function getRuntime(read){
  const cvModule=await import('./opencv.js');
  const [engine,opencv]=await Promise.all([bytes(read,'engine'),bytes(read,'opencv',cvModule.digest)]);
  const mod=new WebAssembly.Module(engine),imports={};
  for(const {module,name} of WebAssembly.Module.imports(mod)){
    (imports[module]??={})[name]=name==='mjp_pluginCount'?()=>0:()=>{throw Error('Unsupported engine call '+name)};
  }
  return {create(){
    const instance=new WebAssembly.Instance(mod,imports);
    instance.exports._initialize();
    return instance.exports;
  },...await cvModule.initialize(opencv)};
}
export async function scenarios(read,task){
  const bytesAll=await bytes(read,task),length=new DataView(bytesAll).getUint32(0,true);
  const spec=JSON.parse(new TextDecoder().decode(new Uint8Array(bytesAll,4,length)));
  return index=>{
    const [seed,offset,light,events]=spec.layouts[index];
    if(seed!==seeds[index])throw Error('Unexpected scene');
    const first=new Uint8Array(bytesAll,length+4,spec.stride);
    const model=first.slice();
    if(index){
      const changes=new Uint8Array(bytesAll,length+4+index*spec.stride,spec.stride);
      for(let j=0;j<model.length;j++)model[j]^=changes[j];
    }
    return {spec,seed,task,offset,light,events,model};
  };
}
export const home=()=>[[-275,-85,165,0,0,0,40],[275,-85,165,0,0,0,40]];
const scale=[.001,.001,.001,1,1,1,.001,.001];
const arms=q=>q.flatMap(arm=>[...arm,arm[6]].map((v,i)=>v*scale[i]));
const angle=x=>Math.acos(Math.min(1,Math.max(-1,x)))*180/Math.PI;
const norm=(x,y)=>Math.sqrt(x*x+y*y);

export class World {
  constructor({create,cv},{spec,seed,task,offset,light,events,model}){
    Object.assign(this,{spec,cv,task,seed,offset,events});
    const e=this.e=create();
    const p=e.alloc(model.length);
    if(!p)throw Error('Scene allocation');
    new Uint8Array(e.memory.buffer,p,model.length).set(model);
    if(e.start(p,model.length)!==337||e.dt()!==.002||e.nq()!==spec.nq||e.nu()!==16||e.ngeom()!==spec.types.length)
      throw Error('Expected 3.3.7 scene');
    const vector=(key,n)=>new Float64Array(e.memory.buffer,e[key](),n);
    const ng=spec.types.length,nb=spec.bodies.length;
    this.body=name=>spec.bodies.indexOf(name);
    this.data={qpos:vector('qpos',spec.nq),ctrl:vector('ctrl',16),
      force:vector('xfrc_applied',nb*6),pos:vector('xpos',nb*3),rot:vector('xmat',nb*9),
      gp:vector('geom_xpos',ng*3),gr:vector('geom_xmat',ng*9),get time(){return e.elapsed()}};
    const renderState={time:-1,qpos:vector('qdraw',spec.nq),xpos:vector('pdraw',ng*3),xmat:vector('rdraw',ng*9)};
    this.mj={renderState,mj_fwdPosition(){e.view()}};
    const sizes=vector('sizes',ng*3),colors=new Float32Array(e.memory.buffer,e.colors(),ng*4);
    const shapes=spec.types.map((type,i)=>({i,type,name:'',body:spec.bodies[spec.body[i]],
      size:sizes.slice(i*3,i*3+3),color:colors.slice(4*i,4*i+4)}));
    this.visual={meshes:{},shapes};
    this.colors=shapes.map(s=>Array.from(s.color.subarray(0,3),(c,k)=>
      Math.min(255,Math.max(0,Math.round(Math.fround(c*255)*light[k])))));
    const names={jepa:[...'JEPA'],tracking:[...'JEPA'],marker:['pen0','pen1'],cube:['cube'],airpods:['bud']};
    this.items=names[task].map(this.body);
    this.jaws=[0,1].map(i=>[this.body('jaw'+i+'0'),this.body('jaw'+i+'1')]);
    this.reset();
  }
  reset(){
    this.e.reset();
    Object.assign(this,{cmd:arms(home()),clock:0,high:this.items.map(()=>0),
      turned:false,picked:false,seated:false,lid:false,peak:0,returns:[],checks:[],
      result:null,reads:0,pressure:0,at:-1,pixels:null,calibration:null,plan:true});
    this.data.qpos.set(this.cmd);this.data.ctrl.set(this.cmd);
    if(this.task==='airpods')this.data.qpos[this.spec.joints.hinge]=1.585;
    this.e.forward();
  }
  center(b){return Array.from(this.data.pos.subarray(3*b,3*b+3),v=>v*1000)}
  joint(key){return this.data.qpos[this.spec.joints[key]]}
  gripping(arm,body){
    const jaws=this.jaws[arm],e=this.e;
    for(let i=0;i<e.ncon();i++){
      const a=e.contact(i,0),b=e.contact(i,1);
      if((a===body&&jaws.includes(b))||(b===body&&jaws.includes(a)))return true;
    }
    return false;
  }
  ear(){
    const b=this.items[0],[x,y,z]=this.center(b),mm=norm(x-80,y);
    return {mm,inPlace:mm<5&&this.data.rot[9*b+7]>.98&&z>33&&z<37};
  }
  aligned(){
    let mm=0,deg=0,height=0;
    this.items.forEach((b,i)=>{
      const [x,y,z]=this.center(b),r=this.data.rot,n=9*b;
      mm=Math.max(mm,norm(x+135-90*i,y+95));
      deg=Math.max(deg,angle((r[n]+r[n+4]+r[n+8]-1)/2));
      height=Math.max(height,Math.abs(z-7));
    });
    return {mm,deg,height};
  }
  send(pair){
    const {data:d,clock:t,e,items}=this,b=items[0];
    for(const [i,[start,fx,fy]] of this.events.entries()){
      if(t===start){d.force[6*b]=fx;d.force[6*b+1]=fy;this.pressure=i+1;this.peak=this.high[0]=0}
      if(t===start+4){d.force[6*b]=d.force[6*b+1]=this.pressure=0}
    }
    const target=pair?invoke('arms',()=>arms(pair)):this.cmd.map((v,i)=>v/scale[i%8]*scale[i%8]);
    const step=target.map((v,i)=>(v-this.cmd[i])/5);
    for(let k=0;k<5;k++){
      for(let j=0;j<16;j++)d.ctrl[j]+=step[j];
      invoke('batch',()=>e.batch()); // Exactly two mj_step calls.
    }
    this.cmd=target;
    this.clock++;
    items.forEach((id,i)=>{this.high[i]=Math.max(this.high[i],d.pos[id*3+2]*1000)});
    if(this.task==='tracking'){
      const [x,y]=this.center(b);
      this.peak=Math.max(this.peak,norm(x+135,y+95));
      if(this.events.some(([start])=>this.clock===start+188))
        this.returns.push({...this.aligned(),peak:this.peak,lift:this.high[0]});
    }else if(this.task==='cube'){
      const a=this.joint('turn');
      if(d.pos[b*3+2]>=.1&&a>.2&&a<1.35)
        this.turned||=this.gripping(0,b)&&this.gripping(1,this.body('layer'));
    }else if(this.task==='airpods'){
      this.picked||=d.pos[3*b+2]>.06&&this.gripping(1,b);
      this.seated||=this.picked&&this.ear().inPlace;
      this.lid||=this.seated&&this.gripping(0,this.body('lid'));
    }
    if(this.clock>1600)throw Error('Trial timeout');
  }
  score(){
    const lift=Math.min(...this.high);
    if(this.task==='airpods'){
      const {mm,inPlace}=this.ear(),deg=Math.abs(this.joint('hinge')*180/Math.PI);
      return {mm,deg,ok:inPlace&&this.lid&&deg<4};
    }
    if(this.task==='cube'){
      const [x,y,z]=this.center(this.items[0]),mm=norm(x,y),deg=Math.abs(this.joint('turn')*180/Math.PI-90);
      return {mm,deg,ok:this.turned&&mm<5&&Math.abs(z-30)<1&&deg<5};
    }
    if(this.task==='marker'){
      let mm=0,deg=0;
      for(const [i,b] of this.items.entries()){
        const [x,y,z]=this.center(b),up=this.data.rot[9*b+7];
        mm=Math.max(mm,norm(x-(i?17:-17),y-40));deg=Math.max(deg,angle(up));
        const bottom=z-67*up;
        if(!(bottom>0&&bottom<8&&z+67*up>80&&Math.abs(x)<30&&Math.abs(y-40)<30))
          return {mm,deg,ok:false};
      }
      return {mm,deg,ok:lift>120&&mm<8&&deg<8};
    }
    let {mm,deg,height}=this.aligned(),raised=lift>35;
    if(this.task==='tracking'){
      raised=this.returns.length===4&&this.returns.every(c=>c.peak>40&&c.lift>35&&c.mm<5&&c.deg<5&&c.height<1);
      for(const c of this.returns){mm=Math.max(mm,c.mm);deg=Math.max(deg,c.deg)}
    }
    return {mm,deg,ok:raised&&mm<5&&deg<5&&height<1};
  }
  finish(){
    const ok=this.checks.length===6&&this.checks.every(c=>c.ok)&&this.e.warnings()===0&&this.data.qpos.every(Number.isFinite);
    return this.result={ok,mm:Math.max(...this.checks.map(c=>c.mm)),deg:Math.max(...this.checks.map(c=>c.deg))};
  }
}
