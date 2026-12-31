
// Trace only entered JS methods. A route label shows where a planner synthesized a
// waypoint, and never appears as a browser call unless the browser made that call.
class Blocks {
  constructor(width){this.width=width;this.size=0;this.pages=[]}
  add(){
    const n=this.size++,i=n>>10,j=(n&1023)*this.width;
    if(!this.pages[i])this.pages[i]=new Float32Array(1024*this.width);
    return this.pages[i].subarray(j,j+this.width);
  }
  at(n){
    const j=(n&1023)*this.width;
    return this.pages[n>>10].subarray(j,j+this.width);
  }
}

function capture(r){
  const stack=[],visits=[],cache=[],codes=new Map();
  let active=false;
  function enter(k){
    stack.push(k);
    if(!active)return;
    const path=stack.join(' › '), last=visits.at(-1);
    if(last?.path===path)last.n++;
    else visits.push({path,n:1});
  }
  function wrap(target,names,prefix=''){
    for(const name of names.split(' ')){
      const f=target[name],k=prefix+name;
      if(f.constructor.name==='GeneratorFunction'){
        target[name]=function*(...args){
          enter(k);
          try{return yield* f.apply(this,args)}finally{stack.pop()}
        };
      }else{
        target[name]=function(...args){
          if(!active)return f.apply(this,args);
          enter(k);
          try{return f.apply(this,args)}finally{stack.pop()}
        };
      }
    }
  }
  wrap(r,'play start enter execute tick step follow stop face creep back send settle run grip pauseFor');
  wrap(r,'has stands object placement grasp release carry disturbedObjects wedged wheels near burden ownWeight rouse contacts baseHits sill');
  for(const key of ['left','right'])wrap(r[key],'step there',key+'.');
  r.mj=Object.create(r.mj);
  wrap(r.mj,'mj_forward mj_step mj_contactForce mj_jac');
  function code(){
    const owner=stack.join(' › '),key=owner+'|'+visits.map(c=>c.path+'*'+c.n).join('|');
    if(!codes.has(key)){codes.set(key,cache.length);cache.push({owner,calls:visits.slice()})}
    return codes.get(key);
  }
  return {cache,next(gen,enable){
    visits.length=0;active=enable;
    try{
      const {done,value}=gen.next();
      if(done)throw Error('Unexpected end of motion');
      return [value,enable?code():0];
    }finally{active=false}
  }};
}
const tuple=(a,i,n=3)=>Array.from(a.subarray(i,i+n));
const vec=(a,b,n=3)=>tuple(a,b*n,n);
const family=/^(?:lower-shelves|upper-shelves|shelf-worktop|worktop-(?:end-panel|apron)|desk(?:-|$)|chair$|closet-|wall-panel|wall-shelf-|bed-(?:base|mattress|topper|headboard|drawer-)|seat-cushion)/;
function room(r){
  const {names,m,d,hp,base,plan}=r;
  const groups=[],moving=[];
  for(let b=1;b<m.nbody;b++){
    const robot=!!r.mine[b],name=names[b],main=family.test(name);
    const p=d.xpos.subarray(b*3,b*3+3);
    const prop=r.style.get(name);
    if(!robot&&b!==hp&&!main&&!(prop&&p[0]>-1.62&&p[0]<.045&&p[1]>-1.62&&p[1]<.06&&p[2]>.680&&p[2]<1.88))continue;
    const pose=[...vec(d.xpos,b),...vec(d.xquat,b,4)],geoms=[];
    const end=m.body_geomadr[b]+m.body_geomnum[b];
    for(let g=m.body_geomadr[b];g<end;g++){
      if(!m.geom_contype[g]&&!m.geom_conaffinity[g])continue;
      if(!robot&&m.geom_group[g]!==3)continue;
      geoms.push({type:m.geom_type[g],size:vec(m.geom_size,g),p:vec(m.geom_pos,g),q:vec(m.geom_quat,g,4)});
    }
    const index=(robot||b===hp||m.body_treeid[b]>=0)?moving.push(b)-1:-1;
    if(!main&&!robot&&b!==hp&&!geoms.length){if(index>=0)moving.pop();continue}
    groups.push({b,parent:m.body_parentid[b],name:main||robot||b===hp?name:'prop-'+b,prop,robot,index,geoms,pose});
  }
  return {groups,moving,hp,base,target:plan.target,jaws:r.jaws,palm:r.palm,
    tracks:r.program.filter(x=>x.op==='follow').map(x=>x.P),count:r.program.length};
}
const ids=new Map(),keys=[];
const id=k=>{if(!ids.has(k)){ids.set(k,keys.length);keys.push(k)}return ids.get(k)};
const hot=['press','grasp','support','let','placement','score'];
export class History {
  constructor(r){
    this.r=r;this.trace=capture(r);this.gen=r.play();
    // The .5 s initial settling is simulated, outside the episode time.
    for(;;){
      const [op]=this.trace.next(this.gen,r.time()>=250);
      if(op==='ready')break;
    }
    const info=this.info=room(r);
    this.poses=new Blocks(7*info.moving.length);
    this.sensor=new Blocks(19);
    this.events=new Blocks(50);this.contacts=new Blocks(10);
    this.mark={};this.done=false;this.t0=r.time();this.first=0;this.prev='';
    this.record('ready',this.trace.cache.length-1);
  }
  addPose(){
    const {r,info}=this,d=r.d,p=this.poses.add(),x=d.xpos,q=d.xquat;
    for(let i=0;i<info.moving.length;i++){
      const b=info.moving[i];
      p.set(x.subarray(3*b,3*b+3),7*i);
      p.set(q.subarray(4*b,4*b+4),7*i+3);
    }
    const a=this.sensor.add();
    a.set(r.at());a.set(r.hand(),3);a.set(r.object(),6);a[9]=r.left.wide(d);
    a[10]=r.norm();a[11]=r.distance;a[12]=Number.isFinite(r.maxHeight)?r.maxHeight:a[8];a[13]=d.ncon;
    a[14]=this.contacts.size;
    for(const c of r.objectContacts()){
      const v=this.contacts.add();
      v.set(c.pos);v.set(c.normal,3);v[6]=c.partner;v[7]=c.force;v[8]=c.distance;
      v[9]=c.hand?1:c.support?2:0;
    }
    a[15]=this.contacts.size;
    a[16]=d.qpos[r.q[8]];a[17]=d.actuator_force[r.left.a];a[18]=d.actuator_force[r.left.a+1];
  }
  record(op,path){
    const {r,events}=this,step=r.time()-this.t0, idx=events.size;
    if(step===this.poses.size)this.addPose();
    if(step+1!==this.poses.size)throw Error('Missing physical step');
    const boundary=this.prev==='physics'&&op!=='settle'||this.prev==='settle'||this.prev==='ready'||op==='begin';
    if(boundary)this.first=idx;
    this.prev=op;
    const a=events.add();
    a[0]=id(op);a[1]=r.cursor;a[2]=id(r.stage);a[3]=path;a[4]=step;a[5]=this.first;
    a.set(r.v,6);a[9]=r.left.goal;a[10]=r.left.now;a[11]=r.left.press;
    a[12]=r.felt;a[13]=+r.holding;a[14]=r.met==null?-1:+r.met;
    a[15]=r.goal[8];a[16]=r.sendTime||0;a[17]=r.still;a[18]=r.far;a[19]=r.clearance||0;
    if(r.aim)a.set(r.aim,20);
    a[23]=r.pathIndex||0;a[24]=r.hard||0;a[25]=r.active;a[26]=r.jawForce;a[27]=+r.stopDescent;
    a[28]=r.d.qfrc_applied[r.vd[8]];
    a.set(r.d.ctrl.subarray(0,17),29);
    a[46]=r.d.qfrc_applied[r.vd[10]];a[47]=r.d.qfrc_applied[r.vd[11]];
    a[48]=Number(!!r.aim);a[49]=r.limit||0;
    if(this.mark[op]==null)this.mark[op]=idx;
    if(op==='score')this.done=true;
  }
  row(i){
    const a=this.events.at(i),step=a[4],sen=this.sensor.at(step);
    return {index:i,op:keys[a[0]],cursor:a[1],stage:keys[a[2]],...this.trace.cache[a[3]],
      step,first:a[5],v:tuple(a,6),goal:a[9],now:a[10],press:a[11],felt:a[12],holding:!!a[13],
      met:a[14]===-1?null:!!a[14],lift:a[15],sendTime:a[16],still:a[17],far:a[18],clearance:a[19],
      aim:a[48]?tuple(a,20):null,path:a[23],torque:a[24],active:a[25],jawForce:a[26],touched:!!a[27],
      weight:a[28],ctrl:tuple(a,29,17),shoulder:a[46],elbow:a[47],limit:a[49],at:tuple(sen,0),
      hand:tuple(sen,3),object:tuple(sen,6),gap:sen[9],lean:sen[10],distance:sen[11],
      peak:sen[12],ncon:sen[13],actualLift:sen[16],forces:tuple(sen,17,2)};
  }
  view(i){
    const idx=Math.max(0,Math.min(this.events.size-1,i)),s=this.row(idx);
    s.rows=[];
    for(let k=s.first;k<=idx;k++)s.rows.push(this.row(k));
    s.size=this.events.size;s.mark=this.mark;s.done=s.op==='score';
    if(s.done)s.result=this.r.result;
    if(this.mark.placement!=null&&idx>=this.mark.placement)s.landing=this.r.landing;
    const a=this.sensor.at(s.step);
    s.pose=this.poses.at(s.step).slice();
    s.contacts=[];
    for(let k=a[14];k<a[15];k++){
      const v=this.contacts.at(k);
      s.contacts.push({pos:tuple(v,0),normal:tuple(v,3),body:v[6],force:v[7],dist:v[8],hand:v[9]===1,support:v[9]===2});
    }
    const cmd=this.r.program[s.cursor];
    if(cmd)s.action={op:cmd.op,q:cmd.q,slow:cmd.slow,path:cmd.path,P:cmd.P?.length};
    return s;
  }
  advance(mode,index,ticks){
    if(mode==='view')return this.view(index);
    const goal=mode==='grasp'||mode==='support'||mode==='let'||mode==='placement'?mode:null;
    if(goal&&this.mark[goal]!=null)return this.view(this.mark[goal]);
    if(mode==='step'&&index+1<this.events.size)return this.view(index+1);
    const cap=Math.max(1,Math.min(ticks,250)),end=this.events.at(index)[4]+cap;
    if(mode==='play'&&index+1<this.events.size){
      while(index+1<this.events.size){
        const a=this.events.at(++index);
        if(a[4]>=end||hot.includes(keys[a[0]]))break;
      }
      return this.view(index);
    }
    const time=performance.now();
    while(!this.done){
      const [op,path]=this.trace.next(this.gen,true);
      this.record(op,path);
      if(mode==='step'||op===goal||this.done)break;
      if(mode==='play'&&hot.includes(op))break;
      if(op==='physics'&&(this.r.time()-this.t0>=end||performance.now()-time>155))break;
    }
    return this.view(this.events.size-1);
  }
}
