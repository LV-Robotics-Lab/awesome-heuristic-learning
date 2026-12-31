
// Controller subset ported from york1to/mmpga, MIT, copyright 2026 york1to.
// Only the paired-finger (kind 0) task is supported. No kinematic attachment.
export const dt=.002;
export const clamp=(x,a,b)=>Math.min(Math.max(x,a),b);
export const maxabs=v=>Math.max(...v.map(Math.abs));
const vec=(a,i)=>Array.from(a.subarray(i*3,i*3+3));
const row=(a,i)=>Array.from(a.subarray(i*9+6,i*9+9));
const F=n=>new Float64Array(n), I=n=>new Int32Array(n);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const close=(a,b,k)=>a+clamp(b-a,-k,k);

class Hand {
  constructor(r,side){
    this.a=side==='left'?15:26;
    this.q=r.q[this.a]; this.v=r.vd[this.a];
    this.map=r.vd.slice(this.a,this.a+5); this.j=r.q.slice(this.a,this.a+5);
    this.goal=this.now=.02; this.press=0; this.kept=null;
    r.d.qpos.set([.01,.01,0,0,0],this.q);
  }
  wide(d){const p=d.qpos;return Math.max(0,p[this.q]+p[this.q+1])}
  there(d){
    const p=d.qpos;
    return (this.press||Math.abs(this.goal-this.now)<.001)&&Math.abs(p[this.j[2]])<.004&&Math.abs(p[this.j[3]])<.03;
  }
  // hand.py Hand.step and fast.py finger, rod retracted.
  step(m,d){
    const qp=d.qpos, ctrl=d.ctrl, bias=d.qfrc_bias, applied=d.qfrc_applied, limit=m.actuator_forcerange;
    const q=this.q, most=this.press?120:40;
    if(this.press&&!this.kept)this.kept=[Math.max(qp[q]-this.press/12000,-.02),Math.max(qp[q+1]-this.press/12000,-.02)];
    else if(!this.press&&this.kept){this.kept=null;this.now=Math.min(this.wide(d),.16)}
    this.now=close(this.now,this.goal,.15*dt);
    let a=this.now/2,b=a;
    if(this.kept)[a,b]=this.kept;
    else if(this.goal<this.now+1e-6){
      a=Math.max(a,qp[q]-most/12000); b=Math.max(b,qp[q+1]-most/12000);
    }
    const rod=qp[this.j[3]]>.1?.16:0;
    const out=[a,b,rod,0,rod/2], delta=[.001,.001,.0004,.006,.0002];
    for(let i=0;i<5;i++){
      const j=this.a+i, k=this.map[i];
      ctrl[j]=close(ctrl[j],out[i],delta[i]);
      applied[k]=clamp(bias[k],-20,20);
      if(i<2){limit[j*2]=-most;limit[j*2+1]=most}
    }
  }
}

export class Robot {
  constructor(world){
    Object.assign(this,world);
    const {m,d,plan,names}=this;
    this.base=names.indexOf('robot'); this.hp=names.indexOf('headphones');
    this.site=plan.leftSite; this.palm=names.indexOf('left-hand');
    this.free=m.jnt_qposadr[m.body_jntadr[this.base]]; this.tree=m.body_treeid[this.hp];
    this.g=m.body_geomadr[this.hp]; this.kg=m.body_subtreemass[this.hp];
    if(this.base!==658||this.hp!==375||this.tree!==130||this.palm<0||this.kg!==.03||
       m.body_geomnum[this.hp]!==1||m.geom_type[this.g]!==6)throw Error('Unexpected headphone or robot geometry');
    this.mine=Uint8Array.from(m.body_rootid,t=>t===this.base);
    this.nearHand=Uint8Array.from(names,x=>/^left-(hand|finger)/.test(x));
    this.jaws=names.map((x,i)=>x==='left-finger-a'||x==='left-finger-b'?i:-1).filter(i=>i>=0);
    this.loose=names.map((_,b)=>b).filter(b=>!this.mine[b]&&m.body_dofnum[b]===6&&b!==this.hp);
    this.v=[0,0,0];this.jam=null;this.leant=0;this.felt=0;this.holding=false;this.freed=-1;
    this.goal=F(m.nu);this.rate=F(m.nu);this.rate.fill(1.2);
    this.q=I(m.nu);this.vd=I(m.nu);
    this.motors=plan.motors;
    for(let i=0;i<m.nu;i++){
      const j=m.actuator_trnid[2*i];
      this.q[i]=m.jnt_qposadr[j]; this.vd[i]=m.jnt_dofadr[j];
    }
    this.goal[8]=.2;this.rate[8]=.25;
    this.goal.set(plan.lanes,9);this.goal.set(plan.lanes.map((x,j)=>[0,4,5].includes(j)?-x:x),20);
    for(const i of this.motors)d.qpos[this.q[i]]=d.ctrl[i]=this.goal[i];
    this.left=new Hand(this,'left');this.right=new Hand(this,'right');
    d.qpos.set([plan.start[0],plan.start[1],.004,1,0,0,0],this.free);
    const dofs=Array.from({length:m.nv-m.body_dofadr[this.base]},(_,i)=>i+m.body_dofadr[this.base]);
    this.bodyDofs=dofs.filter(j=>[this.left,this.right].every(h=>j<h.v||j>=h.v+5));
    this.con=m.body_contype.slice();this.aff=m.body_conaffinity.slice();
    this.touch=Array.from({length:m.ngeom},(_,i)=>i).filter(g=>m.geom_group[g]===3&&m.geom_contype[g]>0);
    this.B=[...new Set(this.touch.map(g=>m.geom_bodyid[g]))];
    this.freeBodies=names.map((_,i)=>i).filter(b=>m.body_treeid[b]>=0&&m.body_dofnum[b]>0&&(!this.mine[b]||b===this.base));
    this.mj.mj_forward(m,d);
  }
  at(){const q=this.d.qpos,k=this.free;return [q[k],q[k+1],2*Math.atan2(q[k+6],q[k+3])]}
  hand(){return vec(this.d.site_xpos,this.site)}
  object(){return vec(this.d.xpos,this.hp)}
  lean(){const a=this.d.xmat,k=9*this.base;return [-a[k+6],-a[k+7]]}
  norm(){return Math.hypot(...this.lean())}
  time(){return Math.round(this.d.time/dt)}
  // Equivalent to the two mj_forward calls in tries.state / tries.enter.
  enter(){
    this.mj.mj_forward(this.m,this.d); this.mj.mj_forward(this.m,this.d);
    this.was=[this.d.xpos.slice(),this.d.xmat.slice()];
  }
  contacts(fn){
    const {m,d}=this;
    if(!d.ncon)return;
    const list=d.contact, gb=m.geom_bodyid;
    try{
      for(let i=0;i<d.ncon;i++){
        const c=list.get(i);
        try{if(fn(gb[c.geom1],gb[c.geom2],c,i)===true)return true}
        finally{c.delete()}
      }
    }finally{list.delete()}
  }
  has(){
    return !!this.contacts((a,b)=>(a===this.hp&&!!this.nearHand[b])||(b===this.hp&&!!this.nearHand[a]));
  }
  stands(){
    return !!this.contacts((a,b,c)=>(a===this.hp)!==(b===this.hp)&&!this.mine[a===this.hp?b:a]&&Math.abs(c.frame[2])>.5&&c.dist<0);
  }
  objectContacts(){
    const out=[];
    this.contacts((a,b,c,i)=>{
      if(a!==this.hp&&b!==this.hp)return;
      const partner=a===this.hp?b:a;
      this.mj.mj_contactForce(this.m,this.d,i,this.wrench);
      out.push({partner,hand:!!this.nearHand[partner],force:this.wrench.GetView()[0],
                pos:[...c.pos],distance:c.dist,normal:Array.from(c.frame.subarray(0,3)),
                support:!this.mine[partner]&&Math.abs(c.frame[2])>.5&&c.dist<0});
    });
    return out;
  }
  top(b){
    const {m,d}=this;let z=0;
    for(let g=m.body_geomadr[b],n=g+m.body_geomnum[b];g<n;g++)if(m.geom_group[g]===3){
      const t=m.geom_type[g],s=vec(m.geom_size,g);
      const half=t===6?s:[s[0],s[0],t===2?s[0]:s[1]+(t===3?s[0]:0)];
      z=Math.max(z,d.geom_xpos[g*3+2]+dot(row(d.geom_xmat,g).map(Math.abs),half));
    }
    return z;
  }
  baseHits(){
    const set=new Set();
    this.contacts((a,b)=>{
      if(a!==this.base&&b!==this.base)return;
      const other=a===this.base?b:a;
      if(!this.mine[other]&&this.top(other)>.05)set.add(other);
    });
    return set;
  }
  sill(){
    return !!this.contacts((a,b)=>{
      if(this.mine[a]===this.mine[b])return false;
      const top=this.top(this.mine[a]?b:a);
      return top>.004&&top<.04;
    });
  }
  wedged(){
    const {m,d,wrench,mj}=this,o=vec(d.xpos,this.base);
    let tx=0,ty=0;
    this.contacts((a,b,c,i)=>{
      const x=!!this.mine[a]||(this.holding&&a===this.hp),y=!!this.mine[b]||(this.holding&&b===this.hp);
      if(x===y||c.pos[2]-o[2]<.3)return;
      mj.mj_contactForce(m,d,i,wrench);
      const f=wrench.GetView(), A=c.frame, k=y?1:-1;
      const v=j=>A[j]*f[0]+A[3+j]*f[1]+A[6+j]*f[2],p=c.pos;
      tx+=((p[1]-o[1])*v(2)-(p[2]-o[2])*v(1))*k;
      ty+=((p[2]-o[2])*v(0)-(p[0]-o[0])*v(2))*k;
    });
    return Math.hypot(tx,ty);
  }
  // fast.wheels chooses the nearest legal fork orientation in both directions.
  wheels(){
    const {d,v:[v,u,w]}=this, q=d.qpos, ctrl=d.ctrl;
    for(let i=0;i<4;i++){
      const at=q[this.q[i*2+1]],a=v-w*(i%2?-.147:.147),b=u+w*(i<2?.178:-.178);
      const fast=Math.hypot(a,b),t=fast>1e-4?Math.atan2(b,a):at;
      let least=Infinity,k=0;
      for(let j=0;j<5;j++){
        const c=t+(j-2)*Math.PI,far=Math.abs(c-at)+9*(Math.abs(c)>3.5);
        if(far<least){least=far;k=j}
      }
      ctrl[2*i+1]=t+(k-2)*Math.PI;
      ctrl[2*i]=(k%2===0?1:-1)*fast*Math.max(0,Math.cos(ctrl[2*i+1]-at))**3/.0508;
    }
  }
  // Each connected sleeping group is either wholly enabled, or wholly asleep.
  near(){
    const {m,d}=this, sleep=d.tree_asleep, tree=m.body_treeid;
    const up=this.freeBodies.filter(b=>sleep[tree[b]]<0);
    const best=F(m.nbody).fill(9), x=d.xpos,p=d.geom_xpos,body=m.geom_bodyid,r=m.geom_rbound;
    for(const g of this.touch){
      let s=Infinity;
      for(const b of up){
        const u=p[3*g]-x[3*b],v=p[3*g+1]-x[3*b+1],w=p[3*g+2]-x[3*b+2];
        s=Math.min(s,u*u+v*v+w*w);
      }
      best[body[g]]=Math.min(best[body[g]],Math.sqrt(s)-r[g]);
    }
    const least=F(m.ntree).fill(9), leader=I(m.ntree);
    for(let i=0;i<m.ntree;i++){
      let j=i,k=i,n=0;
      while(sleep[j]>=0&&sleep[j]!==i){
        j=sleep[j];k=Math.min(k,j);
        if(++n>m.ntree)throw Error('Invalid sleeping group');
      }
      leader[i]=k;
    }
    for(let b=0;b<m.nbody;b++)if(tree[b]>=0){
      const k=leader[tree[b]];least[k]=Math.min(least[k],best[b]);
    }
    const con=m.body_contype,aff=m.body_conaffinity;
    this.active=0;
    for(const b of this.B){
      const on=(tree[b]>=0?least[leader[tree[b]]]:best[b])<2.3;
      con[b]=on?this.con[b]:0;aff[b]=on?this.aff[b]:0;
      if(on)this.active++;
    }
  }
  burden(){
    this.felt=this.holding?Math.min(1,this.felt+2*dt):0;
    if(!this.felt)return null;
    const {mj,m,d,J,hp}=this;
    mj.mj_jac(m,d,J,null,d.subtree_com.subarray(3*hp,3*hp+3),this.palm);
    return J.GetView().subarray(2*m.nv);
  }
  ownWeight(more){
    const {m,d,plan}=this,F=m.actuator_forcerange,b=d.qfrc_bias,a=d.qfrc_applied;
    let j=0;
    for(const i of this.motors){
      const u=this.vd[i], max=plan.maxForce[j++];
      const f=clamp(b[u]+(more?more[u]*9.81*this.kg*this.felt:0),-max,max);
      a[u]=f; F[2*i]=i===8?Math.max(-max-f,-150):-max-f; F[2*i+1]=max-f;
    }
  }
  rouse(){
    const {m,d}=this,up=new Set();
    this.contacts((a,b)=>{
      for(const body of [a,b]){
        const t=m.body_treeid[body];
        if(t>=0&&d.tree_asleep[t]>=0)up.add(m.tree_dofadr[t]);
      }
    });
    for(const j of up)d.qfrc_applied[j]=1e-6;
    this.mj.mj_forward(m,d);
    for(const j of up)d.qfrc_applied[j]=0;
  }
  // Each yield follows an executed block. Stepping can pause before integration.
  *step(v=0,w=0,u=0){
    const {m,d}=this,[x,y]=this.lean(),n=this.time();
    if(Math.hypot(x,y)>.15){if(v*x<=0)v=0;if(u*y<=0)u=0;w=0}
    if(n%20===0){
      this.hard=this.wedged(); const fast=maxabs(this.v)>.02;
      if(!fast)this.leant=this.hard;
      if(this.hard<Math.max(50,1.3*this.leant+20)||!fast)this.jam=null;
      else if(!this.jam)this.jam=[this.v[0],this.v[1],.3*this.v[2]];
      yield 'wedged';
    }
    if(this.jam&&dot([v,u,.3*w],this.jam)>=0)v=u=w=0;
    this.v[0]=close(this.v[0],v,1.2*dt);
    this.v[1]=close(this.v[1],u,1.2*dt);
    this.v[2]=close(this.v[2],w,5*dt);
    yield 'limits';
    this.wheels();
    yield 'wheels';
    const ctrl=d.ctrl;
    for(const i of this.motors)ctrl[i]=close(ctrl[i],this.goal[i],this.rate[i]*dt);
    yield 'motors';
    this.left.step(m,d);this.right.step(m,d);
    yield 'fingers';
    if(n%50===0){this.near();yield 'near'}
    const extra=this.burden();
    if(extra)yield 'burden';
    this.ownWeight(extra);
    yield 'weight';
    if(d.time<=this.freed&&d.tree_asleep[this.tree]<0)d.tree_asleep[this.tree]=-11;
    try{this.mj.mj_step(m,d)}
    catch(e){
      if(!/contact involves sleeping geom/i.test(String(e)))throw e;
      this.rouse();this.mj.mj_step(m,d);
    }
    yield 'physics';
  }
  *start(){
    for(let i=0;i<250;i++)yield* this.step();
    this.enter();
  }
  grasp(){
    this.holding=true;this.lain=row(this.d.xmat,this.hp);
  }
  carry(){
    const {m,hp,g}=this;
    if(m.geom_contype[g])m.geom_conaffinity[g]|=4;
    m.body_conaffinity[hp]|=4;this.aff[hp]|=4;
  }
  release(){
    this.freed=this.d.time+1;this.holding=false;
    this.left.press=0;this.left.goal=Math.min(.16,this.left.wide(this.d)+.03);
  }
  placement(){
    // Robot.points samples all six faces, including corners. For its single box,
    // this is the equivalent midpoint and bottom of the transformed AABB.
    const {d,m,g,hp,plan}=this,p=vec(d.geom_xpos,g);
    const bottom=p[2]-dot(row(d.geom_xmat,g).map(Math.abs),vec(m.geom_size,g));
    const upright=dot(row(d.xmat,hp),this.lain);
    const offset=Math.hypot(p[0]-plan.target[0],p[1]-plan.target[1]);
    const dz=bottom-plan.target[2];
    return {bottom,upright,offset,dz,xy:p.slice(0,2),fell:upright<.87||Math.abs(dz)>.03||offset>.08};
  }
  disturbedObjects(){
    const {m,d,was:[p,A]}=this,out=[];
    for(const b of this.loose){
      const k=3*b, dx=d.xpos[k]-p[k], dy=d.xpos[k+1]-p[k+1], dz=d.xpos[k+2]-p[k+2];
      const far=Math.hypot(dx,dy,dz),tip=dot(row(d.xmat,b),row(A,b));
      if(dz<-.1||far>(m.body_subtreemass[b]>9?.04:p[k+2]>.3&&!this.soft[b]?.15:.5)
        ||(!this.soft[b]&&tip<.87&&Math.abs(dz)>.01))out.push(b);
    }
    return out;
  }
}
