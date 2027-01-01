// Bind exactly the methods and array views used in the pinned mujoco.ts.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const call=createRequire(import.meta.url)(resolve(process.env.Q4_BINDING||'q4.node'));
if(call(0)!=='4.2.0')throw new Error('Expected native MuJoCo 4.2.0');
const mjDSBL_NATIVECCD={value:0};
export default async function init(){
  return {
    mj_versionString:()=>call(0),
    mjtDisableBit:{mjDSBL_NATIVECCD},
    MjModel:{from_xml_string(xml){
      const h=call(1,xml),r=h.pointer;
      mjDSBL_NATIVECCD.value=h.ccd;
      return {...h,opt:{disableflags:h.flags},geom:i=>({name:call(2,r,i)}),
        delete:()=>call(11,r,h.qpos.buffer,h.qvel.buffer,h.ctrl.buffer,h.dof_damping.buffer)};
    }},
    MjData:class{
      constructor(m){
        this.qpos=m.qpos;this.qvel=m.qvel;this.ctrl=m.ctrl;
        this.r=m.pointer;this.contact={get:i=>call(10,this.r,i)};
      }
      get time(){return call(8,this.r)}
      get ncon(){return call(9,this.r)}
      delete(){} // Both buffers are detached by model.delete().
    },
    mj_resetData:m=>call(3,m.pointer),mj_forward:m=>call(4,m.pointer),
    mj_step:m=>call(5,m.pointer),mj_fwdPosition:m=>call(6,m.pointer),
    mj_geomDistance:(m,d,i,j,max,segment)=>call(7,m.pointer,i,j,max,segment)
  };
}
