// Generator variants preserve the verified assignments, tests and order of
// operations, including the program's simulated calibration flights. A public
// pilot call is the last effect of every live stage callback. Defer just that
// call on an inspected tick so Step can pause inside it. Probe aircraft and
// skipped ticks continue to use the original synchronous methods.
const steps={
  49:'...e.toArray()',50:'k',51:'...w.toArray()',52:'...tau.toArray()',53:'...tau.toArray()',
  54:'...tau.toArray()',55:'tau.x',56:'tau.y',57:'tau.z',58:'...this.command',59:'...quad.force',
  63:'t',64:'u',65:'duration',66:'f',67:'v',68:'a',69:'Number(half)',70:'angle',71:'...this.desired.toArray()',
  72:'...this.desired.toArray()',73:'...this.rate.toArray()',74:'...this.feedForward.toArray()',75:'load',78:'load',79:'load',
  86:'u',87:'s',88:'b',89:'d',90:'dd',91:'T',92:'...p.toArray(),...v.toArray()',98:'...desired.toArray()',
  101:'ramp',102:'gain',103:'desired.x',104:'desired.z',
  109:'...p.toArray(),...v.toArray()',114:'...this.direction.toArray()',
  121:'...axis.toArray()',122:'...this.desired.toArray()',123:'...this.rate.toArray()',124:'...this.feedForward.toArray()',
  129:'...this.direction.toArray()',134:'...desired.toArray()',135:'lift',136:'...this.desired.toArray()',
  137:'...this.desired.toArray()',138:'...this.rate.toArray()',139:'...this.feedForward.toArray()'
};
const methods=[
  ['actuate',48,60],['turn',62,81],['hold',83,106],['transit',108,116],
  ['bank',119,126],['track',128,131],['level',133,141]
];
const publicCall=/pilot\.(turn|hold|transit|bank|track)\(/;
const branches=new Set([72,78,79,137]);
function pilot(text){
  const src=text.split('\n'),generated=[];
  for(const [name,lo,hi] of methods){
    const start=name==='bank'?lo+1:lo;
    const out=src.slice(lo-1,hi);
    out[0]=out[0].replace(name,'*$'+name);
    out[start-lo]+='const $w=globalThis.q4Watch; $w.stack.push("Controller.'+name+'");try{';
    if(!['actuate','level'].includes(name)){
      const call='if(this.$inspect){this.$key.method="'+name+'"; this.$next=this.$'+name+'(...arguments); this.$args=globalThis.q4Watch.args("'+name+'",arguments);return}';
      src[start-1]+=call;
    }
    for(let n=start+1;n<hi;n++){
      let l=out[n-lo];
      for(const target of ['actuate','level'])l=l.replace('this.'+target+'(','yield* this.$'+target+'(');
      l=l.replace('allocate(','yield* $allocate(').replace('quad.step(','yield* quad.$plant(');
      if(n in steps){
        let tap=';yield $w.operation("p'+n+'",['+steps[n]+']);';
        if(l.includes('clamp('))tap=';$w.call("clamp")'+tap;
        // A yield is inside its branch. Skipped corrections stay absent.
        if(branches.has(n))l=l.replace(/^(.*?\)\s+)(.*)$/,'$1{$2')+tap+'}';
        else l+=tap;
      }
      out[n-lo]=l;
    }
    out[hi-lo]='}finally{$w.stack.pop()}}';
    generated.push(out.join('\n'));
  }
  src[140]+='\n'+generated.join('\n');
  return "import { $allocate } from './airframe.ts';\n"+src.join('\n');
}

function capture(name,args){
  const [,a,b=0,c=0,d=0,e]=args;
  if(name==='turn')return [b,a.angle,a.duration,a.boost,a.catch];
  if(name==='hold')return [Number(a),b,args[3]??260];
  if(name==='bank')return [a,b,c,d,e?.idle??0];
  return [a,b,c];
}

function fly(text){
  const s=text.split('\n').slice(37,144);
  const change=(n,str)=>s[n-38]+=str;
  s[0]=s[0].replace('function simulate','function* watchFlight');
  change(38,'const $w=globalThis.q4Watch;');
  // Yield at the boundary, after the current sample has been written.
  change(123,`
    const $show=yield {boundary:true,ms,frames,phases,index,duration,rotation,gate,route,command:pilot.command}
    pilot.$inspect=$show
    if($show){
      $w.stack.push("simulate")
      pilot.$next=null
      pilot.$key=null
      pilot.$probes=[]
    }`);
  change(124,';if($show)yield $w.operation("f125",[index,ms-phases[index].start,before]);');
  change(125,`
    if($show){
      const site=pilot.$key
      if(!pilot.$next||!site)throw Error("No observed pilot call")
      $w.stack.push(site.owner)
      for(const item of pilot.$probes)yield item
      $w.call("Controller."+site.method)
      yield $w.operation(site.key,pilot.$args)
      yield* pilot.$next
      pilot.$next=null
      $w.stack.pop()
      $w.stack.pop()
    }`);
  return text+'\n'+s.join('\n');
}

// A site is stamped by the actual calling statement, including shared calls
// reached from both the horizontal and vertical slit programs.
const sourceNames={flight:'f',slit:'h',slot:'v',gate:'g'};
const helpers={g38:'runup',v18:'approach',v26:'lift',v31:'bank',v37:'coast',v92:'recover',
  h20:'approach',h29:'lift',h34:'pitch',h38:'coast'};
function stamp(tag,text){
  return text.split('\n').map((line,i)=>{
    const key=tag+(i+1);
    if(!publicCall.test(line))return line;
    const where=helpers[key]?'stage › '+helpers[key]:'stage';
    return line.replace(publicCall,'globalThis.q4Watch.site(pilot,"'+key+'","'+where+'").$1(');
  }).join('\n');
}

// These probes are actual internal-model rollouts. Retain only the latest
// pass of each tuning loop. Slot and slit cache their plans after the first.
function instrumentCalibration(file,code){
  const marks={
    controller:[170,'mode,upsideDown?"exit":"turn",trial,[probe.position.y-HOVER,probe.velocity.y,arc.boost,arc.catch]'],
    slot:[58,'"slot","slot",k,[p.z,v.y,plan.speed,plan.boost,plan.vx,plan.x,plan.climb]'],
    slit:[53,'"slit","slit",k,[c.position.z,c.velocity.y,p.speed,p.boost,p.climb]'],
    gate:[62,'"gate","gate",k,[crossing,speed]']
  };
  const [n,args]=marks[file],src=code.split('\n');
  src[n-1]+=';globalThis.q4Watch.trial('+args+');';
  return src.join('\n');
}
export function acroHooks(path,code){
  if(path==='src/sim/controller.ts'){
    const records=new Map();
    globalThis.q4Watch.trial=(mode,kind,index,measured)=>{
      if(!records.has(mode))records.set(mode,{});
      const log=records.get(mode);
      if(index===0)log[kind]=[];
      log[kind].push(measured);
    };
    globalThis.q4Watch.plan=mode=>records.get(mode);
    globalThis.q4Watch.args=capture;
    globalThis.q4Watch.site=(pilot,key,owner)=>{
      if(pilot.$inspect)pilot.$key={key,owner};
      return pilot;
    };
    return pilot(instrumentCalibration('controller',code));
  }
  const file=path.match(/\/(flight|slit|slot|gate)\.ts$/)?.[1];
  if(!file)return code;
  let text=stamp(sourceNames[file],code);
  if(file==='flight')return fly(text);
  text=instrumentCalibration(file,text);
  if(file==='slit'){
    const a=text.split('\n');
    // On the first lift tick the code tests a bounded series of boosts using
    // an isolated copy of the measured state. Log only tests it actually ran.
    a[74]=a[74].replace(/(plan\s*)\)/,'$1,$observer)');
    a[79]+=';if($observer?.$inspect){const w=globalThis.q4Watch; w.stack.push("stage","trimLift");w.call("altitudeError");$observer.$probes.push(w.operation("h80",[n,test.boost,error]));w.stack.splice(-2)}';
    a[99]=a[99].replace('trimLift(craft,plan)','trimLift(craft,plan,pilot)');
    text=a.join('\n');
  }
  return text;
}
