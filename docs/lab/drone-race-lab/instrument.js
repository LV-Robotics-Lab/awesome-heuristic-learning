// Source line numbers are for the exact commits verified by source.js.
// Record a value where it exists, including early exits and skipped controllers.
// No probe writes to any state of the simulation, planner or detector.
export function instrument(file,text){
  const lines=text.split('\n'),after=(n,code)=>lines[n-1]+='\n;'+code,
    before=(n,code)=>lines[n-1]=';'+code+';\n'+lines[n-1];
  const fx='globalThis.__fx',op=(n,args)=>fx+'.op('+n+', '+args+')';
  if(file==='src/sim.js'){
    after(166,fx+'.camera(state,image,mask||vision==="route-only")');
    after(167,'if(mask||vision==="route-only") '+op(167,'0'));
    after(168,op(168,'profile.end,!!profile.t'));
    after(203,fx+'.tick(i)');
    after(75,op(75,'force.toArray()'));
    after(87,op(87,'moment.toArray()'));
    after(95,op(95,'mean,scale'));
    after(204,'if(i%2===0) '+op(204,'cmd.slice()'));
    after(48,op(48,'f, rpm.map(x=>x*x/limit)'));
    after(49,op(49,'d.time,Array.from(d.qpos.subarray(0,3))'));
    after(209,op(209,'safe.min'));
    after(215,op(215,'hit.part,hit.gate'));
    after(227,op(221,'passes.length,centerErrorM'));
    after(236,'if(status==="finish") '+op(236,'lastPassTime'));
    after(236,fx+'.pose(frame(time+dt,s,gap.min),min,peak)');
  }
  if(file==='src/vision/pixels.js')after(52,op(2052,'label,x,y,d'));
  if(file==='src/vision/policy.js'){
    after(32,op(1032,'distance'));
    after(55,op(1055,'horiz.length,vert.length'));
    after(69,op(1069,'cost'));
    before(113,op(1113,'p.toArray()'));
    before(142,'if(stop) '+op(1142,'stop.end'));
    after(145,op(1145,'belief.length'));
    after(146,op(1146,'times.slice(1,-1)'));
    after(156,op(1156,'i+1,times[i+1]'));
    after(160,op(1160,'frame.found.map(list=>list.length)'));
    after(162,op(1162,'j+1,left,g.hits'));
    // This is a single unbraced conditional. Record it within the returned expression.
    if(!lines[168].includes('return (stop = brake(state))'))throw Error('Brake line mismatch');
    lines[168]='        return ('+op(1169,'j+1,g.hits,left')+', (stop = brake(state)))';
    after(171,op(1171,'j+1,!!ob'));
    after(173,op(1173,'j+1,w'));
    after(180,op(1180,'j+1,delta.toArray(),g.p.toArray()'));
    after(181,op(1181,'j+1,g.hits'));
    after(184,op(1184,'j+1,g.q.toArray()'));
    before(188,op(1188,'speed'));
  }
  if(file==='src/planner.js')before(127,op(3127,'end,corrections.length'));
  if(file==='src/vision/rules.js')after(40,op(4040,'i+1,times[i+1],extra'));
  return lines.join('\n');
}
export function recorder(pack){
  const cycles=[],ticks=[],poses=[];
  let current;
  return {
    cycles,ticks,poses,
    camera(s,image,blank){
      current=[[166,s.t]];
      cycles.push({ops:current,raw:blank?pack(image):null});
    },
    tick(i){current=[];ticks[i]=current},
    op(...args){current.push(args)},
    pose(frame,min,peak){poses.push({...frame,min,peak})},
  };
}
