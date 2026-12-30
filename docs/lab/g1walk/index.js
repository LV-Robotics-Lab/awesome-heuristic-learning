import {invoke} from '../calls.js';
// Adapted from Lixin Xu's minimal.py and keyboard adapter. See LICENSE.txt.
import modelInfo from './model.js';
import {solver,world} from '../vendor/mj315/index.js?v=contacts';
import {payload} from '../vendor/mj315/payload.js';
import {verified} from '../upstream.js';
import {describe} from './notes.js?v=wasd';
const source='https://github.com/DavidLXu/g1-heuristic-learning/blob/'+modelInfo.commit+'/minimal.py';
const C=(x,lo,hi)=>invoke('clip',()=>Math.min(hi,Math.max(lo,x)));
const Z=x=>invoke('Z',()=>C(x,0,1));

async function math(signal) {
  const hash='7c04d9078430cb51572e9184d1ee488aadfd081b6bbaa9f1d3d405155bb0ebda';
  const r=await fetch(new URL('arithmetic.wasm?v='+hash.slice(0,12),import.meta.url),{signal});
  if(!r.ok)throw Error('G1 arithmetic HTTP '+r.status);
  const {instance}=await WebAssembly.instantiate(await verified(await r.arrayBuffer(),hash));
  instance.exports._initialize();
  return instance.exports;
}

// This schedule belongs to the evaluation harness. No motor commands are stored.
export function schedule(t){
  return t<1.2?[0,0]:t<4.5?[.52,0]:t<9?[1.55,0]:t<12?[0,0]:t<18.2?[.45,.68]:
    t<22.4?[1.55,0]:t<26?[0,0]:t<29.8?[-.38,0]:t<30.8?[0,0]:t<33.6?[0,.78]:t<36.4?[0,-.78]:[0,0];
}

// The author's browser adapter limits turns while running and brakes before
// reversing. This input mapping is outside the 816-byte controller.
export function keysToVW(keys,t,X,v,w,walkT) {
  if(t<.5)return [0,0];
  const up=keys.has('UP'),dn=keys.has('DOWN');
  const dir=Number(keys.has('LEFT'))-Number(keys.has('RIGHT'));
  const brake=X>.52?.42:0;
  if(up&&!dn){
    if(v<-.02||X<-.08)return [0,0];
    if(dir)return X>.65?[.42,0]:[.44,.48*dir];
    if(keys.has('SHIFT'))return [walkT<1.8?.52:X>1.25?.55:1.28,0];
    return [X>.70?.45:.52,0];
  }
  if(dn&&!up){
    if(v>.01||X>.05||(v>=0&&w>.02))return [brake,0];
    return [-.38,.35*dir];
  }
  if(dir){
    if(Math.abs(X)>.15||Math.abs(v)>.03)return [brake,0];
    return [0,.76*dir];
  }
  return [brake,0];
}

export async function load({zh,signal,options={}}){
  const [api,bytes,arith]=await Promise.all([solver(signal,options.accelerate),
    payload(new URL('scene.bin',import.meta.url),modelInfo,signal),math(signal)]);
  signal?.throwIfAborted();
  const mj=world(api,bytes);
  const {model,data}=mj;
  if(model.nq!==36||model.nv!==35||model.nu!==29||model.opt.timestep!==.002){
    model.delete();throw Error('Expected the G1 29-DoF scene');
  }
  const fma=(a,b,c)=>invoke('mul_add',()=>arith.mul_add(a,b,c)), sin=arith.phase_sin, cos=arith.phase_cos;
  const raw=modelInfo.raw;
  const key=raw.match(/\[\*b"([^"]+)"\]/)[1];
  const lines=[
    'V, W = schedule(d.time)',
    'q, x, y, z = d.qpos[3:7]',
    'U = q - 1j*z',
    'x, y, X, Y = (U*r_[2*x+2j*y, d.qvel[:2] @ [U, 1j*U]]).view("d")',
    'a,B,u,A,m,f,j,n,Q,l,K,G = (r_[*b"'+key+'"] - 35) / 64',
    'b, s, k = Z([-7*v, 5*abs(o)-9*abs(v), fmax(v,X)-.5])',
    'L = .8 - .6*k',
    'o += .01 * (clip(W,-L,L) - o)',
    'v += .001 * clip(4*(clip(V,-.4,1.5-abs(W))-v), -1, .7+2*(v<.5))',
    'E = .004 * (33*(v*v+o*o)+9*X*X > s+.1)',
    'c = Z(c+E-.002); w = Z(w+E*(c>.6)-.002)',
    'p += .03 * (a+B*k+.4*b) * (w>0)',
    'N = A-m*b; O = c*(f+.08*b); e = y+O; q = u*c-.05*k',
    'D = K*k+.3*s+.1*b-l; g = r_[1,-1]',
    'S = Z((g*sin(p)+D)/(1+D)); T = 1-S',
    'P = Z(v-.5)*Z(g*cos(p))*T; I = w*(n+Q*k+.2*s)*S',
    'h = w*v*(j-.04*v)*g*cos(p+.8)',
    'R = .02*g*c+w*S*(.2*Y-x)-.1*T*x; F = .2*T*e',
    'legs = c_[(N-1)*q+.5*O-.4*s*I+h+F-w*S*e, R, .12*w*o*(1+s)*(S-.85*T), q+I-.5*P, -N*q-(G-.3*s)*I+.1*(P+clip(X-clip(V,-.4*b,9),-.3*(s+b),1))+F, -.7*R]',
    'd.ctrl = r_[legs.flat, -.2*r_[-o,x,e], c_[.2-.6*h,.2*g,[[0,1.4,0,0,0]]*2].flat]',
    'mj_step(M, d)'
  ];
  const decode=bytes=>Array.from(bytes,ch=>(ch.charCodeAt(0)-35)/64);
  const fmt=v=>(Math.abs(v)<.0005?0:v).toFixed(3);
  const show=(...a)=>a.map(fmt).join('  ');
  const keys=new Set();
  let p,c,w,v,o,X,Y,V,W,manual,requested,sampled,walkT,count,fallen,programStart;
  function reset(){
    mj.mj_resetData();
    p=c=w=v=o=X=Y=V=W=walkT=count=0;
    manual=requested=fallen=false;sampled=null;programStart=lines[0];
    keys.clear();
  }
  function drive(active){
    requested=active!==null;
    keys.clear();if(active)for(const k of active)keys.add(k);
  }
  function* tick(){
    // Key updates may arrive while the controller is suspended. Commit the
    // source and command together only on the next input read.
    manual=requested;sampled=manual?[...keys]:null;
    if(w>.95&&v>.2)walkT+=.002;
    else if(v<=.05)walkT=0;
    programStart=manual?'V, W = keysToVW(keys, d.time, X, v, w, walkT)':'V, W = schedule(d.time)';
    [V,W]=manual?invoke('keysToVW',()=>keysToVW(keys,data.time,X,v,w,walkT)):invoke('schedule',()=>schedule(data.time));
    yield {line:0,value:(manual?(sampled.join('+')||'∅')+'  ':'')+'V '+fmt(V)+'   W '+fmt(W)};
    const pos=data.qpos,vel=data.qvel;
    const qw=pos[3],qx=pos[4],qy=pos[5],z=pos[6];
    yield {line:1,value:show(qw,qx,qy,z)};
    const ur=qw,ui=-z;
    yield {line:2,value:fmt(ur)+(ui<0?' − ':' + ')+fmt(Math.abs(ui))+'j'};
    // NumPy's complex matrix product and vector multiply have different
    // contractions. Round them in the same order as the reference machine.
    const re=fma(-ui,vel[1],ur*vel[0]), im=fma(ur,vel[1],ui*vel[0]);
    const x=fma(ur,2*qx,-ui*(2*qy)),y=fma(ur,2*qy,ui*(2*qx));
    X=fma(ur,re,-ui*im);Y=fma(ur,im,ui*re);
    yield {line:3,value:show(x,y,X,Y)};
    const [a,B,u,A,m,f,j,n,Q,l,K,G]=invoke('decode',()=>decode(key));
    yield {line:4,value:'a '+fmt(a)+'   B '+fmt(B)+'   …   G '+fmt(G)};
    const b=Z(-7*v),s=Z(5*Math.abs(o)-9*Math.abs(v)),k=Z(Math.max(v,X)-.5);
    yield {line:5,value:show(b,s,k)};
    const L=.8-.6*k;
    yield {line:6,value:'±'+fmt(L)};
    o+=.01*(C(W,-L,L)-o);
    yield {line:7,value:'o '+fmt(o)};
    v+=.001*C(4*(C(V,-.4,1.5-Math.abs(W))-v),-1,.7+2*(v<.5));
    yield {line:8,value:'v '+fmt(v)};
    const E=33*(v*v+o*o)+9*X*X>s+.1?.004:0;
    yield {line:9,value:fmt(E)};
    c=Z(c+E-.002);w=Z(w+E*(c>.6)-.002);
    yield {line:10,value:show(c,w)};
    p+=.03*(a+B*k+.4*b)*(w>0);
    yield {line:11,value:fmt(p)+' rad'};
    const N=A-m*b,O=c*(f+.08*b),e=y+O,q=u*c-.05*k;
    yield {line:12,value:show(N,O,e,q)};
    const D=K*k+.3*s+.1*b-l,g=[1,-1];
    yield {line:13,value:'D '+fmt(D)};
    const sp=invoke('phase_sin',()=>sin(p)),S=g.map(direction=>Z((direction*sp+D)/(1+D))),T=S.map(r=>1-r);
    yield {line:14,value:'S  '+show(...S)};
    const cp=invoke('phase_cos',()=>cos(p)),P=g.map((d,i)=>Z(v-.5)*Z(d*cp)*T[i]),I=S.map(r=>w*(n+Q*k+.2*s)*r);
    yield {line:15,value:'I  '+show(...I)};
    const cp8=invoke('phase_cos',()=>cos(p+.8)),h=g.map(d=>w*v*(j-.04*v)*d*cp8);
    yield {line:16,value:show(...h)};
    const R=g.map((d,i)=>.02*d*c+w*S[i]*(.2*Y-x)-.1*T[i]*x),F=T.map(t=>.2*t*e);
    yield {line:17,value:'R  '+show(...R)};
    const brake=C(X-C(V,-.4*b,9),-.3*(s+b),1);
    const legs=[];
    for(let i=0;i<2;i++)legs.push(
      (N-1)*q+.5*O-.4*s*I[i]+h[i]+F[i]-w*S[i]*e,R[i],
      .12*w*o*(1+s)*(S[i]-.85*T[i]),q+I[i]-.5*P[i],
      -N*q-(G-.3*s)*I[i]+.1*(P[i]+brake)+F[i],-.7*R[i]);
    yield {line:18,value:(zh?'膝关节  ':'Knees  ')+show(legs[3],legs[9])};
    invoke('ctrl.set',()=>data.ctrl.set(legs));
    invoke('ctrl.set',()=>data.ctrl.set([.2*o,-.2*x,-.2*e],12));
    for(let i=0;i<2;i++)invoke('ctrl.set',()=>data.ctrl.set([.2-.6*h[i],.2*g[i],0,1.4,0,0,0],15+7*i));
    yield {line:19,value:'29 · '+show(data.ctrl[0],data.ctrl[1])+' …'};
    invoke('mj_step',()=>mj.mj_step());
    if(mj.warning())throw Error('G1 physics warning');
    count++;fallen=data.qpos[2]<.45;
    if(options.debug)options.debug([V,W,x,y,X,Y,b,s,k,L,o,v,E,c,w,p,N,O,e,q,D]);
    yield {line:20,value:data.time.toFixed(3)+' s'};
    return fallen||(!manual&&count>=19000);
  }
  function readout(){
    return [[zh?'前进速度':'Forward',fmt(X)+' m/s'],[zh?'骨盆高度':'Hip height',fmt(data.qpos[2])+' m']];
  }
  function detail(){return {programStart,drive:{manual,keys:sampled,V,W,v,o,fallen,phase:p,hip:data.qpos[2]}}}
  const camera={target:[0,0,.68],eye:[1.72,-2.22,1.49],fit:.76,fov:36,follow:true,scene:'g1walk'};
  reset();
  return {mj,model,data,source,lines,raw,readout,tick,reset,drive,detail,camera,guide:describe(zh)};
}
