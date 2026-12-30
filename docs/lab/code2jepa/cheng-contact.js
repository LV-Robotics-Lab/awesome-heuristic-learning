import {invoke} from '../calls.js';
import {Contact} from './world.js';
const {abs,hypot,PI}=Math;
const gap=(x,y)=>hypot(x[0]-y[0],x[1]-y[1]);

// The program has no evaluator. These tests are specific to our physical
// reconstruction and are repeated independently in cheng-native.py.
export class ChengContact extends Contact {
  reset(){
    super.reset();
    this.count=this.task==='marker'?1:this.peak.length;
    this.scene.limit=3200;
    this.scans=[];this.callbacks=[];
    this.latest=null;
  }
  geometry(){
    const {model:m,data:d,mj}=this;
    const view=new mj.MjData(m),geoms=[];
    try{
      view.qpos.set(d.qpos);
      invoke('mj_fwdPosition',()=>mj.mj_fwdPosition(m,view));
      for(let i=0;i<m.ngeom;i++){
        const kind=m.geom_type[i],body=m.geom_bodyid[i];
        if(kind!==5&&kind!==6||body>=1&&body<=6)continue;
        const rgb=mj.mj_id2name(m,mj.mjtObj.mjOBJ_GEOM.value,i)==='guide'?28:1;
        const xyz=a=>Array.from(a.subarray(i*3,i*3+3));
        geoms.push([kind,xyz(view.geom_xpos),Array.from(view.geom_xmat.subarray(i*9,i*9+9)),xyz(m.geom_size),rgb]);
      }
    }finally{view.delete()}
    return geoms;
  }
  inspect(){
    this.inspectedAt=this.tick;
    const {task,mask,present:p}=this;
    if(!this.health())this.warning=true;
    for(const push of this.pushes){
      if(this.tick-push.tick<=10)push.moved=Math.max(push.moved,gap(p[push.index],push.origin));
    }
    this.drift=p.map((o,i)=>gap(o,this.cube?this.start[i]:this.goals[i]));
    for(let i=0;i<p.length;i++){
      this.peak[i]=Math.max(this.peak[i],p[i][2]);
      if((mask[i]&3)===3&&p[i][2]>(task==='marker'?.09:.055))this.grip[i]=true;
    }
    if(this.cube&&mask[0]===12&&mask[1]===3&&this.hinge < -PI/18&&this.hinge > -4*PI/9)this.turning++;
    if(this.bud&&mask.at(-1)!==0)this.cap=true;
    this.placed=p.filter((o,i)=>this.placedAt(o,i)).length;
    const fine=this.placed===this.count&&(!this.bud||this.hinge>=-.08)&&mask.every(x=>!x);
    this.stable=fine?this.stable+1:0;
  }
  placedAt(o,i){
    const [x,y,z,yaw,ux,uy,uz,up]=o;
    if(this.cube)return abs(this.hinge+PI/2)<.08&&abs(z-.027)<.003&&up>.985&&this.drift[i]<.012;
    if(this.task==='marker'){
      if(i!==0)return false;
      const [gx,gy]=this.goals[i];
      return abs(uz)>.70&&[-.075,.075].every(t=>
        z+t*uz>=-.002&&z+t*uz<=.234&&hypot(x+t*ux-gx,y+t*uy-gy)<.035);
    }
    if(this.bud)return this.drift[i]<.006&&abs(z-.029)<.005&&up>.92;
    return this.drift[i]<=.0085&&abs(yaw)<=.103&&abs(z-.015)<.002&&up>.985;
  }
  judge(){
    const {cube,bud,scene}=this;
    const lifted=this.grip.slice(0,this.count).every(Boolean);
    const moved=this.pushes.filter(p=>p.moved>.004).length>=scene.pushes.length;
    const reason=this.warning?'solver':this.tick>=3200?'timeout':
      cube&&this.turning<8?'turn':!cube&&!lifted?'grip':bud&&!this.cap?'lid-contact':
      bud&&this.hinge<-.08?'lid':!moved?'push':this.stable<5?'pose':'ok';
    this.passed=reason==='ok';
    this.final={task:this.task,seed:scene.seed,ticks:this.tick,passed:this.passed,reason,
      placed:this.placed,turning:this.turning,cap:this.cap,stable:this.stable,
      hinge:this.hinge,peak:this.peak.slice(),grip:this.grip.slice(),drift:this.drift.slice(),
      shifts:this.pushes.map(p=>p.moved),manual:this.manual,
      scans:this.scans.slice(),callbacks:this.callbacks.join(' ')};
    return this.final;
  }
}
