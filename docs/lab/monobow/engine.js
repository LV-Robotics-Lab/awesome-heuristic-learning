// Single-arm, single open string only. Port of Fan Zhou's MonoBow, MIT.
import init from '../vendor/mj42/init.js';
import {config} from './config.js';
import {string,radiate} from './string.js';

const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
function solve(x,y,z){
  const dx=x+.53,dy=y-.255,b=Math.acos((dx*dx+dy*dy-.18)/.18);
  const a=Math.atan2(dy,dx)-b/2;
  return [a,b,-a-b,z];
}
export async function load(){
  const file=async name=>{
    const response=await fetch(new URL('./upstream/'+name+'.txt',import.meta.url));
    if(!response.ok)throw Error('Missing '+name);
    return [name,await response.text()];
  };
  const files=Object.fromEntries(await Promise.all(config.files.map(file)));
  const response=await fetch(new URL('../vendor/mj42/mujoco.bin',import.meta.url));
  if(!response.ok)throw Error('Missing MuJoCo');
  const wasmBinary=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const mj=await init({wasmBinary});
  if(mj.mj_versionString()!=='4.2.0')throw Error('Expected MuJoCo 4.2.0');
  const m=mj.MjModel.from_xml_string(files['arm.xml']);
  if(m.ngeom!==16||m.nq!==4||m.nu!==4)throw Error('Unexpected arm');
  const d=new mj.MjData(m),wrench=new mj.DoubleBuffer(6);
  const shapes=config.names.map((name,i)=>({name,body:m.geom_bodyid[i],type:m.geom_type[i],
    size:m.geom_size.slice(i*3,i*3+3),rgba:m.geom_rgba.slice(i*4,i*4+4),
    position:m.geom_pos.slice(i*3,i*3+3),rotation:m.geom_quat.slice(i*4,i*4+4)}));
  const stringId=config.names.indexOf('string'),hair=config.names.indexOf('hair');
  const base=m.geom_pos[3*stringId+2],body=config.body,root=m.body_rootid[body];
  function contact(){
    if(d.geom_xpos[hair*3+2]<=d.geom_xpos[stringId*3+2])throw Error('Bow crossed the string plane');
    if(!d.ncon)return null;
    if(d.ncon!==1)throw Error('Unexpected number of contacts');
    const list=d.contact,c=list.get(0);
    try{
      if(c.geom1!==stringId||c.geom2!==hair)throw Error('Unexpected contact pair');
      return c.pos[1];
    }finally{c.delete();list.delete()}
  }
  function stroke(key,s){
    const rig=config.rigs[key],y=-.125+s.distance,junction=string(rig);
    m.geom_pos[3*stringId+2]=base+rig.height;
    mj.mj_resetData(m,d);
    let x=-.329-s.speed*(2.5-.27-s.attack*.5)/2;
    d.qpos.set(solve(x,y,.003));
    mj.mj_forward(m,d);
    let c=contact(),ft=0,correction=0,k=0;
    const initial=Array.from(d.qpos);
    function step(){
      const counts={junction:0,reflect:0,step:0,solve:0,check:0,force:0};
      const t=k/1000;
      const move=smooth((t-.095)/s.attack)*smooth((2.5-.09-t)/.105);
      x+=s.speed*move*(1+rig.tracking*Math.sin(2*Math.PI*3.7*t))/1000;
      if(!(-.592<x&&x<-.068))throw Error('Insufficient bow travel');
      const down=smooth((t-.03)/.105)*smooth((2.5-.035-t)/.105);
      const pre=s.load*(1+(s.accent-1)*(1-smooth((t-.16)/.28)));
      const ctrl=solve(x,y,.003*(1-down)-down*(pre+correction)/1600);
      d.ctrl.set(ctrl);counts.solve++;
      d.qfrc_applied.set(d.qfrc_bias);
      const forces=d.xfrc_applied;
      forces.fill(0,body*6,body*6+6);
      const reaction=ft&&c!=null?-ft:0;
      if(reaction){
        forces[body*6]=reaction;
        forces[body*6+5]=ft*(c-d.xipos[body*3+1]);
      }
      mj.mj_step(m,d);counts.step++;
      let n=0,v=0,dist=s.distance;
      c=contact();counts.check++;
      if(c!=null){
        mj.mj_contactForce(m,d,0,wrench);counts.force++;
        n=Math.max(0,wrench.GetView()[0]);
        dist=c+.125;
        const vel=d.cvel;
        v=vel[body*6+3]-vel[body*6+2]*(c-d.subtree_com[root*3+1]);
      }
      if(!(dist>.008&&dist<.322))throw Error('String contact outside speaking length');
      const wave=junction.junction(k,n,v,dist,counts);
      ft=wave.ft;
      const adjust=.14<t&&t<2.5-.15;
      if(adjust)correction=Math.min(.16,Math.max(-.16,correction+.036*(pre-n)));
      const q=Array.from(d.qpos);
      if(q.some((x,i)=>!Number.isFinite(x)||x<m.jnt_range[2*i]||x>m.jnt_range[2*i+1]))throw Error('Joint limits');
      return {tick:++k,move,ctrl,reaction,pre,q,n,v,dist,ft,slips:wave.slips,correct:adjust?correction:null,
        contact:c!=null,pos:[d.xpos[body*3],d.xpos[body*3+1]],counts};
    }
    function audio(counts){
      if(k!==2500)throw Error('Incomplete stroke');
      mj.mj_fwdPosition(m,d);contact();counts.check++;
      return radiate(junction.load,counts);
    }
    return {step,audio,initial};
  }
  return {files,stroke,shapes};
}
