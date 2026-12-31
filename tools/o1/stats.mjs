// Same instrumentation for the author's Node modules and our browser worker.
async function digest(array){
  const h=await crypto.subtle.digest('SHA-256',array);
  return [...new Uint8Array(h)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
export function series(courses,windowTicks) {
  const all=Object.keys(courses).map(name=>({name,course:name,mu:0.8,horizon:windowTicks(name)}));
  // Extra probes have no upstream test score. Include deceleration, reversals and a friction change.
  return all.concat([{name:'reverse',course:'flat',mu:0.8,horizon:220},
    {name:'change',course:'up18',mu:0.55,horizon:250}]);
}
export function drive(name,i) {
  if(name==='reverse') return i<20?0.4:i<120?-0.39:0.32;
  if(name==='change') return i<60?0.28:0.36;
  return 0.4;
}
export function record(sim,item){
  const n=item.horizon;
  const arrays={
    sensor:new Float32Array(n*2336),action:new Float32Array(n*29),target:new Float64Array(n*29),
    ctrl:new Float64Array(n*4*29),state:new Float64Array(n*4*71),
    links:new Float64Array(n*4*sim.data.xpos.length*7/3)
  };
  let steps=0;
  const orig=sim.mj; // Install around the real integration call, without mutating embind exports.
  sim.mj={...orig,mj_step(m,d){
    const step=steps++;
    arrays.ctrl.set(d.ctrl,step*29);
    orig.mj_step(m,d);
    arrays.state.set(d.qpos,step*71);
    arrays.state.set(d.qvel,step*71+36);
    arrays.links.set(d.xpos,step*d.xpos.length*7/3);
    arrays.links.set(d.xquat,step*d.xpos.length*7/3+d.xpos.length);
  }};
  return {
    before(){arrays.sensor.set(sim.obs,sim.count*2336)},
    after(){
      arrays.action.set(sim.last,(sim.count-1)*29);
      arrays.target.set(sim.target,(sim.count-1)*29);
    },
    async finish(){
      sim.mj=orig;
      const ticks=sim.count,hashes={};
      if(!ticks||steps!==4*ticks)throw Error('Unexpected integration count');
      for(const [key,series] of Object.entries(arrays)){
        const view=series.subarray(0,ticks*(series.length/n));
        if(!view.every(Number.isFinite))throw Error('Non-finite '+key);
        hashes[key]=await digest(view);
      }
      return {...item,ticks,steps,fall:sim.fell,xyz:Array.from(sim.data.qpos.slice(0,3)),hashes};
    }
  };
}
