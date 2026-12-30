import load from "./mujoco.js";
import {policy} from "./search.js";
import {makePlanner} from "solver-table";
import {makeObserver,describe,targets,pose,bodyTurn} from "./observe.js";
import {makeAnchor,schedule} from "./anchor.js";
import {makeServo} from "./servo.js";
import {makeAudit} from "./audit.js";

let m,model,meta,rows,coeff,tables,planner,observer,busy=false;
let start=0;
const now=()=>performance.now();
const emit=(type,data)=>postMessage({type,...data,wall:(now()-start)/1000});
async function file(path,gz=false){
  const r=await fetch(new URL(path,import.meta.url));
  if(!r.ok)throw Error("Missing "+path);
  if(!gz)return r;
  // A static host can serve a .gz file with or without Content-Encoding.
  const bytes=await r.arrayBuffer();
  const header=new Uint8Array(bytes,0,2);
  const raw=new Response(bytes);
  return header[0]===31&&header[1]===139?new Response(raw.body.pipeThrough(new DecompressionStream("gzip"))):raw;
}
async function init(input){
  tables=input.tables;
  if(input.homes.length!==20)throw Error("Incomplete model");
  observer=makeObserver(tables,input.homes);planner=makePlanner(tables);
  const [lib,manifest,xml,bytes,cache]=await Promise.all([
    load(),file("manifest.json").then(r=>r.json()),file("hand.xml.gz",true).then(r=>r.text()),
    file("actions.bin.gz",true).then(r=>r.arrayBuffer()),file("policy.gz",true).then(r=>r.json())
  ]);
  m=lib;meta=manifest;rows=new Float32Array(bytes);
  if(meta.width!==160||meta.hz!==1000||Object.values(meta.actions).some(a=>160*(a.start+a.ticks)>rows.length))throw Error("Inconsistent gesture table");
  async function check(raw,expected){
    if(!crypto.subtle)return;
    const digest=await crypto.subtle.digest("SHA-256",raw);
    const hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
    if(hash!==expected)throw Error("Gesture file version mismatch");
  }
  await check(bytes,meta.sha256);
  if(meta.tuning.tip){
    const raw=await (await file("fingers.bin.gz",true)).arrayBuffer();
    await check(raw,meta.fingers_sha256);
    coeff=new Float32Array(raw);
  }
  planner=policy(planner,tables,cache,meta);
  model=m.MjModel.from_xml_string(xml);
  if(model.nq!==147||model.nu!==52||model.nv!==124||m.mj_versionString()!=="3.17.0")throw Error("Unexpected physics model");
  for(let i=0;i<52;i++){
    if(model.jnt_dofadr[model.actuator_trnid[2*i]]<72)throw Error("Unexpected actuator");
  }
  emit("ready",{version:m.mj_versionString(),nq:model.nq});
}
async function solve(state,mode="human"){
  emit("start",{state});
  const {plan,expected,moves}=describe(planner,tables,state,mode,meta);
  const {turns,rot}=plan;
  const script=schedule(plan,meta);
  emit("plan",{...plan,skills:script.used});
  const pre=meta.pregrip_ticks;
  let d=new m.MjData(model),servo,audit;
  try{
    const frame0=pose(plan.centres,tables);
    observer.initialize(d,expected[0],frame0,meta.states.C.target);
    servo=makeServo(m,model,d,meta.settings);
    m.mj_forward(model,d);servo.read();
    audit=makeAudit(m,model,d,servo,meta,expected,observer);
    const anchors=makeAnchor(meta.tuning.anchor,frame0,rows,coeff,meta.tuning.tip);
    let i=0,tick=0,last=0,bodies=0,at="C",tilt=frame0.clone(),label="pregrip";
    let action=null;
    const t=()=>(tick-pre)/1000;
    const frame=()=>{
      const q=new Float32Array(157);
      q.set(d.qpos);q.set(servo.raw,147);
      const token=turns[Math.min(i,turns.length-1)];
      const digit=action?.digit??(token==="F'"?"THUMB":"UF".includes(token[0])?"INDEX":"WRIST");
      last=tick;
      emit("frame",{t:t(),i:Math.min(i+1,turns.length),phase:label,q,digit,bodies,skill:action?.skill});
    };
    // Preserve a monotone wall-clock deadline, without adding one timer
    // overrun to every frame. The visible timeline is capped independently.
    let since=now();
    async function flush(){
      const spare=tick-(now()-since);
      if(spare>.6)await new Promise(ok=>setTimeout(ok,spare));
      if(spare< -40)since=now()-tick-40;
      frame();
    }
    function step(row,profile,active,settling){
      servo.drive(row,profile);
      m.mj_step(model,d);
      servo.read();
      audit.sample(active,settling,Math.min(i+1,turns.length),action?.key,label);tick++;
    }
    async function hold(count,settling){
      const s=meta.states[at];
      const u=anchors.apply(Float64Array.from(s.hold)),profile=meta.profiles[s.profile];
      label=settling?"final_hold":"pregrip";
      for(let n=0;n<count;n++){
        step(u,profile,-1,settling);
        if(tick-last>=17)await flush();
      }
    }
    frame();
    await hold(pre,false);
    audit.check(0,tilt);
    loop:for(action of script.out){
      const key=action.key;
      if(audit.warn.size)break;
      const a=meta.actions[key];
      if(!a||a.from!==at)throw Error("Missing transition "+key);
      if(meta.frames[a.token])bodies++;
      let face=-1,unwindFront=false;
      for(let j=0;j<a.phases.length;j++){
        const [begin,name,,id]=a.phases[j];
        anchors.prepare(a,j,d.qpos,unwindFront);
        const end=a.phases[j+1]?.[0]??a.ticks;
        const profile=meta.profiles[id];
        label=meta.frames[a.token]?"body_"+a.token:name;
        if(name==="turn")face=targets(moves[i],audit.hinges);
        const check=name==="check"||name==="landing";
        const active=name==="turn"||name==="trim"||check?face:-1;
        for(let k=begin;k<end;k++){
          const x=160*(a.start+k);
          step(anchors.apply(rows.subarray(x,x+160),k),profile,active,false);
          if(tick-last>=17)await flush();
        }
        if(check){
          const r=audit.check(i+1,tilt,true);
          unwindFront=key==="C:F"&&turns[i+1]==="U"&&i+1!==rot&&r.frame_deg>4;
          emit("check",{i:i+1,t:t(),...r});
          if(!r.ok)break loop;
        }
      }
      if(meta.frames[a.token])tilt.premultiply(bodyTurn(a.token)).normalize();
      else if(a.token)i++;
      at=a.to;
      audit.check(i,tilt);
    }
    const complete=!audit.warn.size&&i===turns.length&&Math.abs(tilt.w)>.999999;
    action=null;
    if(complete)await hold(meta.confirm_ticks,true);
    if(last!==tick)await flush();
    emit("done",{t:t(),...audit.report(complete)});
  }finally{
    audit?.free();servo?.free();d.delete();
  }
}
self.onmessage=async({data})=>{
  start=now();
  try{
    if(busy)throw Error("Trial in progress");
    busy=true;
    if(data.type==="setup")await init(data);
    else if(data.type==="solve")await solve(data.state,data.mode);
  }catch(e){
    emit("error",{message:String(e?.message||e)});
  }finally{busy=false}
};
