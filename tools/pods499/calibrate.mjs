import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import init from '../../docs/lab/vendor/mj42/init.js';
import {bind} from '../../docs/lab/pods499/engine.js';

const lab=new URL('../../docs/lab/',import.meta.url);
const wasm=name=>gunzipSync(readFileSync(new URL(name,lab)));
const mj=await init({wasmBinary:wasm('vendor/mj42/mujoco.bin')});
const core=bind(new WebAssembly.Module(wasm('pods499/engine.bin')));
const file=name=>readFileSync(resolve(process.argv[2],name));
const cases=JSON.parse(file('cases.json')),report={};
function diff(a,b,offset=0){
  assert.ok(a.length+offset<=b.length);
  let gap=0;
  for(let k=0;k<a.length;k++)gap=Math.max(gap,Math.abs(a[k]-b[offset+k]));
  return gap;
}
try {
  for(const {seed,ctrl,qpos,samples} of cases){
    const model=mj.MjModel.from_xml_string(file(seed+'.xml').toString());
    const id=(type,key)=>mj.mj_name2id(model,mj.mjtObj['mjOBJ_'+type].value,key);
    const pads=['padA','padB','floor'].map(n=>id('GEOM',n));
    const bodies=['ear0','ear1'].map(n=>id('BODY',n));
    const read=name=>{
      const v=file(seed+'.'+name);
      return new Float64Array(v.buffer,v.byteOffset,v.byteLength/8);
    };
    const target=read('ctrl'),q=read('qpos'),grip=read('tool'),contacts=read('contacts');
    const d=core.open(model);
    d.qpos.set(qpos);d.ctrl.set(ctrl);d.forward();
    const pose=new mj.MjData(model);
    let max_arm=0,max_ear_position_m=0,max_tool_m=0,max_display_m=0,max_display_rot=0,contacts_changed=0;
    for(let k=0;k<samples;k++){
      d.ctrl.set(target.subarray(6*k,6*k+6));d.step();d.forward();
      assert.ok(Math.abs(d.time-(k+1)*.01)<1e-10);
      max_arm=Math.max(max_arm,diff(d.qpos.subarray(0,6),q,20*k));
      for(const i of [6,13])max_ear_position_m=Math.max(max_ear_position_m,diff(d.qpos.subarray(i,i+3),q,20*k+i));
      max_tool_m=Math.max(max_tool_m,diff(d.site,grip,3*k));
      const touching=new Uint8Array(6),pairs=d.contacts();
      for(let j=0;j<pairs.length;j+=2){
        for(let side=0;side<2;side++){
          const bud=bodies.indexOf(model.geom_bodyid[pairs[j+side]]);
          const pad=pads.indexOf(pairs[j+1-side]);
          if(bud>=0&&pad>=0)touching[3*bud+pad]=1;
        }
      }
      if(diff(touching,contacts,6*k)>0)contacts_changed++;
      // Check every geometry at every control tick, including the free buds.
      pose.qpos.set(d.qpos);pose.time=d.time;mj.mj_fwdPosition(model,pose);
      const actual=d.geometry();
      max_display_m=Math.max(max_display_m,diff(actual.pos,pose.geom_xpos));
      max_display_rot=Math.max(max_display_rot,diff(actual.rot,pose.geom_xmat));
    }
    assert.ok(max_display_m<1e-12&&max_display_rot<1e-12);
    assert.ok([max_tool_m,max_arm,max_ear_position_m].every(Number.isFinite));
    report[seed]={samples,max_arm,max_tool_m,max_ear_position_m,contacts_changed,max_display_m,max_display_rot};
    pose.delete();model.delete();
  }
}finally{core.close()}
console.log(JSON.stringify(report));
