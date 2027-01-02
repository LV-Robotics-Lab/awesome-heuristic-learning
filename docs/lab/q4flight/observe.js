// Insert suspension points into independent generator variants of the verified methods.
// The original fast path, including the two-lap initialization, remains callable. No
// aircraft transform is prescribed here. The read-only observers copy values after
// executed statements. See tools/q4flight for the all-tick equivalence check.
const groups={
  c:{
    39:'t,sector',40:'local,d,sign',41:'u',43:'integral,$arm',44:'phi',
    45:'rollRate',46:'rollAccel',47:'cp,sp,c,s',48:'b',51:'...this.desired.toArray()',
    53:'...this.rate.toArray()',58:'...this.acceleration.toArray()',
    72:'ms,yaw',73:'p.x,p.y,p.z,v.x,v.y,v.z',74:'dx,dz',75:'dvx,dvz',76:'pitch',77:'pitchAccel',
    78:'roll.s,roll.c,roll.rollRate,roll.cp',79:'cr,sr',80:'...this.trim',81:'horizontal',82:'vertical',
    83:'lift',84:'...e.toArray()',85:'...w.toArray()',87:'...t.toArray()',88:'t.x',89:'t.y',90:'t.z',
    91:'...this.command',95:'i,f',96:'i,target',97:'i,request',98:'i,...this.command',
    100:'...quad.force',101:'this.pitch',102:'this.pitchRate'
  },
  a:{101:'low',104:'i,x,z,spin',105:'i,d',106:'i,command[i]',107:'min',108:'max',
     110:'ratio',111:'mean',112:'...command'},
  m:{
    81:'d.time',82:'...d.qpos',83:'...d.qvel',84:'d.time',85:'Number(this.started)',
    89:'...w',91:'i,target[i]',93:'...force',96:'j,i,before',97:'j,i,after',98:'j,i,mid',99:'j,i,f',
    100:'j,i,w[i]',101:'j,i,phase[i]',102:'j,i,force[i]',103:'j,i,d.ctrl[i]',105:'j,d.time,...d.ctrl',
    110:'index',112:'index,Number(near)',116:'Number(low)',118:'d.time',
    133:'d.ncon',134:'this.contacts',136:'contact.geom1,contact.geom2,contact.dist',
    142:'...this.position.toArray()',143:'...this.orientation.toArray()',144:'...this.velocity.toArray()',
    145:'...this.rate.toArray()'
  }
};
const stack=[];
let nested=[];
function call(name){
  const path=[...stack,name].join(' › ');
  if(nested.at(-1)?.path===path)nested.at(-1).n++;
  else nested.push({path,n:1});
}
function operation(key,value){
  const row={key,value,owner:stack.join(' › '),calls:nested};
  nested=[];return row;
}
export function clearCalls(){stack.length=0;nested=[]}
// The supplied Float64Array returns a distance but no copied-out endpoints
// in this JS binding. Query only new minima using the documented WASM buffer.
// These extra reads are for the lens. Never supply the result to the policy.
function witness(mj,m,d,i,k,dist,pair){
  const buffer=new mj.DoubleBuffer(6);
  try{
    const gap=mj.mj_geomDistance(m,d,i,k,.06,buffer);
    const values=Array.from(buffer.GetView());
    const length=Math.hypot(...values.slice(0,3).map((x,j)=>x-values[j+3]));
    const valid=Math.abs(gap-dist)<1e-7&&Math.abs(length-Math.abs(dist))<1e-7;
    const p=d.qpos;
    return {ms:d.time*1000,mm:dist*1000,pair,segment:valid?values:null,
      p:Array.from(p.subarray(0,3)),q:[p[4],p[5],p[6],p[3]]};
  }finally{buffer.delete()}
}
globalThis.q4Watch={call,operation,stack,witness};

// Source markers are pinned line numbers, never unconstrained text from the network.
export function attach(path,text){
  if(!['src/sim/circuit.ts','src/sim/airframe.ts','src/sim/mujoco.ts'].includes(path))return text;
  const src=text.split('\n');
  const tap='globalThis.q4Watch';
  function gen(tag,lo,hi,name,alias,enter,edits={},before={}){
    const range=src.slice(lo-1,hi);
    range[0]=range[0].replace(name,alias);
    range[0]+='const $w='+tap+'; $w.stack.push("'+enter+'");try{';
    if(tag!=='m')range[0]+='const $clamp=(...x)=>{$w.call("clamp");return clamp(...x)};';
    if(tag==='m'&&lo===87)range[0]+='let $tests=0; const $probe=(...args)=>{$tests++;$w.call("measure › mj_geomDistance");return measure(...args)};';
    range[range.length-1]='}finally{$w.stack.pop()}}';
    return range.map((line,i)=>{
      const n=lo+i;
      if(i>0)line=line.replaceAll('clamp(','$clamp(').replaceAll('measure(','$probe(');
      if(edits[n])line=edits[n](line);
      if(before[n])line=before[n]+line;
      if(Object.hasOwn(groups[tag],n))
        line+=';yield $w.operation("'+tag+n+'",['+groups[tag][n]+']);';
      return line;
    }).join('\n');
  }
  if(path.endsWith('airframe.ts'))
    return text+'\n'+gen('a',100,113,'function allocate','function* $allocate','allocate');
  if(path.endsWith('circuit.ts')){
    // Observe the three selected ternary arms without evaluating the tests a second time.
    const ref=gen('c',38,60,'reference','*$reference','reference',{
      42:l=>{const idx=l.indexOf('='),head=l.slice(0,idx),body=l.slice(idx+1); const [a,b,c]=body.split('?'); const [x,y]=b.split(':');
        return 'let $arm;'+head+'='+a+'?(($arm=0),'+x+'):'+y+'?(($arm=2),'+c.slice(0,-1)+'):(($arm=1),'},
      43:l=>l+')'
    });
    const stage=gen('c',71,103,'step','*$pilot','CircuitPilot.step',{
      78:l=>l.replace('this.reference(','yield* this.$reference('),
      91:l=>l.replace('allocate(','yield* $allocate('),
      100:l=>l.replace('quad.step(','yield* quad.$plant(')
    });
    src[102]+='\n'+ref+'\n'+stage;
    src[128]=src[128].replace('return ','const $next=')+'; $next.commands=pilot.command; $next.watch=ms=>pilot.$pilot(craft,ms); return $next';
    return textImport()+src.join('\n');
  }
  // Save the exact segment at each new portal minimum. The original code stores
  // only a global minimum and the distance upper limit for each portal.
  src[78]+='\n    q4Records=[]; get q4Data(){return d}';
  src[122]+='\n              if (dist<(this.portalGaps?.[index]??this.gap)) this.q4Records[index]=globalThis.q4Watch.witness(mj,m,d,i,k,dist,[names[i],names[k]]);';
  const start=gen('m',80,86,'start','*$start','start',{
    81:l=>l+';$w.call("mj_resetData")',84:l=>l+';$w.call("mj_forward")'
  });
  const stage=gen('m',87,146,'step','*$plant','Plant.step',{
    88:l=>l.replace('this.start()','yield* this.$start()'),
    94:l=>l+' $tests=0;',
    105:l=>l+';$w.call("mj_step")',118:l=>l+';$w.call("mj_fwdPosition")',
    128:l=>l+';yield $w.operation("m128",[index,i,k,dist]);',
    133:l=>l // the contact test yields immediately before the conditional
  },{
    133:'if($tests)yield $w.operation("m123",[$tests,index,this.portalGaps?.[index]??this.gap,Number(near)]);'
  });
  // Both arms of the contact test must be inspectable.
  const branch=';yield $w.operation("m133",[d.ncon]);';
  const observed=stage.replace(branch,'').replace('if(d.ncon) {',branch+'if(d.ncon) {');
  src[145]+='\n'+start+'\n'+observed;
  return src.join('\n');
}
function textImport(){return "import { $allocate } from './airframe.ts';\n"}
