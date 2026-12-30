// Scoring runs independently from the Python policy. The letters benchmark
// samples at 50 Hz. Joint contacts on the other tasks are checked at 250 Hz.
import {invoke} from '../calls.js';

const deg=a=>a*180/Math.PI;
const axisAngle=w=>deg(2*Math.acos(Math.min(1,Math.abs(w))));
const rounded=(x,k=3)=>Number(x.toFixed(k));
const arm=mask=>mask===2||mask===8;
const dist=(x,y,[a,b])=>Math.hypot(x-a,y-b);

export class Score{
  constructor(sim){
    this.sim=sim;this.m=sim.model;this.d=sim.data;this.spec=sim.meta;
    this.task=this.spec.task;
    // Keep immutable contact metadata outside WASM memory. Growing a heap
    // detaches old typed-array views, even with all four fingers touching.
    this.types=this.m.geom_contype.slice();this.bodies=this.m.geom_bodyid.slice();
    this.isLetters=!!this.spec.letters;
    this.n={cube:772,marker:270}[this.task]??370;
    this.pads=['pad0_7','pad0_8','pad1_7','pad1_8'].map(name=>this.spec.names[name]);
    this.goals=this.spec.goals.map(([x,y])=>[1000*x,1000*y]);
    this.shift=this.spec.shift;
    if(this.shift){
      const [i,when,ax,ay]=this.shift;
      this.body=this.spec.groups.indexOf(this.spec.letters[i]);
      this.start=this.spec.qpos.slice(16+7*i,18+7*i);
      const mass=this.m.body_mass[this.body];
      this.force=[ax*mass,ay*mass];this.when=when;
    }
    this.hits=0;this.clips=0;this.release=true;
    this.peak=this.offset=this.height=this.rotation=this.moved=0;
    this.lift=Array(this.isLetters?4:2).fill(0);
    this.held=this.longest=this.spin=this.tilt=this.end=0;
    this.first=this.entry=null;this.segment=false;
    this.vertical=[0,0];this.lidMin=180;
    this.lidMax=this.lidEnd=this.lidTouch=0;this.early=false;
    this.result=null;
  }
  bounds(rows){
    const q=this.m.jnt_range;
    const ok=rows.every(row=>row.every((n,i)=>n>=q[2*i]-1e-6&&n<=q[2*i+1]+1e-6));
    if(!ok)this.clips++;
    return ok;
  }
  push(on){
    this.d.xfrc_applied.set(on?this.force:[0,0],6*this.body);
  }
  open(){const q=this.d.qpos;return Math.max(q[6],q[7],q[14],q[15])<-.034}
  letters(k){
    const q=this.d.qpos,mask=this.types;
    if(this.shift&&k>=this.when&&k<=this.when+80){
      const slot=16+this.shift[0]*7;
      this.moved=Math.max(this.moved,dist(q[slot],q[slot+1],this.start)*1000);
    }
    for(let i=0;i<4;i++){
      const j=16+i*7;
      this.lift[i]=Math.max(this.lift[i],q[j+2]*1000);
      if(k>=5*this.n-80){
        this.offset=Math.max(this.offset,dist(1000*q[j],1000*q[j+1],this.goals[i]));
        this.height=Math.max(this.height,Math.abs(1000*q[j+2]-12));
        this.rotation=Math.max(this.rotation,axisAngle(q[j+3]));
      }
    }
    const pairs=invoke('contacts',()=>this.sim.contacts());
    if(pairs.some(([a,b])=>mask[a]*mask[b]===16&&mask[a]!==4))this.hits++;
  }
  inspect(k){
    const mask=this.types,ids=this.bodies;
    const pairs=invoke('contacts',()=>this.sim.contacts());
    const pads=new Set();
    for(const [u,v] of pairs){
      const [a,b]=arm(mask[v])?[v,u]:[u,v];
      if(!arm(mask[a]))continue;
      if(mask[b]===1||arm(mask[b]))this.hits++;
      if(mask[b]===4)pads.add(a+'@'+this.spec.groups[ids[b]]);
    }
    const close=k>=5*this.n-80;
    if(close&&(pads.size||!this.open()))this.release=false;
    const q=this.d.qpos;
    this.peak=Math.max(this.peak,1000*q[18]);
    const holds=(arm,name)=>this.pads.slice(arm*2,arm*2+2).every(i=>pads.has(i+'@'+name));
    if(this.task==='cube'){
      const angle=-deg(q[23]),tilt=axisAngle(q[19]);
      if(q[18]>=.080&&holds(0,'object')&&holds(1,'slice')){
        if(this.entry===null)this.entry=angle;
        if(!this.held)this.first=angle;
        this.longest=Math.max(this.longest,++this.held);
        if(this.held>=150){
          const travel=angle-this.first;
          this.spin=Math.max(this.spin,travel);
          if(travel>=85&&travel<=95)this.segment=true;
        }
        this.tilt=Math.max(this.tilt,tilt);
      }else this.held=0;
      if(close)this.end=Math.max(this.end,Math.abs(angle-90),tilt,Math.abs(1000*q[18]-30)*2.5);
      return;
    }
    let inside=true;
    for(const i of [0,1]){
      const j=16+i*7,x=1000*q[j],y=1000*q[j+1],z=1000*q[j+2];
      const both=holds(i,i?'right':'left');
      if(both)this.lift[i]=Math.max(this.lift[i],z);
      if(this.task==='marker'){
        const normal=this.d.xmat[9*this.m.jnt_bodyid[16+i]+7];
        if(both&&z>90)this.vertical[i]=Math.max(this.vertical[i],normal);
        if(close){
          this.offset=Math.max(this.offset,dist(x,y,this.goals[i]));
          this.height=Math.max(this.height,Math.abs(z-74));
          this.rotation=Math.max(this.rotation,deg(Math.acos(Math.min(1,normal))));
        }
      }else{
        const gap=dist(x-30*(2*i-1),y,this.goals[0]);
        inside=inside&&gap<8&&Math.abs(z-13)<2;
        if(close){
          this.offset=Math.max(this.offset,gap);
          this.height=Math.max(this.height,Math.abs(z-13));
          this.rotation=Math.max(this.rotation,axisAngle(q[j+3]));
        }
      }
    }
    if(this.task==='buds'){
      const angle=deg(q[30]);
      this.lidMax=Math.max(this.lidMax,angle);this.lidMin=Math.min(this.lidMin,angle);
      if(angle<95&&!inside)this.early=true;
      if(inside&&angle>85&&[...pads].some(k=>k.endsWith('@lid')))this.lidTouch++;
      if(close)this.lidEnd=Math.max(this.lidEnd,Math.abs(angle));
    }
  }
  final(frames){
    const q=this.d.qpos;
    const safe=q.every(Number.isFinite)&&!this.sim.warnings();
    const stable=this.d.qvel.subarray(16).every(x=>Math.abs(x)<.05);
    if(this.isLetters)this.release=this.open();
    const common=safe&&stable&&this.release&&!this.hits&&!this.clips;
    const min=Math.min(...this.lift);
    let task,metrics;
    if(this.isLetters){
      task=this.offset<=5&&this.height<=2&&this.rotation<=5&&min>=42&&(!this.shift||this.moved>=35);
      metrics={target:this.shift?this.spec.letters[this.shift[0]]:'-',push_s:this.shift?rounded(.004*this.when):0,
        shove_mm:rounded(this.moved),xy_mm:rounded(this.offset),height_err_mm:rounded(this.height),
        rotation_deg:rounded(this.rotation),min_peak_mm:rounded(min,2),contacts:this.hits};
    }else if(this.task==='cube'){
      task=this.segment&&this.longest>=150&&this.spin>=85&&this.spin<=95&&this.tilt<=5&&this.end<=5;
      metrics={entry_deg:this.entry??0,face:this.spec.face,yaw:this.spec.yaw,held_ms:this.longest*4,
        spin_deg:this.spin,tilt_deg:this.tilt,final_deg:-deg(q[23]),end_score:this.end};
    }else if(this.task==='marker'){
      const vertical=Math.min(...this.vertical);
      task=min>=140&&vertical>=Math.cos(8*Math.PI/180)&&this.rotation<=12&&this.offset<=17&&this.height<=3;
      metrics={min_lift:min,vertical,xy_mm:this.offset,height_mm:this.height,tilt_deg:this.rotation};
    }else{
      task=min>55&&this.offset<8&&this.height<2&&this.rotation<12&&!this.early&&
        this.lidTouch>=5&&this.lidEnd<3&&this.lidMax<113&&this.lidMin>-3;
      metrics={min_lift:min,xy_mm:this.offset,height_mm:this.height,rotation_deg:this.rotation,
        contact_ms:4*this.lidTouch,early:Number(this.early),max_deg:this.lidMax,min_deg:this.lidMin,lid_deg:this.lidEnd};
    }
    if(!this.isLetters){
      metrics.peak_mm=this.peak;metrics.hits=this.hits;
      this.goals.forEach(([x,y],j)=>{metrics['x'+j]=x;metrics['y'+j]=y});
    }
    return this.result={ok:Number(common&&task),...metrics,clips:this.clips,released:Number(this.release),
      stable:Number(stable),safe:Number(safe),frames};
  }
}
