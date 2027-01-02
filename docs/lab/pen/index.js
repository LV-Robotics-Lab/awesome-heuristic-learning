import {invoke} from '../calls.js';
import {solver,world} from '../vendor/mj315/index.js?v=contacts';
import {referenceFile} from '../reference.js';
// Unitree Dex5-S. Model notices in LICENSE.txt. Physics and trace notes in tools/pen.
import {plant, targetCodes, drops, validationHash} from './inputs.js?v=dex';
import {wideCodes, wideChanges, wideModel} from './thick.js';

const revision = 'e474aa969ba603e232554e2f2ac97b1f5824fb5d';
const path = 'Trinkle23897/beating-neural-nets';
const upstream = 'https://github.com/' + path + '/blob/' + revision + '/unitree/';
const adjustedDigest = '856e02999b8ace66e52a9cb970f21fcc03d5f7cbc7e811b0c8d4696e3ff6c19e';
const originalDigest = '03f54aafa3c4c2de609832a572a0e46242929403bbbad74af00d6ce09f8cab3b';
const dt = 0.02;
const firstSeed = 845230;
const stepsPerTick = 4;
const ticksPerDrop = 3000;

export const camera = {
  target: [-.076, 0, .111], eye: [.100, -.185, .454],
  falling: 48,
};

export const prelude = [
  'e = pen_state_at_release()  # 6 numbers',
  'v = complex(e[3], e[4]) ** 1e-6',
  'a = -15278875*v.imag - 139.94*e[2] + 18.299',
];
const cycle = [
  'i = round(time / 0.02) % 48',
  'p = int((a + i) % 48 / 6)',
  'chars = packed[p::8]',
  'u = [(ord(c)+26)%226 - 127 for c in chars]',
  'ctrl[::2] = array(u) * 0.014',
  'step_with_friction(max_steps=4)',
];

// A failed external source request should never block the physics simulation.
// The optional one-liner is verified and displayed as text. No remote code runs.
async function sha256(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2,'0')).join('');
}
async function fetchText(signal, filename, digest) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timeout = setTimeout(cancel, 3500);
  signal?.addEventListener('abort', cancel, {once:true});
  try {
    const urls = [
      'https://raw.githubusercontent.com/' + path + '/' + revision + '/unitree/' + filename,
      'https://trinkle23897.github.io/beating-neural-nets/unitree/' + filename,
    ];
    for (const url of urls) {
      if (controller.signal.aborted) break;
      try {
        const res = await referenceFile(url, {signal:controller.signal, credentials:'omit'});
        if (!res.ok) continue;
        const bytes = await res.arrayBuffer();
        if (bytes.byteLength !== 365) continue;
        if (await sha256(bytes) === digest) return new TextDecoder().decode(bytes);
      } catch {}
    }
    return null;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}

async function validationReleases(signal) {
  const response=await fetch(new URL('./releases.bin?v='+validationHash.slice(0,12),import.meta.url),{signal});
  if(!response.ok)throw Error('Dex5-S releases HTTP '+response.status);
  const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(bytes.byteLength!==1024*19*8||await sha256(bytes)!==validationHash)throw Error('Invalid Dex5-S releases');
  const file=new DataView(bytes);
  return seed=>{
    const row=Number(seed)-1845230;
    if(!Number.isInteger(row)||row<0||row>=1024)return null;
    const at=(offset,count)=>Array.from({length:count},(_,i)=>file.getFloat64(8*(19*row+offset+i),true));
    return {q:at(0,7),offset:at(7,3),rotation:at(10,9)};
  };
}

export async function sceneBytes(signal, thick) {
  const res = await fetch(new URL('./dex5s.bin', import.meta.url), {signal});
  if (!res.ok) throw new Error('Dex5-S model HTTP ' + res.status);
  const stream = res.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  if (bytes.length !== 4793073) throw new Error('Incomplete Dex5-S scene');
  if (thick) {
    // Restore the original compiled thick scene, including its inertial parameters.
    for (const [offset,base64] of wideChanges)
      bytes.set(Uint8Array.from(atob(base64), c=>c.charCodeAt(0)), offset);
    if (globalThis.crypto?.subtle && await sha256(bytes) !== wideModel)
      throw new Error('Incorrect 17.6 mm scene');
  }
  if(!thick && globalThis.crypto?.subtle &&
     await sha256(bytes)!=='c8e7f83c2552225a2f46370e9b04e6d736e67bd8f725d709502a6dcf58fbcc7b')
    throw new Error('Incorrect 16 mm scene');
  return bytes;
}

export function penAxis(q) {
  const w = q[25], x = q[26], y = q[27], z = q[28];
  return [1-2*(y*y+z*z), 2*(x*y+w*z), 2*(x*z-w*y)];
}

// Measure in the fixed palm's local coordinates. These perturbations were
// sampled with the same NumPy seed as the initial pen state, before any motion.
export function observe(data, drop) {
  const q = data.qpos, palm = data.xmat.subarray(9,18);
  const local = (x, y, z) => [0,1,2].map(k => x*palm[k] + y*palm[k+3] + z*palm[k+6]);
  const pos = local(q[22]-data.xpos[3], q[23]-data.xpos[4], q[24]-data.xpos[5]);
  const [x,y,z] = local(...penAxis(q)), r = drop.rotation;
  return [
    ...pos.map((value,k) => .25*Math.tanh(4*(value+drop.offset[k]))),
    ...[0,3,6].map(k => r[k]*x + r[k+1]*y + r[k+2]*z),
  ];
}

export async function load({zh,signal,options,seed,accelerate=true}) {
  if(options?.grip?.startsWith('pearl')){
    const extension=await import('./pearl/index.js');
    return extension.load({zh,signal,options,seed,accelerate});
  }
  if(options?.grip?.startsWith('fingers')){
    const extension=await import('./fingers/index.js?v=length1');
    return extension.load({zh,signal,options,accelerate});
  }
  if(/^(catch995|settle|look)/.test(options?.grip)){
    const extension=await import('./stages/index.js?v=paired');
    return extension.load({zh,signal,options,accelerate});
  }
  if(/^(?:seven(?:-base|-early|-third|-hour(?:-base)?)?|noesis(?:-wide)?(?:-base)?)$/.test(options?.grip)){
    const extension=await import('./paired/index.js');
    return extension.load({zh,signal,options,accelerate});
  }
  if(options?.grip==='eason'){
    const extension=await import('./eason/index.js');
    return extension.load({zh,signal,options,seed,accelerate});
  }
  if(options?.grip?.startsWith('smooth')){
    const extension=await import('./smooth/index.js');
    return extension.load({zh,signal,options,seed,accelerate});
  }
  if(/^swivel(-base)?$/.test(options?.grip)){
    const extension=await import('./swivel/index.js');
    return extension.load({zh,signal,options,accelerate});
  }
  if(/^whole(-base)?$/.test(options?.grip)){
    const extension=await import('./ws/index.js');
    return extension.load({zh,signal,options,accelerate});
  }
  if(/^rehearse(-base)?$/.test(options?.grip)){
    const extension=await import('./rehearsal/index.js');
    return extension.load({zh,signal,options,accelerate});
  }
  if(/^rulf(-wide)?(-base|-v1)?$/.test(options?.grip)){
    const extension=await import('./rulf/index.js');
    return extension.load({zh,signal,options,accelerate});
  }
  if(/^reach(-wide)?(-base)?$/.test(options?.grip)){
    const extension=await import('./reach/index.js?v=reach22');
    return extension.load({zh,signal,options,accelerate});
  }
  const adjusted = options?.grip === 'adjusted';
  const thick = adjusted || options?.grip === 'wide';
  const file = adjusted ? '365b-thick.py' : '365b.py';
  const expected = adjusted ? adjustedDigest : originalDigest;
  const source = upstream + file;
  const [bytes,raw,physics,heldOut]=await Promise.all([
    sceneBytes(signal,thick),fetchText(signal,file,expected),solver(signal,accelerate),validationReleases(signal),
  ]);
  signal?.throwIfAborted();
  const mj=world(physics,bytes);
  const {model,data}=mj;
  if (model.nq !== 29 || model.nu !== 44 || model.ngeom !== 49 ||
      model.opt.timestep !== dt / stepsPerTick) {
    model.delete();
    throw new Error('Unexpected Dex5-S model. Use MuJoCo 3.15.0');
  }
  const staticFriction = model.dof_frictionloss.slice(0,22);
  // The independent joint-loss study casts each limit to float64 before
  // multiplying it and computing the span. Preserve the original float32
  // subtraction for the default scene. Pen contact geometry never changes.
  const {speed}=plant;
  let kinetic=plant.kinetic,span=plant.span;
  const drag=options?.jointDrag;
  const study=!thick&&Number.isInteger(drag)&&drag>=2&&drag<=10;
  if(study){
    const factor=drag/10;
    for(let j=0;j<22;j++)staticFriction[j]*=factor;
    kinetic=kinetic.map(v=>v*factor);
    span=kinetic.map((v,j)=>staticFriction[j]-v);
  }
  const radius = model.geom_size[3*48], half = model.geom_size[3*48+1];
  if(Math.abs(radius - (thick ? .0088 : .008)) > 1e-9)throw new Error('Wrong pen radius');
  const packed = String.fromCodePoint(...(adjusted ? wideCodes : targetCodes));
  if(raw && raw.split("'")[1] !== packed)throw new Error('Target codes do not match the original');
  const weights = Array.from(packed, c => (c.charCodeAt(0)+26)%226-127);
  const original = thick ? targetCodes.map(n=>(n+26)%226-127) : null;
  const payload = "packed = '" + packed + "'";
  const byteCount = new TextEncoder().encode(packed).length;
  const tr = (en,cn) => zh ? cn : en;
  let drop, count, phase, pose, result, prior, sum, touched, measurement, fixed=null;
  const turns = () => Math.abs(sum) / (2*Math.PI);

  function reset(seed=firstSeed, release) {
    const next = release ?? drops[Number(seed) - firstSeed] ?? heldOut(seed);
    if (!next) throw new RangeError('Dex5-S seed must be 845230–845357 or 1845230–1846253');
    drop = next;
    model.dof_frictionloss.set(staticFriction);
    mj.mj_resetData(model, data);
    data.qpos.fill(0,0,22);
    data.qpos.set(drop.q,22);
    mj.mj_forward(model,data);
    prior = penAxis(data.qpos);
    sum = count = 0;
    phase = pose = result = measurement = null;
    touched = false;
  }

  function advance() {
    const f = model.dof_frictionloss, vel = data.qvel;
    for (let k=0; k<22; k++)
      f[k] = kinetic[k] + span[k] * mj.decay(-((vel[k]/speed)**2));
    invoke('mj_step',()=>mj.mj_step(model,data));
    const axis = penAxis(data.qpos);
    const [x,y,z] = axis;
    const bottom = data.qpos[24] - half*Math.abs(z) - radius*Math.sqrt(Math.max(0,1-z*z));
    if (!Number.isFinite(bottom) || mj.warning()) {
      result = tr('Warning','异常');
    } else if (bottom <= 0) {
      result = tr('Dropped','落地');
    } else {
      if (!touched) touched = Boolean(mj.contact(48));
      sum += prior[0]*y - prior[1]*x;
      prior = axis;
    }
  }

  function* tick() {
    if (result) return true;
    if (count === 0 && fixed !== null) {
      phase = fixed;
      yield {line:0, value:phase+' ticks'};
    } else if (count === 0) {
      const e = invoke('observe',()=>observe(data,drop));
      measurement = e;
      yield {line:0, value:'e[2] = '+e[2].toFixed(4)};
      // Principal complex power, retaining the imaginary component used below.
      const angle = invoke('Math.atan2',()=>Math.atan2(e[4],e[3])), magnitude = invoke('Math.hypot',()=>Math.hypot(e[3],e[4]));
      const imag = magnitude**1e-6 * invoke('Math.sin',()=>Math.sin(angle*1e-6));
      yield {line:1, value:'Im '+imag.toExponential(3)};
      phase = -15278875*imag - 139.94*e[2] + 18.299;
      yield {line:2, value:phase.toFixed(4)+' → '+startTick()};
    }
    const skip = fixed === null ? 0 : 2;
    if (count === 0) yield {line:3-skip, value:packed.length+tr(' chars',' 个字符')+' · '+byteCount+' B'};
    const i = Math.round(data.time/dt) % 48;
    yield {line:4-skip, value:String(i)};
    // Python's modulo stays nonnegative, including negative initial phases.
    pose = Math.floor((((phase+i)%48)+48)%48/6);
    yield {line:5-skip, value:String(pose)};
    const chars = Array.from({length:22}, (_,joint) => packed[joint*8+pose]);
    yield {line:6-skip, value:chars.join('')};
    const u = chars.map(c => (c.charCodeAt(0)+26)%226-127);
    yield {line:7-skip, value:u.slice(0,3).join(', ')+'…'};
    const ctrl = data.ctrl;
    for (let k=0; k<22; k++) ctrl[k*2] = .014*u[k];
    yield {line:8-skip, value:'q₀ '+ctrl[0].toFixed(3)+' rad'};
    for (let n=0; n<stepsPerTick && !result; n++) invoke('advance',advance);
    count++;
    if (!result && count >= ticksPerDrop)
      result = touched && turns()>=10 ? tr('Pass','通过') : tr('Fail','未通过');
    const loss=study?' · f₀ '+model.dof_frictionloss[0].toFixed(5)+' N·m':'';
    yield {line:9-skip, value:data.time.toFixed(3)+' s'+loss};
    return Boolean(result);
  }

  function readout() {
    return [[tr('Turns','有效圈数'),turns().toFixed(2)], result ?
      [tr('Result','结果'),result] : [tr('Pose','手势'),pose===null?'—':(pose+1)+' / 8']];
  }
  reset();
  const loop=cycle.slice();
  if(study)loop[loop.length-1]='step_with_friction(max_steps=4, joint_scale='+(drag/10).toFixed(1)+')';
  const trace=[...prelude,payload,...loop];
  // Absolute tick 0 is the beginning of the first encoded pose.
  // The old fixed comparison used the start chosen for seed 845230 (tick 36).
  function fixPhase(tick=null){
    if(tick!==null&&(!Number.isInteger(tick)||tick<0||tick>=48))throw new RangeError('Expected a tick in 0–47');
    fixed=tick;
    const setup=tick===null ? prelude : ['a = '+tick+'  # fixed starting tick'];
    trace.splice(0,trace.length,...setup,payload,...loop);
  }
  function startTick(){
    return phase===null?null:((Math.floor(phase)%48)+48)%48;
  }
  return {mj,model,data,raw,lines:trace,source,tick,reset,readout,camera,dt,fixPhase,startTick,
    getObservation:()=>measurement, turns, poseIndex:()=>pose, packed, weights, original};
}
