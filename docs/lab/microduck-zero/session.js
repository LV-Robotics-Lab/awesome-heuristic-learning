import {start} from './engine.js';
import {C,profile} from './trial.js';

// The second lane observes its own model. Sharing the event clock only keeps
// the two measurements comparable. No state, parameters or scores cross lanes.
class Lane {
  constructor(run){ this.run=run }
  reset(trial,record) {
    this.run.begin(trial,record);
    this.trial=trial;
    this.arrival=0;
    this.peak=0;
    this.drift=0;
    this.poses=0;
    this.switches=0;
    this.left=this.right=this.count=this.air=this.stance=0;
    this.stop=0;
    this.observed=-1;
    this.trail=[];
  }

  step(mode='beat',record=true,file='',line=0) {
    const app=this.run;
    const phase=app.step(mode,record,file,line);
    if(phase==='done'||phase==='beat') {
      const world=app.world;
      const [x,y]=world.qpos;
      this.peak=Math.max(this.peak,Math.acos(Math.max(-1,Math.min(1,world.matrix[8]))));
      this.drift=Math.max(this.drift,Math.abs(y));
      if(!this.arrival&&x>=2)this.arrival=app.ticks;
      if(!this.arrival&&app.ticks>80) {
        const mask=world.e.support();
        this.count++;
        if(!mask)this.air++;
        if(mask===1||mask===2) {
          if(this.stance&&mask!==this.stance)this.switches++;
          this.stance=mask;
          if(mask===1)this.left++;else this.right++;
        }
      }
      if(!this.stop&&app.cpu.state[2])this.stop=app.ticks;
      if(app.ticks%2===1||app.done){
        this.trail.push(x,y);
        if(this.trail.length>256)this.trail.splice(0,2);
      }
    }
    return phase;
  }

  snapshot(){
    const {arrival,peak,drift,left,right,count,air,switches,stop}=this;
    return {...this.run.inspect(),arrival,stop,peak,drift,
      trend:{left,right,count,air,switches},trail:new Float64Array(this.trail)};
  }
}

export async function create(options) {
  const app=await start(options);
  const main=new Lane(app);
  let alternate,peer;
  const finished=()=>app.done&&(!peer||peer.run.done);
  const ticks=()=>Math.max(app.ticks,peer?.run.ticks||0);
  async function reset(name,pair) {
    const other=profile(name).companion;
    if(pair&&other&&!alternate)alternate=new Lane(await app.fork());
    main.reset(name,true);
    peer=pair&&other?alternate:null;
    if(peer)peer.reset(other,false);
  }

  // The primary can pause in C, between 5 ms solves, or inside the scoring
  // function. Never take a solve in the other model beyond that physical time.
  function sync(){
    if(!peer||peer.run.done)return;
    const a=app.world,b=peer.run.world;
    while(!peer.run.done&&b.samples<a.samples) {
      if(!b.tag && b.samples+4<=a.samples && !(a.tag&&b.samples+4===a.samples))
        peer.step('beat',false);
      else peer.step('solve',true);
    }
    if(!peer.run.done&&!a.tag&&b.tag===4)peer.step('beat',false);
    if(!peer.run.done&&a.samples!==b.samples)throw Error('Lane clocks diverged');
  }

  function once(mode='beat',record=true,file='',line=0){
    if(app.done){
      if(peer&&!peer.run.done)peer.step('beat',false);
      return '';
    }
    const before=app.phase;
    let phase=main.step(mode,record,file,line);
    if((mode==='line'||mode==='solve')&&phase==='beat'&&before!=='beat'&&before!=='ready')
      phase=main.step(mode,record,file,line);
    sync();
    return phase;
  }

  function revisit(index){
    // We have recomputed *through the preceding tick*. Re-execute exactly
    // the observed number of real stops, including repeated visits in loops.
    for(let i=0;i<=index;i++){
      const phase=main.step('line');
      sync();
      // An old or malformed link may point past the last visit. Stop at
      // this boundary rather than silently advancing into the next tick.
      if(phase==='beat'||phase==='done')break;
      if(!['c','py','solve'].includes(phase))throw Error('Unexpected stop '+phase);
    }
  }

  function batch({goal,mode='beat',file='',line=0,event=-1,burst=false,budget=48}) {
    const deadline=performance.now()+budget;
    let hit=false;
    const single=['line','control','solve'].includes(mode);
    while(!finished()&&ticks()<goal) {
      let phase;
      if(mode==='brake'){
        phase=once('until',true,C,174);
        hit=phase==='c'||app.done;
      }else if(mode==='flight'){
        phase=once('solve',true);
        const w=app.world;
        hit=(phase==='solve'&&w.samples>320&&w.e.support()===0)||app.done;
      }else if(mode==='until'){
        phase=once('until',true,file,line);
        hit=['c','py'].includes(phase)||app.done;
      }else{
        // On seek, keep the visible tick and possible terminal frame fully
        // instrumented. In particular a fall can occur before the goal.
        phase=once(mode,true);
        hit=single;
      }
      if(hit || performance.now()>=deadline || (!burst&&single))break;
    }
    if(!app.done&&ticks()===goal&&event>=0){revisit(event);hit=true}
    return {hit,complete:hit||ticks()>=goal||finished()};
  }
  return {
    meta:app.meta,reset,batch,once,finished,ticks,
    inspect:()=>({frame:main.snapshot(),other:peer?.snapshot(),ticks:ticks(),done:finished()}),
    close(){alternate?.run.close();app.close()}
  };
}
