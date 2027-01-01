import factory from './mj340/engine.js';
import {sha,size} from './mj340/stamp.js';
import {probe} from '../vendor/mj315/build.js';
import {core,hashes,part} from './assets.js';
import {verified} from '../upstream.js';

// Only select relaxed SIMD when this browser demonstrates a fused result.
// This small optional helper is shared with the hand physics worker.
function accelerate(module) {
  try {
    const code=Uint8Array.from(atob(probe),c=>c.charCodeAt(0));
    const madd=new WebAssembly.Instance(new WebAssembly.Module(code)).exports.probe;
    return madd(1+2**-27,1-2**-27,-1)===-(2**-54) &&
      !!module.world.install_madd(module.addFunction(madd,'dddd'));
  }catch{return false}
}

export class World {
  static async load(texts,meshes,signal,fast=true) {
    const bytes=await part('mj340/engine',signal,{sha,size});
    const m=await factory({wasmBinary:bytes});
    const folder='/microduck/model/assets';
    m.FS.mkdirTree(folder);
    const manifest=hashes(texts);
    for(const name of core) {
      const bytes=await verified(meshes.get(name),manifest[name]);
      m.FS.writeFile(folder+'/'+name,new Uint8Array(bytes));
    }
    return new World(m,fast);
  }

  constructor(m,fast) {
    this.module=m;
    this.e=m.world;
    this.fast=fast&&accelerate(m);
    this.contact=new Int32Array(1024);
    this.soles=new Uint8Array(4);
    this.tag=0;
  }

  parse(xml) {
    const m=this.module,e=this.e;
    m.FS.writeFile('/walk.xml',xml);
    const err=e.prepare();
    if(err)throw Error(m.UTF8ToString(err));
    const f=(addr,n)=>new Float64Array(m.heap().buffer,addr,n);
    for (const [name,n] of Object.entries({
      home:14,qpos:21,qvel:20,matrix:9,angular:3,control:14,force:6,moment:14,
      bodies:48,rotations:64,markers:16,joint_limits:28,live_positions:48,live_orientations:64
    })) this[name]=f(e[name](),n);
    this.left=f(e.foot(0),3);
    this.right=f(e.foot(1),3);
    const names=(k,n)=>Array.from({length:n},(_,i)=>m.UTF8ToString(e.nameAt(k,i)));
    this.meta={
      body:names(1,16),joints:names(0,15),
      ids:Array.from({length:7},(_,i)=>e.id(i)),actuators:Array.from({length:14},(_,i)=>e.jointAt(i))
    };
    return JSON.stringify(this.meta);
  }

  reset() {
    this.e.reset();this.soles.fill(0);this.tag=0;
    this.samples=0;this.off=0;this.flights=0;this.air=false;this.arrived=false;
  }
  step(i) {
    this.e.advance();
    if(!this.qpos.byteLength)throw Error('Unexpected MuJoCo memory growth');
    const mask=this.e.support();
    this.soles[i]=mask;
    if(i===0)this.soles.fill(0,1);
    this.tag=i+1;
    // Same time range as support_stats, at the 5 ms contact solves. A solve
    // belongs to the beginning of its substep, before the integration.
    if(!this.arrived && this.samples>=320) {
      if(!mask&&!this.air)this.flights++;
      this.air=!mask;
      if(!mask)this.off++;
    }
    this.samples++;
    if(i===3&&this.qpos[0]>=2)this.arrived=true;
  }
  refresh() {
    this.e.refresh();
    this.tag=0;
    const n=this.e.count();
    if(n*2>this.contact.length)throw Error('Unanticipated number of contacts');
    for(let i=0;i<n;i++){
      this.contact[i*2]=this.e.pair_at(i,0);
      this.contact[i*2+1]=this.e.pair_at(i,1);
    }
    return this.contact.subarray(0,n*2);
  }
  snapshot() {
    const e=this.e;
    if(e.warnings())throw Error('MuJoCo warning '+e.warnings());
    e.observe();
    return {
      time:e.clock_s(),bodies:(this.tag?this.bodies:this.live_positions).slice(),
      rot:(this.tag?this.rotations:this.live_orientations).slice(),markers:this.markers.slice(),
      q:this.qpos.slice(),v:this.qvel.slice(),ctrl:this.control.slice(),moment:this.moment.slice(),
      force:this.force.slice(0,2),gyro:this.angular.slice(),matrix:this.matrix.slice(),
      support:e.support(),soles:this.soles.slice(),sub:this.tag,flights:this.flights,off:this.off,
      samples:this.samples
    };
  }
  close(){this.e.dispose()}
}
