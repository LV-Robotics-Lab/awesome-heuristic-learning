// Independent solver comparison only. The gallery uses its own live Python input.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createWorld} from '../../docs/lab/sharpa/world.js';
import {nativeFMA} from '../../docs/lab/vendor/fma.js';
const root=new URL('../../docs/lab/sharpa/',import.meta.url);
const dir=process.argv[2];
const inflate=path=>gunzipSync(readFileSync(new URL(path+'.bin',root)));
const scene=inflate('scene'),meta=JSON.parse(readFileSync(new URL('geometry.json',root)));
for(const fast of nativeFMA()?[false,true]:[false]){
  const solver=fast?'fused':'scalar',code=inflate(solver);
  const w=createWorld(code,scene,meta,fast);
  for(const mode of ['479','201']){
    const path=dir+'/'+mode+'/';
    const bytes=readFileSync(path+'input.bin'),commands=new Float64Array(bytes.buffer,bytes.byteOffset,bytes.length/8);
    const frames=[];
    const record=()=>{
      const {qpos,qvel,ctrl,qfrc_applied,wrist_pose,wrist_twist,metrics,contacts}=w.sample();
      frames.push(...qpos,...qvel,...ctrl,...qfrc_applied,...wrist_pose,...wrist_twist,...metrics,
        contacts.length/12,...contacts);
    };
    w.reset();record();
    for(let start=0;start<commands.length&&w.status()==='running';start+=28){
      w.accept(commands.subarray(start,start+28));
      for(let k=0;k<10&&w.status()==='running';k++){
        w.wrist();w.advance();record();
      }
    }
    const {steps,h,off,missing,unloaded,status}=w.state();
    console.log(solver,mode,status,steps,h,off,missing,unloaded);
    writeFileSync(path+solver+'.bin',new Uint8Array(new Float64Array(frames).buffer));
  }
}
